"use client";

import { useSyncExternalStore } from "react";

/**
 * Browser-local persistence for the watchlist and portfolio lots.
 * Everything lives in localStorage for now; this module is the single place to
 * change when accounts / a database are added.
 */

export interface Lot {
  id: string;
  symbol: string;
  shares: number;
  cost: number; // price paid per share
  date: string | null; // yyyy-mm-dd
}

const DEFAULT_WATCHLIST = ["AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "TSLA"];

function createStore<T>(key: string, fallback: T) {
  let value: T = fallback;
  let loaded = false;
  const listeners = new Set<() => void>();

  const read = () => {
    try {
      const raw = window.localStorage.getItem(key);
      value = raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      value = fallback;
    }
    loaded = true;
  };

  const subscribe = (fn: () => void) => {
    listeners.add(fn);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) {
        read();
        fn();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(fn);
      window.removeEventListener("storage", onStorage);
    };
  };

  const get = () => {
    if (!loaded) read();
    return value;
  };

  const set = (next: T | ((prev: T) => T)) => {
    value = typeof next === "function" ? (next as (p: T) => T)(get()) : next;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage full or unavailable; keep the in-memory value.
    }
    listeners.forEach((fn) => fn());
  };

  const use = () => useSyncExternalStore(subscribe, get, () => fallback);

  return { use, get, set };
}

const watchlistStore = createStore<string[]>("st.watchlist.v1", DEFAULT_WATCHLIST);
const lotsStore = createStore<Lot[]>("st.lots.v1", []);

export const useWatchlist = watchlistStore.use;
export const useLots = lotsStore.use;

export function toggleWatch(symbol: string) {
  watchlistStore.set((list) =>
    list.includes(symbol) ? list.filter((s) => s !== symbol) : [...list, symbol],
  );
}

export function removeWatch(symbol: string) {
  watchlistStore.set((list) => list.filter((s) => s !== symbol));
}

export function addLot(lot: Omit<Lot, "id">) {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  lotsStore.set((lots) => [...lots, { ...lot, id }]);
}

export function removeLot(id: string) {
  lotsStore.set((lots) => lots.filter((l) => l.id !== id));
}

export function removeSymbolLots(symbol: string) {
  lotsStore.set((lots) => lots.filter((l) => l.symbol !== symbol));
}
