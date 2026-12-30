// Server-only market data provider.
//
// Everything the rest of the app needs goes through the functions exported
// here. The upstream source is a public but unofficial, undocumented JSON
// feed with no licence or service guarantee; to move to a licensed, keyed
// provider, reimplement this one file.
/* eslint-disable @typescript-eslint/no-explicit-any -- upstream responses are untyped JSON */
import "server-only";
import type {
  Candle,
  OptionChain,
  OptionContract,
  ChartData,
  Movers,
  NewsItem,
  Profile,
  Quote,
  RangeKey,
  SearchResult,
  Spark,
} from "./types";

const UA = "Mozilla/5.0";
const Q1 = "https://query1.finance.yahoo.com";
const Q2 = "https://query2.finance.yahoo.com";

/* ---------------------------------------------------------------- cache */

type Entry = { exp: number; value: Promise<unknown> };
const cache = new Map<string, Entry>();

/** Tiny in-memory TTL cache that also de-duplicates in-flight requests. */
function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.exp > now) return hit.value as Promise<T>;
  const value = load().catch((err) => {
    cache.delete(key);
    throw err;
  });
  cache.set(key, { exp: now + ttlMs, value });
  if (cache.size > 500) {
    for (const [k, e] of cache) if (e.exp <= now) cache.delete(k);
  }
  return value;
}

/* ----------------------------------------------------------- transport */

let session: { cookie: string; crumb: string; exp: number } | null = null;
let sessionInFlight: Promise<{ cookie: string; crumb: string }> | null = null;

async function getSession() {
  if (session && session.exp > Date.now()) return session;
  sessionInFlight ??= (async () => {
    const res = await fetch("https://fc.yahoo.com/", {
      headers: { "User-Agent": UA },
      redirect: "manual",
      cache: "no-store",
    });
    const cookie = res.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const crumbRes = await fetch(`${Q2}/v1/test/getcrumb`, {
      headers: { "User-Agent": UA, Cookie: cookie },
      cache: "no-store",
    });
    const crumb = (await crumbRes.text()).trim();
    if (!crumbRes.ok || !crumb || crumb.includes(" ")) {
      throw new Error(`Could not start data session (${crumbRes.status})`);
    }
    session = { cookie, crumb, exp: Date.now() + 60 * 60 * 1000 };
    return session;
  })().finally(() => {
    sessionInFlight = null;
  });
  return sessionInFlight;
}

async function getJson(url: string, auth = false, retry = true): Promise<any> {
  const headers: Record<string, string> = { "User-Agent": UA, Accept: "application/json" };
  let finalUrl = url;
  if (auth) {
    const s = await getSession();
    headers.Cookie = s.cookie;
    finalUrl += `${url.includes("?") ? "&" : "?"}crumb=${encodeURIComponent(s.crumb)}`;
  }
  const res = await fetch(finalUrl, { headers, cache: "no-store" });
  if (auth && (res.status === 401 || res.status === 403) && retry) {
    session = null;
    return getJson(url, auth, false);
  }
  if (!res.ok) {
    throw new UpstreamError(res.status, `Market data request failed (${res.status})`);
  }
  return res.json();
}

export class UpstreamError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/* -------------------------------------------------------------- quotes */

function toQuote(q: any): Quote {
  const state: string = q.marketState ?? "CLOSED";
  let extPrice: number | null = null;
  let extChange: number | null = null;
  let extChangePct: number | null = null;
  let extLabel: Quote["extLabel"] = null;
  if (state.startsWith("PRE") && num(q.preMarketPrice) != null) {
    extPrice = q.preMarketPrice;
    extChange = num(q.preMarketChange);
    extChangePct = num(q.preMarketChangePercent);
    extLabel = "Pre-market";
  } else if (state !== "REGULAR" && num(q.postMarketPrice) != null) {
    extPrice = q.postMarketPrice;
    extChange = num(q.postMarketChange);
    extChangePct = num(q.postMarketChangePercent);
    extLabel = "After hours";
  }
  return {
    symbol: q.symbol,
    name: q.longName ?? q.shortName ?? q.symbol,
    quoteType: q.quoteType ?? "EQUITY",
    exchange: q.fullExchangeName ?? q.exchange ?? "",
    currency: q.currency ?? "USD",
    marketState: state,
    price: num(q.regularMarketPrice),
    change: num(q.regularMarketChange),
    changePct: num(q.regularMarketChangePercent),
    prevClose: num(q.regularMarketPreviousClose),
    open: num(q.regularMarketOpen),
    dayHigh: num(q.regularMarketDayHigh),
    dayLow: num(q.regularMarketDayLow),
    volume: num(q.regularMarketVolume),
    avgVolume: num(q.averageDailyVolume3Month),
    marketCap: num(q.marketCap),
    pe: num(q.trailingPE),
    forwardPE: num(q.forwardPE),
    eps: num(q.epsTrailingTwelveMonths),
    dividendYield: num(q.dividendYield),
    fiftyTwoWeekHigh: num(q.fiftyTwoWeekHigh),
    fiftyTwoWeekLow: num(q.fiftyTwoWeekLow),
    bid: num(q.bid),
    ask: num(q.ask),
    time: num(q.regularMarketTime),
    extPrice,
    extChange,
    extChangePct,
    extLabel,
    earningsDate: num(q.earningsTimestampStart) ?? num(q.earningsTimestamp),
    delayMinutes: num(q.exchangeDataDelayedBy),
  };
}

