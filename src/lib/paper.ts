// Paper trading engine (server only).
//
// Each account's simulated money, positions, orders and trade log live in one
// document under that username. Prices always come from the server's own
// market data, never from the browser, so fills can't be faked.
//
// There is no background worker: waiting orders are checked whenever their
// owner's page asks for the account. To cover the time in between, the check
// replays the price candles since the order was last looked at, so a limit or
// stop that was touched while the owner was away still fills.
import "server-only";
import { del, getJSON, setJSON } from "./db";
import {
  DEFAULT_SETTINGS,
  multiplier,
  optionExpired,
  optionFillPrice,
  parseOptionSymbol,
  round6,
  summarize,
  tradePrice,
  untradableReason,
  type Order,
  type OrderType,
  type PaperAccount,
  type PaperSettings,
  type Side,
} from "./paper-shared";
import type { Candle, Quote, RangeKey } from "./types";
import { newId } from "./userdata";
import { getChart, getQuotes } from "./market";

export class PaperError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const MAX_ORDERS = 400;
const MAX_TRADES = 800;
const MAX_EQUITY_POINTS = 1200;
const SNAPSHOT_EVERY_MS = 15 * 60_000;
/** Above this gap since an order was last checked, replay candles to catch up. */
const CATCH_UP_AFTER_MS = 90_000;

const accountKey = (username: string) => `paper:${username}`;

/* ------------------------------------------------------------- storage */

async function load(username: string): Promise<PaperAccount | null> {
  const acct = await getJSON<PaperAccount>(accountKey(username));
  if (!acct || acct.v !== 1) return null;
  acct.settings = { ...DEFAULT_SETTINGS, ...acct.settings };
  return acct;
}

async function save(username: string, acct: PaperAccount): Promise<void> {
  // Keep the document bounded: drop the oldest finished orders, trades and chart points.
  const working = acct.orders.filter((o) => o.status === "working");
  const done = acct.orders.filter((o) => o.status !== "working");
  acct.orders = [...done.slice(-Math.max(0, MAX_ORDERS - working.length)), ...working].sort(
    (a, b) => a.createdAt - b.createdAt,
  );
  acct.trades = acct.trades.slice(-MAX_TRADES);
  if (acct.equity.length > MAX_EQUITY_POINTS) {
    // Thin the older half so long-running accounts keep their whole history.
    const half = Math.floor(acct.equity.length / 2);
    acct.equity = [...acct.equity.slice(0, half).filter((_, i) => i % 2 === 0), ...acct.equity.slice(half)];
  }
  await setJSON(accountKey(username), acct);
}

