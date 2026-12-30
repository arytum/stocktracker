// Paper trading: data shapes and the maths shared by the server engine and the UI.
import type { Quote } from "./types";

export type Side = "buy" | "sell";
export type OrderType = "market" | "limit" | "stop";
export type OrderStatus = "working" | "filled" | "cancelled" | "rejected";

/** What an option contract is: the right to buy (call) or sell (put) 100 shares at the strike. */
export interface OptionInfo {
  underlying: string;
  type: "call" | "put";
  strike: number;
  /** Expiry day, unix seconds at 00:00 UTC. */
  expiry: number;
}

/** Shares controlled by one option contract. */
export const CONTRACT_SIZE = 100;

/** Dollars per 1.00 of price for one unit: 100 for an option contract, 1 for a share. */
export function multiplier(x: { opt?: OptionInfo }): number {
  return x.opt ? CONTRACT_SIZE : 1;
}

/** Read an option contract symbol such as AAPL261230C00330000. Null if it isn't one. */
export function parseOptionSymbol(symbol: string): OptionInfo | null {
  const m = /^([A-Z]{1,6})(\d{2})(\d{2})(\d{2})([CP])(\d{8})$/.exec(symbol);
  if (!m) return null;
  const expiry = Date.UTC(2000 + Number(m[2]), Number(m[3]) - 1, Number(m[4])) / 1000;
  return { underlying: m[1], type: m[5] === "C" ? "call" : "put", strike: Number(m[6]) / 1000, expiry };
}

/** US options stop trading at 4pm New York time on the expiry day (21:00 UTC in winter). */
export function optionExpired(opt: OptionInfo, nowMs: number): boolean {
  return nowMs > (opt.expiry + 21 * 3600 + 15 * 60) * 1000;
}

export function fmtExpiry(expiry: number, long = false): string {
  return new Date(expiry * 1000).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: long ? "numeric" : "2-digit",
  });
}

/** "AAPL $330 Call · Dec 30, 26" */
export function optionLabel(opt: OptionInfo): string {
  return `${opt.underlying} $${opt.strike.toLocaleString("en-US", { maximumFractionDigits: 3 })} ${
    opt.type === "call" ? "Call" : "Put"
  } · ${fmtExpiry(opt.expiry)}`;
}

/** How a position, order or trade should be named in tables. */
export function instrumentLabel(x: { symbol: string; opt?: OptionInfo }): string {
  return x.opt ? optionLabel(x.opt) : x.symbol;
}

export interface PaperSettings {
  /** Flat fee charged on every fill, in dollars. */
  commission: number;
  /** How many times your equity you may hold in positions. */
  leverage: 1 | 2;
  allowShort: boolean;
  /** Ask for a confirmation before sending an order. */
  confirmOrders: boolean;
  /** Whether the ticket's size box means shares or dollars by default. */
  qtyMode: "shares" | "dollars";
}

export interface Position {
  symbol: string;
  /** Signed: positive is long, negative is short. */
  qty: number;
  avgPrice: number;
  openedAt: number; // ms
  /** Set when this is an option contract; qty is then a number of contracts. */
  opt?: OptionInfo;
}

export interface Order {
  id: string;
  symbol: string;
  side: Side;
  type: OrderType;
  qty: number;
  limitPrice?: number;
  stopPrice?: number;
  /** Take-profit / stop-loss prices to attach once this order fills. */
  tp?: number;
  sl?: number;
  status: OrderStatus;
  createdAt: number;
  /** Prices have been checked against this order up to here. */
  checkedAt: number;
  filledAt?: number;
  fillPrice?: number;
  /** Why it was cancelled or rejected. */
  reason?: string;
  /** Exit orders created from tp/sl share a group: one filling cancels the other. */
  group?: string;
  role?: "tp" | "sl";
  opt?: OptionInfo;
}

export interface Trade {
  id: string;
  orderId: string;
  symbol: string;
  side: Side;
  qty: number;
  price: number;
  commission: number;
  /** Profit or loss locked in by this fill (before commission). 0 when it only opened. */
  realized: number;
  /** Shares of an existing position this fill closed. */
  closedQty: number;
  t: number;
  opt?: OptionInfo;
}

