"use client";

import Link from "next/link";
import { use, useState } from "react";
import { useProfile, useQuotes } from "@/lib/hooks";
import {
  fmtCompact,
  fmtDate,
  fmtMoney,
  fmtNumber,
  fmtPct,
  fmtPrice,
  fmtSigned,
  fmtSignedMoney,
  tone,
} from "@/lib/format";
import { toggleWatch, useLots, useWatchlist } from "@/lib/store";
import type { Quote } from "@/lib/types";
import { Help } from "./Help";
import { News } from "./News";
import { PriceChart } from "./PriceChart";
import { ErrorNote, Flash, Panel, Skeleton } from "./ui";

function RangeBar({ low, high, value }: { low: number | null; high: number | null; value: number | null }) {
  if (low == null || high == null || value == null || high <= low) return null;
  const pct = Math.min(100, Math.max(0, ((value - low) / (high - low)) * 100));
  return (
    <div className="relative mt-1.5 h-1 rounded-full bg-line">
      <div
        className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink"
        style={{ left: `${pct}%` }}
      />
    </div>
  );
}

const STAT_HELP: Record<string, string> = {
  "Previous close": "The price at the end of the last regular trading session. Today's change is measured from here.",
  Open: "The first price traded when today's regular session began.",
  "Day range": "The lowest and highest prices traded today. The dot shows where the current price sits between them.",
  "52-week range": "The lowest and highest prices of the past year. The dot shows where today's price sits in that range.",
  Volume: "How many shares have changed hands today.",
  "Avg volume (3M)": "The average number of shares traded per day over the last three months. Compare with today's volume to see if trading is unusually busy.",
  "Market cap": "What the whole company is worth at today's share price: price multiplied by the number of shares.",
  Beta: "How much the stock tends to move compared with the overall market. 1 moves with the market, above 1 swings more, below 1 swings less.",
  "P/E (TTM)": "Price-to-earnings: the share price divided by the last 12 months of profit per share. A rough gauge of how expensive the stock is relative to what it earns.",
  "Forward P/E": "The share price divided by analysts' forecast profit per share for the coming year, rather than the past year.",
  "EPS (TTM)": "Earnings per share: the company's profit over the last 12 months divided by its number of shares.",
  "Dividend yield": "The yearly dividend as a percentage of the share price: the cash return you'd receive just for holding it.",
  Bid: "The highest price a buyer is currently offering.",
  Ask: "The lowest price a seller is currently accepting. The gap between bid and ask is the spread.",
  "Profit margin": "How much of each dollar of sales the company keeps as profit.",
  "Next earnings": "When the company is next expected to report its results. Prices often move sharply around this date.",
  Shares: "How many shares you hold in this stock across all the lots in your portfolio.",
  "Market value": "What your shares are worth at the current price.",
  "Avg cost": "The average price you paid per share.",
  "Total return": "Your gain or loss on this holding since you bought it.",
};

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-line/70 py-2.5">
      <dt className="text-xs text-muted">
        {label}
        {STAT_HELP[label] && <Help label={`About ${label}`}>{STAT_HELP[label]}</Help>}
      </dt>
      <dd className="num mt-0.5 text-sm font-medium">{children}</dd>
    </div>
  );
}

function marketLine(q: Quote): string {
  const t = q.time
    ? new Date(q.time * 1000).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      })
    : "";
  const delay = q.delayMinutes ? ` · Delayed ${q.delayMinutes} min` : "";
  if (q.marketState === "REGULAR") return `Market open · As of ${t}${delay}`;
  return `At close · ${t}`;
}

