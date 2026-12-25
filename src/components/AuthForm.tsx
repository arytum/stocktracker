"use client";

import Link from "next/link";
import { useState } from "react";

const input =
  "h-10 w-full rounded-lg border border-line bg-raised px-3 text-sm text-ink outline-none placeholder:text-faint focus:border-accent/70 focus:ring-2 focus:ring-accent/20";

/** Watchlist / holdings this browser saved before accounts existed, if any. */
function legacyData() {
  const read = (key: string) => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : undefined;
    } catch {
      return undefined;
    }
  };
  const watchlist = read("st.watchlist.v1");
  const lots = read("st.lots.v1");
  return watchlist || lots ? { watchlist, lots } : undefined;
}

/** Where to go after signing in: the page they were sent from, if it is one of ours. */
function destination(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const signup = mode === "signup";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (signup && password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/auth/${signup ? "signup" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          signup ? { username, password, code, importData: legacyData() } : { username, password },
        ),
      });
      if (res.ok) {
        // Full navigation so every page starts fresh with the new session.
        window.location.assign(destination());
        return;
      }
      const body = await res.json().catch(() => null);
      setError(body?.error ?? "Something went wrong. Please try again.");
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <div className="w-full max-w-sm rounded-2xl border border-line bg-panel p-6">
      <h2 className="text-lg font-semibold tracking-tight">
        {signup ? "Create your account" : "Log in"}
      </h2>
      <p className="mt-1 text-sm text-muted">
        {signup
          ? "You need an invite code to create an account."
          : "Sign in to see your watchlist and portfolio."}
      </p>

      <form onSubmit={submit} className="mt-5 space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-xs text-muted">Username</span>
          <input
            className={input}
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            minLength={3}
            maxLength={20}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          {signup && (
            <span className="mt-1 block text-xs text-faint">
              3–20 letters, numbers or underscores.
            </span>
          )}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs text-muted">Password</span>
          <input
            className={input}
            name="password"
            type="password"
            autoComplete={signup ? "new-password" : "current-password"}
            required
            minLength={signup ? 8 : 1}
            maxLength={200}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {signup && <span className="mt-1 block text-xs text-faint">At least 8 characters.</span>}
        </label>
        {signup && (
          <>
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted">Confirm password</span>
              <input
                className={input}
                name="confirm"
                type="password"
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted">Invite code</span>
              <input
                className={input}
                name="code"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
          </>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-down/12 px-3 py-2 text-sm text-down">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="h-10 w-full rounded-lg bg-accent text-sm font-semibold text-bg transition-opacity disabled:opacity-50"
        >
          {busy ? "Please wait…" : signup ? "Create account" : "Log in"}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-muted">
        {signup ? "Already have an account? " : "Don't have an account? "}
        <Link href={signup ? "/login" : "/signup"} className="font-medium text-accent hover:underline">
          {signup ? "Log in" : "Create one"}
        </Link>
      </p>
    </div>
  );
}
