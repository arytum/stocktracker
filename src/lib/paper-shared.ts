// Paper trading: data shapes and the maths shared by the server engine and the UI.
import type { Quote } from "./types";

export type Side = "buy" | "sell";
export type OrderType = "market" | "limit" | "stop";
export type OrderStatus = "working" | "filled" | "cancelled" | "rejected";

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

/** The price a simulated order trades at: the extended-hours price when there is one. */
export function tradePrice(q: Quote | undefined): number | null {
  if (!q) return null;
  return q.extPrice ?? q.price;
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
    positionsValue += p.qty * px;
    exposure += Math.abs(p.qty) * px;
    unrealized += (px - p.avgPrice) * p.qty;
    const q = quotes?.[p.symbol];
    // Bought today: the day's P&L is everything since the buy. Otherwise today's move.
    dayPnl += p.openedAt >= today.getTime() ? (px - p.avgPrice) * p.qty : (q?.change ?? 0) * p.qty;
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