export function normalizeSymbols(input: string): string[] {
  const seen = new Set<string>();
  for (const raw of input.split(",")) {
    const s = raw.trim().toUpperCase();
    // Long enough for option contract symbols (up to 21 characters).
    if (s && /^[A-Z0-9.\-^=]{1,24}$/.test(s)) seen.add(s);
  }
  return [...seen].slice(0, 100);
}

export async function getQuotes(symbols: string[]): Promise<Quote[]> {
  if (symbols.length === 0) return [];
  const key = [...symbols].sort().join(",");
  const quotes = await cached(`q:${key}`, 1500, async () => {
    const data = await getJson(
      `${Q2}/v7/finance/quote?symbols=${encodeURIComponent(key)}`,
      true,
    );
    return ((data?.quoteResponse?.result ?? []) as any[]).map(toQuote);
  });
  const bySymbol = new Map(quotes.map((q) => [q.symbol, q]));
  return symbols.map((s) => bySymbol.get(s)).filter((q): q is Quote => !!q);
}

/* -------------------------------------------------------------- charts */

const RANGE_PARAMS: Record<RangeKey, { range: string; interval: string; ttl: number }> = {
  "1D": { range: "1d", interval: "2m", ttl: 10_000 },
  "5D": { range: "5d", interval: "15m", ttl: 30_000 },
  "1M": { range: "1mo", interval: "1h", ttl: 60_000 },
  "6M": { range: "6mo", interval: "1d", ttl: 5 * 60_000 },
  YTD: { range: "ytd", interval: "1d", ttl: 5 * 60_000 },
  "1Y": { range: "1y", interval: "1d", ttl: 5 * 60_000 },
  "5Y": { range: "5y", interval: "1wk", ttl: 30 * 60_000 },
  MAX: { range: "max", interval: "1mo", ttl: 60 * 60_000 },
};

export async function getChart(symbol: string, rangeKey: RangeKey): Promise<ChartData> {
  const p = RANGE_PARAMS[rangeKey];
  return cached(`c:${symbol}:${rangeKey}`, p.ttl, async () => {
    const data = await getJson(
      `${Q1}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${p.range}&interval=${p.interval}&includePrePost=false`,
    );
    const r = data?.chart?.result?.[0];
    if (!r) throw new UpstreamError(404, `No chart data for ${symbol}`);
    const ts: number[] = r.timestamp ?? [];
    const q = r.indicators?.quote?.[0] ?? {};
    const candles: Candle[] = [];
    for (let i = 0; i < ts.length; i++) {
      const c = q.close?.[i];
      if (c == null) continue;
      candles.push({
        t: ts[i],
        o: q.open?.[i] ?? c,
        h: q.high?.[i] ?? c,
        l: q.low?.[i] ?? c,
        c,
        v: q.volume?.[i] ?? 0,
      });
    }
    return {
      symbol,
      range: rangeKey,
      interval: p.interval,
      gmtoffset: r.meta?.gmtoffset ?? 0,
      prevClose: num(r.meta?.chartPreviousClose) ?? num(r.meta?.previousClose),
      currency: r.meta?.currency ?? "USD",
      candles,
    };
  });
}

export async function getSparks(symbols: string[]): Promise<Spark[]> {
  if (symbols.length === 0) return [];
  const key = [...symbols].sort().join(",");
  return cached(`s:${key}`, 30_000, async () => {
    const out: Spark[] = [];
    // The endpoint accepts a limited number of symbols per call.
    for (let i = 0; i < symbols.length; i += 20) {
      const chunk = symbols.slice(i, i + 20);
      const data = await getJson(
        `${Q1}/v8/finance/spark?symbols=${encodeURIComponent(chunk.join(","))}&range=1d&interval=5m`,
      );
      for (const s of chunk) {
        const r = data?.[s];
        if (!r) continue;
        out.push({
          symbol: s,
          prevClose: num(r.chartPreviousClose) ?? num(r.previousClose),
          closes: ((r.close ?? []) as (number | null)[]).filter(
            (v): v is number => v != null,
          ),
        });
      }
    }
    return out;
  });
}

/* ------------------------------------------------------- search & news */

function toNews(n: any): NewsItem {
  const res: any[] = n.thumbnail?.resolutions ?? [];
  const thumb =
    res.find((r) => r.tag === "140x140")?.url ?? res[res.length - 1]?.url ?? null;
  return {
    id: n.uuid,
    title: n.title,
    publisher: n.publisher ?? "",
    link: n.link,
    time: n.providerPublishTime ?? 0,
    thumbnail: thumb,
    tickers: n.relatedTickers ?? [],
  };
}