function Position({ q }: { q: Quote }) {
  const lots = useLots().filter((l) => l.symbol === q.symbol);
  if (lots.length === 0 || q.price == null) return null;
  const shares = lots.reduce((n, l) => n + l.shares, 0);
  const cost = lots.reduce((n, l) => n + l.shares * l.cost, 0);
  const value = shares * q.price;
  const gain = value - cost;
  return (
    <Panel
      title="Your position"
      action={
        <Link href="/portfolio" className="text-xs font-medium text-accent hover:underline">
          Portfolio →
        </Link>
      }
    >
      <dl className="grid grid-cols-2 gap-x-6 px-4 pb-1">
        <Stat label="Shares">{fmtNumber(shares, shares % 1 ? 4 : 0)}</Stat>
        <Stat label="Market value">{fmtMoney(value, q.currency)}</Stat>
        <Stat label="Avg cost">{fmtMoney(cost / shares, q.currency)}</Stat>
        <Stat label="Total return">
          <span className={tone(gain)}>
            {fmtSignedMoney(gain, q.currency)} ({fmtPct(cost ? (gain / cost) * 100 : null)})
          </span>
        </Stat>
      </dl>
    </Panel>
  );
}

function About({ symbol }: { symbol: string }) {
  const { data } = useProfile(symbol);
  const [open, setOpen] = useState(false);
  if (!data?.description) return null;
  const facts = [
    ["Sector", data.sector],
    ["Industry", data.industry],
    ["Employees", data.employees != null ? data.employees.toLocaleString("en-US") : null],
    ["Headquarters", [data.city, data.country].filter(Boolean).join(", ") || null],
  ].filter((f): f is [string, string] => !!f[1]);
  return (
    <Panel title="About">
      <div className="px-4 py-3">
        <p className={`text-sm leading-relaxed text-muted ${open ? "" : "line-clamp-4"}`}>
          {data.description}
        </p>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="mt-1.5 text-xs font-medium text-accent hover:underline"
        >
          {open ? "Show less" : "Read more"}
        </button>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 sm:grid-cols-4">
          {facts.map(([k, v]) => (
            <div key={k} className="py-1.5">
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="mt-0.5 text-sm">{v}</dd>
            </div>
          ))}
        </dl>
        {data.website && (
          <a
            href={data.website}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-block text-sm text-accent hover:underline"
          >
            {data.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")} ↗
          </a>
        )}
      </div>
    </Panel>
  );
}

export function QuoteView({ params }: { params: Promise<{ symbol: string }> }) {
  const symbol = decodeURIComponent(use(params).symbol).toUpperCase();
  const { quotes, error, isLoading } = useQuotes([symbol]);
  const { data: profile } = useProfile(symbol);
  const watchlist = useWatchlist();
  const q = quotes[symbol];
  const watched = watchlist.includes(symbol);

  if (!q && !isLoading) {
    return (
      <Panel>
        <ErrorNote>
          {error
            ? "Market data is temporarily unavailable. Retrying…"
            : `We couldn't find a quote for “${symbol}”. Try searching for the company name.`}
        </ErrorNote>
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          {q ? (
            <>
              <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">{q.name}</h1>
              <p className="mt-1 text-sm text-muted">
                <span className="font-medium text-ink">{q.symbol}</span> · {q.exchange} · {q.currency}
              </p>
            </>
          ) : (
            <>
              <Skeleton className="h-7 w-64" />
              <Skeleton className="mt-2 h-4 w-40" />
            </>
          )}
        </div>
        <div data-tour="watch-actions" className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => toggleWatch(symbol)}
            aria-pressed={watched}
            className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors ${
              watched
                ? "border-accent/50 bg-accent/12 text-accent"
                : "border-line bg-raised text-ink hover:border-faint"
            }`}
          >
            <svg viewBox="0 0 20 20" className="size-4" fill={watched ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
              <path d="m10 2.5 2.3 4.9 5.2.7-3.8 3.7.9 5.3L10 14.6l-4.6 2.5.9-5.3L2.5 8.1l5.2-.7L10 2.5Z" />
            </svg>
            {watched ? "Watching" : "Watch"}
          </button>
          <Link
            href={`/paper?symbol=${encodeURIComponent(symbol)}`}
            className="flex h-9 items-center rounded-lg border border-line bg-raised px-3 text-sm font-medium hover:border-faint"
          >
            Paper trade
          </Link>
          <Link
            href={`/portfolio?add=${encodeURIComponent(symbol)}`}
            className="flex h-9 items-center rounded-lg border border-line bg-raised px-3 text-sm font-medium hover:border-faint"
          >
            Add holding
          </Link>
        </div>
      </div>

      <div data-tour="price" className="w-fit">
        {q ? (
          <>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <Flash value={q.price} className="text-4xl font-semibold tracking-tight">
                {fmtPrice(q.price)}
              </Flash>
              <span className={`num text-lg font-medium ${tone(q.change)}`}>
                {fmtSigned(q.change)} ({fmtPct(q.changePct)})
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted">{marketLine(q)}</p>
            {q.extLabel && q.extPrice != null && (
              <p className="num mt-1 text-sm">
                <span className="text-muted">{q.extLabel}:</span>{" "}
                <span className="font-medium">{fmtPrice(q.extPrice)}</span>{" "}
                <span className={tone(q.extChange)}>
                  {fmtSigned(q.extChange)} ({fmtPct(q.extChangePct)})
                </span>
              </p>
            )}
          </>
        ) : (
          <Skeleton className="h-10 w-56" />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <Panel tour="chart">
            <PriceChart
              symbol={symbol}
              livePrice={q?.price ?? null}
              live={q?.marketState === "REGULAR"}
            />
          </Panel>

          <Panel title="Key statistics" tour="stats">
            {q ? (
              <dl className="grid grid-cols-2 gap-x-8 px-4 pb-2 sm:grid-cols-3 lg:grid-cols-4">
                <Stat label="Previous close">{fmtPrice(q.prevClose)}</Stat>
                <Stat label="Open">{fmtPrice(q.open)}</Stat>
                <Stat label="Day range">
                  {fmtPrice(q.dayLow)} – {fmtPrice(q.dayHigh)}
                  <RangeBar low={q.dayLow} high={q.dayHigh} value={q.price} />
                </Stat>
                <Stat label="52-week range">
                  {fmtPrice(q.fiftyTwoWeekLow)} – {fmtPrice(q.fiftyTwoWeekHigh)}
                  <RangeBar low={q.fiftyTwoWeekLow} high={q.fiftyTwoWeekHigh} value={q.price} />
                </Stat>
                <Stat label="Volume">{fmtCompact(q.volume)}</Stat>
                <Stat label="Avg volume (3M)">{fmtCompact(q.avgVolume)}</Stat>
                <Stat label="Market cap">{fmtCompact(q.marketCap)}</Stat>
                <Stat label="Beta">{profile?.beta != null ? fmtNumber(profile.beta) : "—"}</Stat>
                <Stat label="P/E (TTM)">{q.pe != null ? fmtNumber(q.pe) : "—"}</Stat>
                <Stat label="Forward P/E">{q.forwardPE != null ? fmtNumber(q.forwardPE) : "—"}</Stat>
                <Stat label="EPS (TTM)">{q.eps != null ? fmtNumber(q.eps) : "—"}</Stat>
                <Stat label="Dividend yield">
                  {q.dividendYield != null ? `${fmtNumber(q.dividendYield)}%` : "—"}
                </Stat>
                <Stat label="Bid">{fmtPrice(q.bid)}</Stat>
                <Stat label="Ask">{fmtPrice(q.ask)}</Stat>
                <Stat label="Profit margin">
                  {profile?.profitMargin != null ? `${fmtNumber(profile.profitMargin * 100)}%` : "—"}
                </Stat>
                <Stat label="Next earnings">{fmtDate(q.earningsDate)}</Stat>
              </dl>
            ) : (
              <div className="p-4">
                <Skeleton className="h-40 w-full" />
              </div>
            )}
          </Panel>

          <About symbol={symbol} />
        </div>

        <div className="min-w-0 space-y-6">
          {q && <Position q={q} />}
          <News query={symbol} title={`${symbol} news`} />
        </div>
      </div>
    </div>
  );
}
