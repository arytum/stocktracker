"use client";

import { useState } from "react";
import { useOptionChain } from "@/lib/hooks";
import { fmtCompact, fmtPct, fmtPrice, tone } from "@/lib/format";
import { useNow } from "@/lib/now";
import { fmtExpiry } from "@/lib/paper-shared";
import type { OptionContract } from "@/lib/types";
import { Help } from "../Help";
import { ErrorNote, Skeleton } from "../ui";
import { Seg } from "./ui";

/** Option prices are quoted in cents, even below $1. */
const px = (v: number | null) => (v == null ? "—" : v.toFixed(2));

const NEAR = 8; // strikes shown each side of the stock price by default

function daysLeft(expiry: number, now: number): string {
  if (!now) return "";
  const d = Math.ceil((expiry * 1000 + 21 * 3600_000 - now) / 86400_000);
  return d <= 0 ? "today" : d === 1 ? "1 day" : `${d} days`;
}

const COLS: [string, string][] = [
  ["Strike", "The price at which the contract lets you buy (call) or sell (put) the stock."],
  ["Bid", "The most a buyer will currently pay for the contract, per share. You sell at the bid."],
  ["Ask", "The least a seller will currently accept, per share. You buy at the ask. One contract covers 100 shares, so multiply by 100 for the cost."],
  ["Last", "The price of the most recent trade in this contract. It can be hours old for quiet contracts."],
  ["Change", "How much the contract's price has moved today."],
  ["Volume", "How many contracts have traded today."],
  ["Open int.", "Open interest: how many contracts currently exist and haven't been closed. Higher usually means easier trading and tighter prices."],
  ["IV", "Implied volatility: how much movement the market is pricing in, as a yearly percentage. Higher IV makes options more expensive."],
];

export function OptionChain({
  symbol,
  expiry,
  onExpiry,
  selected,
  onPick,
}: {
  symbol: string;
  expiry: number | null;
  onExpiry: (e: number) => void;
  selected: string | null;
  onPick: (c: OptionContract) => void;
}) {
  const [side, setSide] = useState<"call" | "put">("call");
  const [all, setAll] = useState(false);
  const { data, error, isLoading } = useOptionChain(symbol, expiry);
  const now = useNow();
  const chain = data?.underlying === symbol ? data : null;

  if (!chain) {
    return error && !isLoading ? (
      <ErrorNote>
        No options are listed for {symbol}. Options exist for most US stocks and ETFs, but not for
        crypto or indices here.
      </ErrorNote>
    ) : (
      <div className="space-y-2 p-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    );
  }
  if (chain.expirations.length === 0) {
    return <ErrorNote>No options are listed for {symbol}.</ErrorNote>;
  }

  const rows = side === "call" ? chain.calls : chain.puts;
  const price = chain.price;
  // Keep to strikes around the stock price unless asked for everything.
  let shown = rows;
  if (!all && price != null && rows.length > NEAR * 2 + 1) {
    let at = rows.findIndex((r) => r.strike >= price);
    if (at < 0) at = rows.length;
    shown = rows.slice(Math.max(0, at - NEAR), at + NEAR);
  }
  const active = chain.expiry ?? expiry;

  return (
    <div data-tour="option-chain">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3">
        <div className="flex items-center gap-2">
          <Seg
            size="sm"
            value={side}
            onChange={setSide}
            options={[
              { value: "call", label: "Calls" },
              { value: "put", label: "Puts" },
            ]}
          />
          <Help label="About calls and puts">
            A <b>call</b> gains value when the stock rises: it is the right to buy 100 shares at the
            strike price. A <b>put</b> gains value when the stock falls: it is the right to sell 100
            shares at the strike. Either way, the most you can lose when buying one is what you paid.
          </Help>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            className="size-3.5 accent-[var(--color-accent)]"
            checked={all}
            onChange={(e) => setAll(e.target.checked)}
          />
          Show all strikes
        </label>
      </div>

      <div className="mt-3 px-4">
        <div className="mb-1.5 text-xs text-muted">
          Expiry
          <Help label="About expiry">
            The last day the contract can be traded. After it, the contract is settled: it pays out
            whatever it is worth at the stock&apos;s closing price, or nothing. Contracts with more time
            left cost more.
          </Help>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
          {chain.expirations.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => onExpiry(e)}
              className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                e === active ? "border-accent bg-accent/12 text-accent" : "border-line text-muted hover:text-ink"
              }`}
            >
              <span className="block font-semibold">{fmtExpiry(e)}</span>
              <span className="block text-[10px] opacity-80">{daysLeft(e, now)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 overflow-x-auto">
        <table className="w-full whitespace-nowrap text-sm">
          <thead>
            <tr className="text-right text-xs text-faint">
              {COLS.map(([name, help], i) => (
                <th key={name} className={`px-2 py-2 font-medium first:pl-4 last:pr-4 ${i === 0 ? "text-left" : ""}`}>
                  {name}
                  <Help label={`About ${name}`}>{help}</Help>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={COLS.length}>
                  <ErrorNote>No {side}s listed for this expiry.</ErrorNote>
                </td>
              </tr>
            )}
            {shown.map((c, i) => {
              const prev = shown[i - 1];
              const crossing = price != null && prev && prev.strike < price && c.strike >= price;
              return [
                crossing && (
                  <tr key={`px-${c.symbol}`} aria-hidden>
                    <td colSpan={COLS.length} className="px-4 py-0">
                      <div className="num flex items-center gap-2 text-[11px] font-medium text-accent">
                        <span className="h-px flex-1 bg-accent/40" />
                        {symbol} {fmtPrice(price, "USD")}
                        <span className="h-px flex-1 bg-accent/40" />
                      </div>
                    </td>
                  </tr>
                ),
                <tr
                  key={c.symbol}
                  onClick={() => onPick(c)}
                  className={`num cursor-pointer border-t border-line/70 text-right ${
                    c.symbol === selected
                      ? "bg-accent/15"
                      : c.itm
                        ? "bg-raised/60 hover:bg-raised"
                        : "hover:bg-raised/50"
                  }`}
                >
                  <td className="px-2 py-2 pl-4 text-left font-semibold">
                    <button type="button" className="hover:text-accent" aria-label={`${fmtPrice(c.strike)} ${side}`}>
                      {fmtPrice(c.strike)}
                    </button>
                    {c.itm && (
                      <span className="ml-2 rounded bg-line px-1 py-0.5 text-[10px] font-medium text-muted">ITM</span>
                    )}
                  </td>
                  <td className="px-2 py-2">{px(c.bid)}</td>
                  <td className="px-2 py-2 font-medium">{px(c.ask)}</td>
                  <td className="px-2 py-2 text-muted">{px(c.last)}</td>
                  <td className={`px-2 py-2 ${tone(c.changePct)}`}>{fmtPct(c.changePct)}</td>
                  <td className="px-2 py-2 text-muted">{fmtCompact(c.volume)}</td>
                  <td className="px-2 py-2 text-muted">{fmtCompact(c.openInterest)}</td>
                  <td className="px-2 py-2 pr-4 text-muted">{c.iv != null ? `${(c.iv * 100).toFixed(1)}%` : "—"}</td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
      <p className="px-4 py-3 text-xs leading-relaxed text-faint">
        Click a row to trade that contract. <b className="font-medium text-muted">ITM</b> (in the
        money) marks contracts that would already be worth something if they expired now. Prices are
        per share; one contract covers 100 shares.
      </p>
    </div>
  );
}