export async function search(query: string): Promise<SearchResult[]> {
  const q = query.trim().slice(0, 40);
  if (!q) return [];
  return cached(`search:${q.toLowerCase()}`, 5 * 60_000, async () => {
    const data = await getJson(
      `${Q1}/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`,
    );
    return ((data?.quotes ?? []) as any[])
      .filter((x) => x.symbol && x.isYahooFinance !== false)
      .map((x) => ({
        symbol: x.symbol,
        name: x.longname ?? x.shortname ?? x.symbol,
        exchange: x.exchDisp ?? x.exchange ?? "",
        type: x.typeDisp ?? x.quoteType ?? "",
      }));
  });
}

export async function getNews(query: string, count = 10): Promise<NewsItem[]> {
  const q = query.trim().slice(0, 40);
  if (!q) return [];
  return cached(`news:${q.toLowerCase()}:${count}`, 60_000, async () => {
    const data = await getJson(
      `${Q1}/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=0&newsCount=${count}`,
    );
    return ((data?.news ?? []) as any[])
      .filter((n) => n.title && n.link)
      .map(toNews)
      .sort((a, b) => b.time - a.time);
  });
}

/* ------------------------------------------------------------- profile */

export async function getProfile(symbol: string): Promise<Profile> {
  return cached(`p:${symbol}`, 6 * 60 * 60_000, async () => {
    const empty: Profile = {
      symbol,
      description: null,
      sector: null,
      industry: null,
      website: null,
      employees: null,
      city: null,
      country: null,
      beta: null,
      profitMargin: null,
      priceToBook: null,
      sharesOutstanding: null,
    };
    let r: any;
    try {
      const data = await getJson(
        `${Q2}/v10/finance/quoteSummary/${encodeURIComponent(symbol)}?modules=assetProfile,summaryDetail,defaultKeyStatistics`,
        true,
      );
      r = data?.quoteSummary?.result?.[0];
    } catch (err) {
      // Indices, currencies etc. have no profile.
      if (err instanceof UpstreamError && err.status === 404) return empty;
      throw err;
    }
    if (!r) return empty;
    const ap = r.assetProfile ?? {};
    const sd = r.summaryDetail ?? {};
    const ks = r.defaultKeyStatistics ?? {};
    return {
      symbol,
      description: ap.longBusinessSummary ?? null,
      sector: ap.sectorDisp ?? ap.sector ?? null,
      industry: ap.industryDisp ?? ap.industry ?? null,
      website: ap.website ?? null,
      employees: num(ap.fullTimeEmployees),
      city: ap.city ?? null,
      country: ap.country ?? null,
      beta: num(sd.beta?.raw) ?? num(ks.beta?.raw),
      profitMargin: num(ks.profitMargins?.raw),
      priceToBook: num(ks.priceToBook?.raw),
      sharesOutstanding: num(ks.sharesOutstanding?.raw),
    };
  });
}

/* -------------------------------------------------------------- movers */

async function screener(id: string, count: number): Promise<Quote[]> {
  const data = await getJson(
    `${Q2}/v1/finance/screener/predefined/saved?scrIds=${id}&count=${count}`,
    true,
  );
  return ((data?.finance?.result?.[0]?.quotes ?? []) as any[]).map(toQuote);
}

export async function getMovers(count = 6): Promise<Movers> {
  return cached(`movers:${count}`, 60_000, async () => {
    const [gainers, losers, actives] = await Promise.all([
      screener("day_gainers", count),
      screener("day_losers", count),
      screener("most_actives", count),
    ]);
    return { gainers, losers, actives };
  });
}

/* ------------------------------------------------------------- options */

function toContract(c: any): OptionContract {
  return {
    symbol: c.contractSymbol,
    strike: c.strike,
    last: num(c.lastPrice),
    bid: num(c.bid),
    ask: num(c.ask),
    change: num(c.change),
    changePct: num(c.percentChange),
    volume: num(c.volume),
    openInterest: num(c.openInterest),
    iv: num(c.impliedVolatility),
    itm: !!c.inTheMoney,
  };
}

/** The option chain for one expiry of a stock or ETF (the nearest expiry if none is given). */
export async function getOptionChain(symbol: string, expiry?: number): Promise<OptionChain> {
  return cached(`opt:${symbol}:${expiry ?? "next"}`, 15_000, async () => {
    const data = await getJson(
      `${Q2}/v7/finance/options/${encodeURIComponent(symbol)}${expiry ? `?date=${expiry}` : ""}`,
      true,
    );
    const r = data?.optionChain?.result?.[0];
    if (!r) throw new UpstreamError(404, `No options for ${symbol}`);
    const o = r.options?.[0];
    return {
      underlying: r.underlyingSymbol ?? symbol,
      price: num(r.quote?.regularMarketPrice),
      expirations: (r.expirationDates ?? []) as number[],
      expiry: num(o?.expirationDate),
      calls: ((o?.calls ?? []) as any[]).map(toContract),
      puts: ((o?.puts ?? []) as any[]).map(toContract),
    };
  });
}
