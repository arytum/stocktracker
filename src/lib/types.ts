export type MarketState = "PRE" | "REGULAR" | "POST" | "CLOSED" | string;

export interface Quote {
  symbol: string;
  name: string;
  quoteType: string;
  exchange: string;
  currency: string;
  marketState: MarketState;
  price: number | null;
  change: number | null;
  changePct: number | null;
  prevClose: number | null;
  open: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  volume: number | null;
  avgVolume: number | null;
  marketCap: number | null;
  pe: number | null;
  forwardPE: number | null;
  eps: number | null;
  dividendYield: number | null; // percent
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  bid: number | null;
  ask: number | null;
  time: number | null; // unix seconds of last regular trade
  extPrice: number | null; // pre/post market price when applicable
  extChange: number | null;
  extChangePct: number | null;
  extLabel: "Pre-market" | "After hours" | null;
  earningsDate: number | null;
  delayMinutes: number | null;
}

export interface Candle {
  t: number; // unix seconds (UTC)
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface ChartData {
  symbol: string;
  range: string;
  interval: string;
  gmtoffset: number;
  prevClose: number | null;
  currency: string;
  candles: Candle[];
}

export interface Spark {
  symbol: string;
  prevClose: number | null;
  closes: number[];
}

export interface SearchResult {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
}

export interface NewsItem {
  id: string;
  title: string;
  publisher: string;
  link: string;
  time: number;
  thumbnail: string | null;
  tickers: string[];
}

export interface Profile {
  symbol: string;
  description: string | null;
  sector: string | null;
  industry: string | null;
  website: string | null;
  employees: number | null;
  city: string | null;
  country: string | null;
  beta: number | null;
  profitMargin: number | null;
  priceToBook: number | null;
  sharesOutstanding: number | null;
}

export interface Movers {
  gainers: Quote[];
  losers: Quote[];
  actives: Quote[];
}

export const RANGES = ["1D", "5D", "1M", "6M", "YTD", "1Y", "5Y", "MAX"] as const;
export type RangeKey = (typeof RANGES)[number];

export interface OptionContract {
  /** Contract symbol, e.g. AAPL261230C00330000. */
  symbol: string;
  strike: number;
  last: number | null;
  bid: number | null;
  ask: number | null;
  change: number | null;
  changePct: number | null;
  volume: number | null;
  openInterest: number | null;
  /** Implied volatility as a fraction (0.25 = 25%). */
  iv: number | null;
  itm: boolean;
}

export interface OptionChain {
  underlying: string;
  price: number | null;
  /** Available expiry dates, unix seconds (00:00 UTC of the expiry day). */
  expirations: number[];
  /** The expiry these contracts belong to. */
  expiry: number | null;
  calls: OptionContract[];
  puts: OptionContract[];
}