export interface PaperAccount {
  v: 1;
  createdAt: number;
  startingCash: number;
  cash: number;
  settings: PaperSettings;
  positions: Position[];
  orders: Order[];
  trades: Trade[];
  /** Equity over time, for the performance chart. */
  equity: { t: number; v: number }[];
}

export const DEFAULT_SETTINGS: PaperSettings = {
  commission: 0,
  leverage: 1,
  allowShort: true,
  confirmOrders: true,
  qtyMode: "shares",
};

export const TRADABLE_TYPES = ["EQUITY", "ETF", "CRYPTOCURRENCY"];

/** Why a quote can't be paper traded, or null if it can. */
export function untradableReason(q: Quote | undefined): string | null {
  if (!q) return "No live price for this symbol.";
  if (!TRADABLE_TYPES.includes(q.quoteType)) {
    return "Only stocks, ETFs and crypto can be paper traded.";
  }
  if (q.currency !== "USD") return "Only US-dollar instruments can be paper traded for now.";
  if (tradePrice(q) == null) return "No live price for this symbol.";
  return null;
}

/**
 * The price used to value a holding. Shares: the latest price, including
 * extended hours. Options: the midpoint of bid and ask when both exist, since
 * an option's last trade can be hours old.
 */
export function tradePrice(q: Quote | undefined): number | null {
  if (!q) return null;
  if (q.quoteType === "OPTION") {
    if (q.bid != null && q.ask != null && q.bid > 0 && q.ask > 0) return (q.bid + q.ask) / 2;
    return q.price;
  }
  return q.extPrice ?? q.price;
}

/** The price an option order fills at: you buy at the ask and sell at the bid. */
export function optionFillPrice(q: Quote | undefined, side: Side): number | null {
  if (!q) return null;
  const quoted = side === "buy" ? q.ask : q.bid;
  return quoted != null && quoted > 0 ? quoted : q.price;
}

export function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

export interface Summary {
  equity: number;
  cash: number;
  positionsValue: number;
  /** Total size of all positions, long and short, in dollars. */
  exposure: number;
  buyingPower: number;
  unrealized: number;
  realized: number;
  dayPnl: number;
  totalReturn: number;
  totalReturnPct: number;
}

export function summarize(acct: PaperAccount, price: (symbol: string) => number | null, quotes?: Record<string, Quote>): Summary {
  let positionsValue = 0;
  let exposure = 0;
  let unrealized = 0;
  let dayPnl = 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (const p of acct.positions) {
    const px = price(p.symbol) ?? p.avgPrice;
    const units = p.qty * multiplier(p);
    positionsValue += units * px;
    exposure += Math.abs(units) * px;
    unrealized += (px - p.avgPrice) * units;
    const q = quotes?.[p.symbol];
    // Bought today: the day's P&L is everything since the buy. Otherwise today's move.
    dayPnl += p.openedAt >= today.getTime() ? (px - p.avgPrice) * units : (q?.change ?? 0) * units;
  }
  let realized = 0;
  for (const t of acct.trades) {
    realized += t.realized - t.commission;
    if (t.t >= today.getTime()) dayPnl += t.realized - t.commission;
  }
  const equity = acct.cash + positionsValue;
  return {
    equity,
    cash: acct.cash,
    positionsValue,
    exposure,
    buyingPower: Math.max(0, equity * acct.settings.leverage - exposure),
    unrealized,
    realized,
    dayPnl,
    totalReturn: equity - acct.startingCash,
    totalReturnPct: acct.startingCash ? ((equity - acct.startingCash) / acct.startingCash) * 100 : 0,
  };
}

export function orderLabel(o: Pick<Order, "type" | "limitPrice" | "stopPrice" | "role">): string {
  if (o.role === "tp") return "Take profit";
  if (o.role === "sl") return "Stop loss";
  return o.type === "market" ? "Market" : o.type === "limit" ? "Limit" : "Stop";
}
