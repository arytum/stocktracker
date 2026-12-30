"use client";

import { useSyncExternalStore } from "react";

/**
 * Display preferences (which chart indicators are on, which panels show).
 * They only affect how things look, so they are kept in this browser rather
 * than on the account.
 */

export interface Prefs {
  volume: boolean;
  sma20: boolean;
  sma50: boolean;
  sma200: boolean;
  ema20: boolean;
  bollinger: boolean;
  vwap: boolean;
  rsi: boolean;
  macd: boolean;
  /** Paper trading layout. */
  paperSummary: boolean;
  paperChart: boolean;
  paperLines: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  volume: true,
  sma20: false,
  sma50: false,
  sma200: false,
  ema20: false,
  bollinger: false,
  vwap: false,
  rsi: false,
  macd: false,
  paperSummary: true,
  paperChart: true,
  paperLines: true,
};

const KEY = "st.prefs.v1";
let value: Prefs | null = null;
const listeners = new Set<() => void>();

function read(): Prefs {
  if (value) return value;
  try {
    const raw = window.localStorage.getItem(KEY);
    value = { ...DEFAULT_PREFS, ...(raw ? (JSON.parse(raw) as Partial<Prefs>) : {}) };
  } catch {
    value = DEFAULT_PREFS;
  }
  return value;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_PREFS);
}

export function setPref<K extends keyof Prefs>(key: K, next: Prefs[K]) {
  value = { ...read(), [key]: next };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // Storage unavailable: the choice lasts for this visit only.
  }
  listeners.forEach((fn) => fn());
}