/** Serialise changes to one account so two tabs can't overwrite each other. */
async function withLock<T>(username: string, fn: () => Promise<T>): Promise<T> {
  const key = `lock:paper:${username}`;
  for (let attempt = 0; attempt < 30; attempt++) {
    if (await setJSON(key, 1, { nx: true, ttlSeconds: 10 })) {
      try {
        return await fn();
      } finally {
        await del(key).catch(() => undefined);
      }
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new PaperError("Your account is busy. Please try again.", 409);
}

/* -------------------------------------------------------------- engine */

interface Market {
  quotes: Record<string, Quote>;
  /** Candles to replay per symbol, when catching up after time away. */
  candles: Record<string, { intervalSec: number; candles: Candle[] }>;
  /** Closing price of the underlying on expiry day, per expired option contract held. */
  settle: Record<string, number>;
}

const usd = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function priceOf(market: Market, symbol: string): number | null {
  return tradePrice(market.quotes[symbol]);
}

function equityOf(acct: PaperAccount, market: Market): number {
  return summarize(acct, (s) => priceOf(market, s)).equity;
}

/** Why this fill isn't allowed, or null if it is. */
function riskProblem(acct: PaperAccount, order: Order, price: number, market: Market): string | null {
  const pos = acct.positions.find((p) => p.symbol === order.symbol);
  const before = pos?.qty ?? 0;
  const after = round6(before + (order.side === "buy" ? order.qty : -order.qty));
  const m = multiplier(order);
  if (order.opt) {
    // Options here are buy-to-open, sell-to-close, and always paid for in cash.
    if (after < 0) {
      return before > 0
        ? `You only hold ${before} of this contract. Selling options you don't own (writing) isn't supported.`
        : "Selling options you don't own (writing) isn't supported. Buy a call or put to open a position.";
    }
    if (order.side === "sell") return null;
    const cost = order.qty * price * m + acct.settings.commission;
    if (cost > acct.cash + 0.005) {
      return `Options are paid for in cash: this costs ${usd(cost)} and you have ${usd(Math.max(0, acct.cash))}.`;
    }
    return null;
  }
  if (after < 0 && !acct.settings.allowShort) {
    return before > 0
      ? `You only hold ${before} ${order.symbol}; short selling is turned off in settings.`
      : "Short selling is turned off in settings.";
  }
  // Shrinking a position is always allowed.
  if (after === 0 || (Math.abs(after) <= Math.abs(before) && Math.sign(after) === Math.sign(before))) {
    return null;
  }
  const s = summarize(acct, (sym) => (sym === order.symbol ? price : priceOf(market, sym)));
  const exposureAfter = s.exposure - Math.abs(before) * price + Math.abs(after) * price;
  const limit = (s.equity - acct.settings.commission) * acct.settings.leverage;
  if (exposureAfter > limit + 0.005) {
    const room = Math.max(0, limit - s.exposure);
    return `Not enough buying power: this order is about ${usd(order.qty * price)} and you have ${usd(room)} available.`;
  }
  return null;
}

function cancel(order: Order, reason: string) {
  order.status = "cancelled";
  order.reason = reason;
}

/** Execute an order at a price and update cash, the position and the trade log. */
function fill(acct: PaperAccount, order: Order, price: number, t: number, fee?: number) {
  // Candle data carries float noise; keep prices to sensible precision.
  price = price >= 1 ? Math.round(price * 1e4) / 1e4 : Number(price.toPrecision(6));
  const signed = order.side === "buy" ? order.qty : -order.qty;
  const commission = fee ?? acct.settings.commission;
  const m = multiplier(order);
  const opt = order.opt ? { opt: order.opt } : {};
  const idx = acct.positions.findIndex((p) => p.symbol === order.symbol);
  const pos = idx >= 0 ? acct.positions[idx] : null;
  const before = pos?.qty ?? 0;
  const after = round6(before + signed);

  let realized = 0;
  let closedQty = 0;
  if (pos && Math.sign(before) !== Math.sign(signed)) {
    closedQty = Math.min(Math.abs(before), Math.abs(signed));
    realized = (price - pos.avgPrice) * closedQty * Math.sign(before) * m;
  }

  if (after === 0) {
    if (idx >= 0) acct.positions.splice(idx, 1);
  } else if (!pos) {
    acct.positions.push({ symbol: order.symbol, qty: after, avgPrice: price, openedAt: t, ...opt });
  } else if (Math.sign(after) !== Math.sign(before)) {
    // Flipped from long to short or the other way: the remainder is a new position.
    acct.positions[idx] = { symbol: order.symbol, qty: after, avgPrice: price, openedAt: t, ...opt };
  } else {
    if (Math.abs(after) > Math.abs(before)) {
      pos.avgPrice = (pos.avgPrice * Math.abs(before) + price * Math.abs(signed)) / Math.abs(after);
    }
    pos.qty = after;
  }

  acct.cash = acct.cash - signed * price * m - commission;
  acct.trades.push({
    id: newId(),
    orderId: order.id,
    symbol: order.symbol,
    side: order.side,
    qty: order.qty,
    price,
    commission,
    realized,
    closedQty,
    t,
    ...opt,
  });
  order.status = "filled";
  order.filledAt = t;
  order.fillPrice = price;
  order.checkedAt = t;

  // One exit filling cancels its partner.
  if (order.group) {
    for (const o of acct.orders) {
      if (o.status === "working" && o.group === order.group && o.id !== order.id) {
        cancel(o, order.role === "tp" ? "Take profit filled" : "Stop loss filled");
      }
    }
  }
  // Attach the take-profit / stop-loss exits this order asked for.
  if (!order.role && (order.tp != null || order.sl != null) && after !== 0) {
    const exitSide: Side = order.side === "buy" ? "sell" : "buy";
    const group = newId();
    const base = { symbol: order.symbol, side: exitSide, qty: order.qty, status: "working" as const, createdAt: t, checkedAt: t, group };
    // Stop loss first: if both are touched inside one candle, assume the worse outcome.
    if (order.sl != null) {
      acct.orders.push({ ...base, id: newId(), type: "stop", stopPrice: order.sl, role: "sl" });
    }
    if (order.tp != null) {
      acct.orders.push({ ...base, id: newId(), type: "limit", limitPrice: order.tp, role: "tp" });
    }
  }
  // No position left: its exits (and, for options, any waiting sell) have nothing to close.
  if (after === 0) {
    for (const o of acct.orders) {
      if (o.status !== "working" || o.symbol !== order.symbol) continue;
      if (o.role || (o.opt && o.side === "sell")) cancel(o, "Position closed");
    }
  }
}

/** Fill price if the live price triggers this order now, else null. */
function liveTrigger(o: Order, price: number): number | null {
  if (o.type === "market") return price;
  if (o.type === "limit") {
    return (o.side === "buy" ? price <= o.limitPrice! : price >= o.limitPrice!) ? price : null;
  }
  return (o.side === "buy" ? price >= o.stopPrice! : price <= o.stopPrice!) ? price : null;
}

/** Fill price if this past candle would have triggered the order, else null. */
function candleTrigger(o: Order, c: Candle): number | null {
  if (o.type === "limit") {
    const L = o.limitPrice!;
    if (o.side === "buy") return c.l <= L ? Math.min(L, c.o) : null;
    return c.h >= L ? Math.max(L, c.o) : null;
  }
  if (o.type === "stop") {
    const S = o.stopPrice!;
    if (o.side === "buy") return c.h >= S ? Math.max(S, c.o) : null;
    return c.l <= S ? Math.min(S, c.o) : null;
  }
  return null;
}

/**
 * Check every waiting order against the market and fill what triggered.
 * Returns true when the account changed and needs saving.
 */
function evaluate(acct: PaperAccount, market: Market, now: number): boolean {
  let changed = false;

  // Settle option contracts that have expired: they pay out what they are worth
  // at the underlying's closing price (cash-settled), or nothing.
  for (const p of [...acct.positions]) {
    if (!p.opt || !optionExpired(p.opt, now)) continue;
    const close = market.settle[p.symbol];
    if (close == null) continue; // closing price not available yet: try again next time
    for (const o of acct.orders) {
      if (o.status === "working" && o.symbol === p.symbol) cancel(o, "Contract expired");
    }
    const value = Math.max(0, p.opt.type === "call" ? close - p.opt.strike : p.opt.strike - close);
    const expiredAt = (p.opt.expiry + 21 * 3600) * 1000;
    const order: Order = {
      id: newId(),
      symbol: p.symbol,
      side: "sell",
      type: "market",
      qty: Math.abs(p.qty),
      status: "working",
      createdAt: expiredAt,
      checkedAt: expiredAt,
      opt: p.opt,
      reason:
        value > 0
          ? `Expired in the money: settled at ${usd(value)} with ${p.opt.underlying} at ${usd(close)}`
          : `Expired worthless with ${p.opt.underlying} at ${usd(close)}`,
    };
    acct.orders.push(order);
    fill(acct, order, value, expiredAt, 0);
    changed = true;
  }

  // Fills can create exit orders, which may themselves trigger: loop until quiet.
  for (let pass = 0; pass < 6; pass++) {
    let progressed = false;
    for (const o of [...acct.orders]) {
      if (o.status !== "working") continue;
      // Shares trade at the latest price; options buy at the ask and sell at the bid.
      const live = o.opt ? optionFillPrice(market.quotes[o.symbol], o.side) : priceOf(market, o.symbol);
      let hit: { price: number; t: number } | null = null;
      if (o.opt && optionExpired(o.opt, now)) {
        cancel(o, "Contract expired");
        changed = progressed = true;
        continue;
      }

      const history = market.candles[o.symbol];
      if (history && now - o.checkedAt > CATCH_UP_AFTER_MS) {
        const since = o.checkedAt / 1000;
        for (const c of history.candles) {
          // Fine candles may straddle the order's start; coarse ones must begin after it.
          const counts = history.intervalSec <= 120 ? c.t + history.intervalSec > since : c.t >= since;
          if (!counts) continue;
          const p = candleTrigger(o, c);
          if (p != null) {
            hit = { price: p, t: Math.min(now, Math.max(o.checkedAt, c.t * 1000)) };
            break;
          }
        }
        o.checkedAt = now;
        changed = true;
      }
      if (!hit && live != null) {
        const p = liveTrigger(o, live);
        if (p != null) hit = { price: p, t: now };
      }
      if (!hit) continue;

      if (o.role) {
        // Exit orders only ever close what is still open.
        const pos = acct.positions.find((x) => x.symbol === o.symbol);
        const closes = pos && (o.side === "sell" ? pos.qty > 0 : pos.qty < 0);
        if (!closes) {
          cancel(o, "Position closed");
          changed = progressed = true;
          continue;
        }
        o.qty = Math.min(o.qty, Math.abs(pos.qty));
      }
      const problem = riskProblem(acct, o, hit.price, market);
      if (problem) {
        o.status = "rejected";
        o.reason = problem;
      } else {
        fill(acct, o, hit.price, hit.t);
      }
      changed = progressed = true;
    }
    if (!progressed) break;
  }

  // Record equity for the performance chart.
  const priced = acct.positions.every((p) => priceOf(market, p.symbol) != null);
  const last = acct.equity[acct.equity.length - 1];
  if (priced && (!last || now - last.t >= SNAPSHOT_EVERY_MS || (changed && now - last.t > 5_000))) {
    acct.equity.push({ t: now, v: Math.round(equityOf(acct, market) * 100) / 100 });
    changed = true;
  }
  return changed;
}

/* -------------------------------------------------------- market data */

function catchUpRange(ageMs: number): RangeKey {
  if (ageMs <= 16 * 3600_000) return "1D";
  if (ageMs <= 5 * 86400_000) return "5D";
  if (ageMs <= 30 * 86400_000) return "1M";
  return "6M";
}

const INTERVAL_SEC: Record<string, number> = { "2m": 120, "15m": 900, "1h": 3600, "1d": 86400 };

async function loadMarket(acct: PaperAccount, now: number, extra: string[] = []): Promise<Market> {
  const working = acct.orders.filter((o) => o.status === "working");
  const symbols = [...new Set([...acct.positions.map((p) => p.symbol), ...working.map((o) => o.symbol), ...extra])];
  const list = symbols.length ? await getQuotes(symbols) : [];
  const quotes: Record<string, Quote> = {};
  for (const q of list) quotes[q.symbol] = q;

  // Which symbols have orders that haven't been checked for a while?
  const stale = new Map<string, number>();
  for (const o of working) {
    // Option contracts have no usable price history; they are checked live only.
    if (!o.opt && o.type !== "market" && now - o.checkedAt > CATCH_UP_AFTER_MS) {
      stale.set(o.symbol, Math.min(stale.get(o.symbol) ?? Infinity, o.checkedAt));
    }
  }
  const candles: Market["candles"] = {};
  await Promise.all(
    [...stale].map(async ([symbol, since]) => {
      try {
        const chart = await getChart(symbol, catchUpRange(now - since));
        candles[symbol] = { intervalSec: INTERVAL_SEC[chart.interval] ?? 900, candles: chart.candles };
      } catch {
        // No history available: fall back to the live price only.
      }
    }),
  );

  // Expired option contracts settle against the underlying's close on expiry day.
  const settle: Market["settle"] = {};
  await Promise.all(
    acct.positions
      .filter((p) => p.opt && optionExpired(p.opt, now))
      .map(async (p) => {
        try {
          const chart = await getChart(p.opt!.underlying, "6M");
          const dayEnd = p.opt!.expiry + 86400;
          const onDay = chart.candles.filter((c) => c.t < dayEnd);
          const bar = onDay[onDay.length - 1];
          if (bar) settle[p.symbol] = bar.c;
        } catch {
          // Try again on the next visit.
        }
      }),
  );
  return { quotes, candles, settle };
}

/* ---------------------------------------------------------- operations */

/** The user's account, after bringing any waiting orders up to date. Null if not set up. */
export async function getAccount(username: string): Promise<PaperAccount | null> {
  const acct = await load(username);
  if (!acct) return null;
  const now = Date.now();
  const hasWorking = acct.orders.some((o) => o.status === "working");
  const last = acct.equity[acct.equity.length - 1];
  const snapshotDue = acct.positions.length > 0 && (!last || now - last.t >= SNAPSHOT_EVERY_MS);
  const hasExpired = acct.positions.some((p) => p.opt && optionExpired(p.opt, now));
  if (!hasWorking && !snapshotDue && !hasExpired) return acct;

  let market: Market;
  try {
    market = await loadMarket(acct, now);
  } catch {
    return acct; // market data hiccup: show the account as it stands
  }
  // Dry run first, so the common "nothing happened" poll costs no write.
  if (!evaluate(structuredClone(acct), market, now)) return acct;
  return withLock(username, async () => {
    const fresh = await load(username);
    if (!fresh) return null;
    if (evaluate(fresh, market, now)) await save(username, fresh);
    return fresh;
  });
}

function num(v: unknown): number | null {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function cleanSettings(input: Record<string, unknown>, base: PaperSettings): PaperSettings {
  const s = { ...base };
  const commission = num(input.commission);
  if (commission != null) {
    if (commission < 0 || commission > 100) throw new PaperError("Commission must be between $0 and $100.");
    s.commission = Math.round(commission * 100) / 100;
  }
  if (input.leverage != null) {
    if (input.leverage !== 1 && input.leverage !== 2) throw new PaperError("Leverage must be 1× or 2×.");
    s.leverage = input.leverage;
  }
  if (typeof input.allowShort === "boolean") s.allowShort = input.allowShort;
  if (typeof input.confirmOrders === "boolean") s.confirmOrders = input.confirmOrders;
  if (input.qtyMode === "shares" || input.qtyMode === "dollars") s.qtyMode = input.qtyMode;
  return s;
}

/** Create the account, or wipe it and start over, with a chosen starting balance. */
export async function setupAccount(username: string, input: Record<string, unknown>): Promise<PaperAccount> {
  const startingCash = num(input.startingCash);
  if (startingCash == null || startingCash < 100 || startingCash > 100_000_000) {
    throw new PaperError("Starting balance must be between $100 and $100,000,000.");
  }
  return withLock(username, async () => {
    const existing = await load(username);
    const now = Date.now();
    const acct: PaperAccount = {
      v: 1,
      createdAt: now,
      startingCash: Math.round(startingCash * 100) / 100,
      cash: Math.round(startingCash * 100) / 100,
      settings: cleanSettings(input, existing?.settings ?? DEFAULT_SETTINGS),
      positions: [],
      orders: [],
      trades: [],
      equity: [{ t: now, v: Math.round(startingCash * 100) / 100 }],
    };
    await save(username, acct);
    return acct;
  });
}

export async function updateSettings(username: string, input: Record<string, unknown>): Promise<PaperAccount> {
  return withLock(username, async () => {
    const acct = await load(username);
    if (!acct) throw new PaperError("Set up your paper account first.", 404);
    acct.settings = cleanSettings(input, acct.settings);
    await save(username, acct);
    return acct;
  });
}

export async function cancelOrder(username: string, id: unknown): Promise<PaperAccount> {
  return withLock(username, async () => {
    const acct = await load(username);
    if (!acct) throw new PaperError("Set up your paper account first.", 404);
    const order = acct.orders.find((o) => o.id === id);
    if (!order || order.status !== "working") throw new PaperError("That order is no longer waiting.", 409);
    cancel(order, "Cancelled by you");
    await save(username, acct);
    return acct;
  });
}

export interface OrderInput {
  symbol?: unknown;
  side?: unknown;
  type?: unknown;
  qty?: unknown;
  limitPrice?: unknown;
  stopPrice?: unknown;
  tp?: unknown;
  sl?: unknown;
  /** Close the whole position in `symbol` at market; side and qty are worked out here. */
  close?: unknown;
}

export async function placeOrder(
  username: string,
  input: OrderInput,
): Promise<{ account: PaperAccount; order: Order }> {
  const symbol = typeof input.symbol === "string" ? input.symbol.trim().toUpperCase() : "";
  if (!/^[A-Z0-9.\-^=]{1,24}$/.test(symbol)) throw new PaperError("Pick a symbol to trade.");
  const opt = parseOptionSymbol(symbol) ?? undefined;

  return withLock(username, async () => {
    const acct = await load(username);
    if (!acct) throw new PaperError("Set up your paper account first.", 404);
    const now = Date.now();
    const market = await loadMarket(acct, now, [symbol]);
    const quote = market.quotes[symbol];
    let price: number;
    if (opt) {
      if (!quote || quote.quoteType !== "OPTION") throw new PaperError("That option contract wasn't found.");
      if (optionExpired(opt, now)) throw new PaperError("That contract has expired.");
      // Filled in once the side is known: options buy at the ask and sell at the bid.
      price = tradePrice(quote) ?? 0;
    } else {
      const blocked = untradableReason(quote);
      if (blocked) throw new PaperError(blocked);
      price = tradePrice(quote)!;
    }

    let side: Side;
    let type: OrderType;
    let qty: number | null;
    if (input.close === true) {
      const pos = acct.positions.find((p) => p.symbol === symbol);
      if (!pos) throw new PaperError(`You have no ${symbol} position to close.`, 409);
      side = pos.qty > 0 ? "sell" : "buy";
      type = "market";
      qty = Math.abs(pos.qty);
    } else {
      if (input.side !== "buy" && input.side !== "sell") throw new PaperError("Choose buy or sell.");
      if (input.type !== "market" && input.type !== "limit" && input.type !== "stop") {
        throw new PaperError("Choose an order type.");
      }
      side = input.side;
      type = input.type;
      qty = num(input.qty);
    }
    if (qty == null || qty <= 0) {
      throw new PaperError(opt ? "Enter how many contracts to trade." : "Enter how many shares to trade.");
    }
    qty = round6(qty);
    if (qty <= 0 || qty > 1e9) throw new PaperError("That quantity is out of range.");

    const order: Order = { id: newId(), symbol, side, type, qty, status: "working", createdAt: now, checkedAt: now };
    if (opt) {
      if (!Number.isInteger(qty) || qty > 10_000) throw new PaperError("Options trade in whole contracts (up to 10,000).");
      if (type === "stop") throw new PaperError("Option orders can be market or limit.");
      if ((input.tp != null && input.tp !== "") || (input.sl != null && input.sl !== "")) {
        throw new PaperError("Take profit and stop loss aren't available for options.");
      }
      const p = optionFillPrice(quote, side);
      if (p == null || (side === "buy" && p <= 0)) throw new PaperError("There is no price to trade this contract at right now.");
      price = p;
      order.opt = opt;
    }

    const positive = (v: unknown, name: string): number => {
      const n = num(v);
      if (n == null || n <= 0 || n > 1e9) throw new PaperError(`Enter a valid ${name}.`);
      return n;
    };
    if (type === "limit") order.limitPrice = positive(input.limitPrice, "limit price");
    if (type === "stop") {
      order.stopPrice = positive(input.stopPrice, "stop price");
      if (side === "buy" ? order.stopPrice <= price : order.stopPrice >= price) {
        throw new PaperError(
          side === "buy"
            ? `A buy stop must be above the current price ($${price}). To buy below it, use a limit order.`
            : `A sell stop must be below the current price ($${price}). To sell above it, use a limit order.`,
        );
      }
    }

    // Take profit / stop loss must sit on the right sides of the entry price.
    const entry = order.limitPrice ?? order.stopPrice ?? price;
    if (input.tp != null && input.tp !== "") {
      order.tp = positive(input.tp, "take-profit price");
      if (side === "buy" ? order.tp <= entry : order.tp >= entry) {
        throw new PaperError(`Take profit must be ${side === "buy" ? "above" : "below"} the entry price.`);
      }
    }
    if (input.sl != null && input.sl !== "") {
      order.sl = positive(input.sl, "stop-loss price");
      if (side === "buy" ? order.sl >= entry : order.sl <= entry) {
        throw new PaperError(`Stop loss must be ${side === "buy" ? "below" : "above"} the entry price.`);
      }
    }

    // Reject up front what could never be afforded, rather than leaving it to fail later.
    // A limit never fills worse than its price, and fills at the market if that is better.
    const worstFill =
      type === "market"
        ? price
        : type === "limit"
          ? side === "buy"
            ? Math.min(entry, price)
            : Math.max(entry, price)
          : entry;
    const problem = riskProblem(acct, order, worstFill, market);
    if (problem) throw new PaperError(problem);

    acct.orders.push(order);
    evaluate(acct, market, now);
    await save(username, acct);
    const placed = acct.orders.find((o) => o.id === order.id) ?? order;
    if (placed.status === "rejected") throw new PaperError(placed.reason ?? "Order rejected.");
    return { account: acct, order: placed };
  });
}
