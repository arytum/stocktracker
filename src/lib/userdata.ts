// Shape and validation of what is stored per account. Shared by client and server.

export interface Lot {
  id: string;
  symbol: string;
  shares: number;
  cost: number; // price paid per share
  date: string | null; // yyyy-mm-dd
}

export interface UserData {
  watchlist: string[];
  lots: Lot[];
}

export const DEFAULT_WATCHLIST = ["AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "TSLA"];

const SYMBOL = /^[A-Z0-9.\-^=]{1,20}$/;
const MAX_WATCHLIST = 100;
const MAX_LOTS = 500;

/** Coerce untrusted input into valid user data, dropping anything malformed. */
export function sanitizeUserData(input: unknown): UserData {
  const src = (input ?? {}) as { watchlist?: unknown; lots?: unknown };
  const watchlist: string[] = [];
  if (Array.isArray(src.watchlist)) {
    for (const s of src.watchlist) {
      if (typeof s !== "string") continue;
      const sym = s.trim().toUpperCase();
      if (SYMBOL.test(sym) && !watchlist.includes(sym)) watchlist.push(sym);
      if (watchlist.length >= MAX_WATCHLIST) break;
    }
  }
  const lots: Lot[] = [];
  if (Array.isArray(src.lots)) {
    for (const raw of src.lots) {
      if (!raw || typeof raw !== "object") continue;
      const l = raw as Record<string, unknown>;
      const symbol = typeof l.symbol === "string" ? l.symbol.trim().toUpperCase() : "";
      const shares = Number(l.shares);
      const cost = Number(l.cost);
      if (!SYMBOL.test(symbol)) continue;
      if (!Number.isFinite(shares) || shares <= 0 || shares > 1e12) continue;
      if (!Number.isFinite(cost) || cost < 0 || cost > 1e9) continue;
      const id = typeof l.id === "string" && /^[a-z0-9]{4,32}$/i.test(l.id) ? l.id : newId();
      const date = typeof l.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(l.date) ? l.date : null;
      lots.push({ id, symbol, shares, cost, date });
      if (lots.length >= MAX_LOTS) break;
    }
  }
  return { watchlist, lots };
}

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
