"use client";

import useSWR from "swr";
import type { PaperAccount } from "./paper-shared";
import type {
  ChartData,
  OptionChain,
  Movers,
  NewsItem,
  Profile,
  Quote,
  RangeKey,
  SearchResult,
  Spark,
} from "./types";

export async function fetcher<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `Request failed (${res.status})`);
  }
  return res.json();
}

const list = (symbols: string[]) => encodeURIComponent([...symbols].sort().join(","));

/**
 * How often to re-poll, given what the quotes say about the market: fast while
 * stocks are trading, slower before and after hours, and slowest when everything
 * is closed (prices can't change then, so polling would only burn requests).
 */
function quoteInterval(quotes: Quote[] | undefined, fastest: number): number {
  if (!quotes?.length) return fastest;
  // Crypto and futures trade almost around the clock; they don't say whether stocks are open.
  const stocks = quotes.filter((q) => q.quoteType !== "CRYPTOCURRENCY" && q.quoteType !== "FUTURE");
  if (stocks.some((q) => q.marketState === "REGULAR")) return fastest;
  if (stocks.some((q) => q.marketState.startsWith("PRE") || q.marketState.startsWith("POST"))) {
    return Math.max(fastest, 5000);
  }
  // Only the round-the-clock instruments can still be moving.
  return stocks.length < quotes.length ? Math.max(fastest, 5000) : Math.max(fastest, 30_000);
}

/** Live quotes, re-polled every couple of seconds while the tab is visible and markets are open. */
export function useQuotes(symbols: string[], intervalMs = 2000) {
  const { data, error, isLoading } = useSWR<Quote[]>(
    symbols.length ? `/api/quotes?symbols=${list(symbols)}` : null,
    fetcher,
    {
      refreshInterval: (latest) => quoteInterval(latest, intervalMs),
      keepPreviousData: true,
      dedupingInterval: 1000,
    },
  );
  const bySymbol: Record<string, Quote> = {};
  for (const q of data ?? []) bySymbol[q.symbol] = q;
  return { quotes: bySymbol, error, isLoading };
}

export function useSparks(symbols: string[]) {
  const { data } = useSWR<Spark[]>(
    symbols.length ? `/api/sparks?symbols=${list(symbols)}` : null,
    fetcher,
    { refreshInterval: 30_000, keepPreviousData: true },
  );
  const bySymbol: Record<string, Spark> = {};
  for (const s of data ?? []) bySymbol[s.symbol] = s;
  return bySymbol;
}

export function useChart(symbol: string, range: RangeKey) {
  return useSWR<ChartData>(
    `/api/chart?symbol=${encodeURIComponent(symbol)}&range=${range}`,
    fetcher,
    {
      refreshInterval: range === "1D" ? 10_000 : range === "5D" ? 60_000 : 0,
      revalidateOnFocus: false,
    },
  );
}

export function useSearch(query: string) {
  const q = query.trim();
  return useSWR<SearchResult[]>(q ? `/api/search?q=${encodeURIComponent(q)}` : null, fetcher, {
    keepPreviousData: true,
    revalidateOnFocus: false,
  });
}

export function useNews(query: string) {
  return useSWR<NewsItem[]>(`/api/news?q=${encodeURIComponent(query)}`, fetcher, {
    refreshInterval: 60_000,
    revalidateOnFocus: false,
  });
}

export function useProfile(symbol: string) {
  return useSWR<Profile>(`/api/profile?symbol=${encodeURIComponent(symbol)}`, fetcher, {
    revalidateOnFocus: false,
  });
}

export function useMovers() {
  return useSWR<Movers>("/api/movers", fetcher, {
    refreshInterval: 60_000,
    revalidateOnFocus: false,
  });
}

/** The signed-in user's paper trading account; null until they set one up. */
export function usePaper() {
  return useSWR<{ account: PaperAccount | null }>("/api/paper", fetcher, {
    // Waiting orders are checked server-side on each fetch, so poll faster while any exist.
    refreshInterval: (d) => (d?.account?.orders.some((o) => o.status === "working") ? 15_000 : 60_000),
  });
}

/** One expiry of a symbol's option chain; pass null as the symbol to skip fetching. */
export function useOptionChain(symbol: string | null, expiry: number | null) {
  return useSWR<OptionChain>(
    symbol ? `/api/options?symbol=${encodeURIComponent(symbol)}${expiry ? `&expiry=${expiry}` : ""}` : null,
    fetcher,
    { refreshInterval: 15_000, keepPreviousData: true, revalidateOnFocus: false },
  );
}
