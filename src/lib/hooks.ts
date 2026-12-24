"use client";

import useSWR from "swr";
import type {
  ChartData,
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

/** Live quotes, re-polled every few seconds while the tab is visible. */
export function useQuotes(symbols: string[], intervalMs = 5000) {
  const { data, error, isLoading } = useSWR<Quote[]>(
    symbols.length ? `/api/quotes?symbols=${list(symbols)}` : null,
    fetcher,
    { refreshInterval: intervalMs, keepPreviousData: true, dedupingInterval: 2000 },
  );
  const bySymbol: Record<string, Quote> = {};
  for (const q of data ?? []) bySymbol[q.symbol] = q;
  return { quotes: bySymbol, error, isLoading };
}

export function useSparks(symbols: string[]) {
  const { data } = useSWR<Spark[]>(
    symbols.length ? `/api/sparks?symbols=${list(symbols)}` : null,
    fetcher,
    { refreshInterval: 60_000, keepPreviousData: true },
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
      refreshInterval: range === "1D" ? 15_000 : range === "5D" ? 60_000 : 0,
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
    refreshInterval: 5 * 60_000,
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
