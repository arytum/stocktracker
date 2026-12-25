"use client";

import { useSyncExternalStore } from "react";
import { newId, type Lot, type UserData } from "./userdata";

/**
 * The signed-in user's watchlist and portfolio lots.
 *
 * The data lives on the server under their account (/api/userdata). This
 * module loads it once, keeps a copy in memory for instant UI updates, and
 * saves changes back in the background.
 */

export type { Lot };

interface State extends UserData {
  loaded: boolean;
  username: string | null;
}

const EMPTY: State = { loaded: false, username: null, watchlist: [], lots: [] };
let state: State = EMPTY;
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;
let saveTimer: number | undefined;
let saving: Promise<unknown> = Promise.resolve();
let dirty = false;

function emit() {
  listeners.forEach((fn) => fn());
}

function toLogin() {
  // A full page load (not a client-side route change) so no signed-in state lingers.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  if (!window.location.pathname.startsWith("/login")) window.location.assign("/login");
}

function load(): Promise<void> {
  loading ??= (async () => {
    try {
      const res = await fetch("/api/userdata", { cache: "no-store" });
      if (res.status === 401) return toLogin();
      if (!res.ok) throw new Error(`Could not load your data (${res.status})`);
      const body = (await res.json()) as UserData & { username: string };
      // Don't clobber edits made while the request was in flight.
      if (!dirty) {
        state = { loaded: true, username: body.username, watchlist: body.watchlist, lots: body.lots };
        emit();
      }
    } catch (err) {
      console.error(err);
      loading = null; // allow a retry
      window.setTimeout(load, 5000);
    }
  })();
  return loading;
}

function save() {
  dirty = true;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    const body = JSON.stringify({ watchlist: state.watchlist, lots: state.lots });
    saving = saving.then(async () => {
      try {
        const res = await fetch("/api/userdata", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
        });
        if (res.status === 401) return toLogin();
        if (!res.ok) throw new Error(`Save failed (${res.status})`);
        dirty = false;
      } catch (err) {
        console.error(err);
        window.setTimeout(save, 4000); // try again shortly
      }
    });
  }, 250);
}

function update(change: (s: State) => Partial<UserData>) {
  if (!state.loaded) return; // nothing to edit until the account's data has arrived
  state = { ...state, ...change(state) };
  emit();
  save();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  void load();
  // Pick up changes made on another device when the tab is looked at again.
  const onVisible = () => {
    if (document.visibilityState === "visible" && !dirty) {
      loading = null;
      void load();
    }
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    listeners.delete(fn);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(EMPTY),
  );
}

export const useWatchlist = () => useStore((s) => s.watchlist);
export const useLots = () => useStore((s) => s.lots);
/** False until the account's data has been fetched. */
export const useUserLoaded = () => useStore((s) => s.loaded);
export const useUsername = () => useStore((s) => s.username);

export function toggleWatch(symbol: string) {
  update((s) => ({
    watchlist: s.watchlist.includes(symbol)
      ? s.watchlist.filter((x) => x !== symbol)
      : [...s.watchlist, symbol],
  }));
}

export function removeWatch(symbol: string) {
  update((s) => ({ watchlist: s.watchlist.filter((x) => x !== symbol) }));
}

export function addLot(lot: Omit<Lot, "id">) {
  update((s) => ({ lots: [...s.lots, { ...lot, id: newId() }] }));
}

export function removeLot(id: string) {
  update((s) => ({ lots: s.lots.filter((l) => l.id !== id) }));
}

export function removeSymbolLots(symbol: string) {
  update((s) => ({ lots: s.lots.filter((l) => l.symbol !== symbol) }));
}

export async function logOut() {
  await saving.catch(() => undefined);
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/login");
}
