"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useQuotes } from "@/lib/hooks";
import {
  fmtMoney,
  fmtNumber,
  fmtPct,
  fmtPrice,
  fmtSignedMoney,
  quoteHref,
  tone,
} from "@/lib/format";
import { addLot, removeSymbolLots, useLots, useUserLoaded } from "@/lib/store";
import { Help } from "./Help";
import { SymbolSearch } from "./SymbolSearch";
import { ErrorNote, Flash, Panel } from "./ui";

const COLORS = ["#5b9dff", "#1fc77e", "#f5b74f", "#c084fc", "#f2545b", "#2dd4bf", "#fb923c", "#94a3b8"];

interface Row {
  symbol: string;
  name: string;
  shares: number;
  cost: number;
  price: number | null;
  value: number | null;
  dayChange: number | null;
  dayPct: number | null;
  gain: number | null;
  gainPct: number | null;
}

function AddHolding({ initialSymbol }: { initialSymbol: string }) {
  const [symbol, setSymbol] = useState(initialSymbol);
  const [shares, setShares] = useState("");
  const [cost, setCost] = useState("");
  const [date, setDate] = useState("");
  const { quotes } = useQuotes(symbol ? [symbol] : [], 15_000);
  const price = symbol ? quotes[symbol]?.price : null;

  const nShares = Number(shares);
  const nCost = cost === "" ? (price ?? NaN) : Number(cost);
  const valid = !!symbol && nShares > 0 && Number.isFinite(nCost) && nCost >= 0;

  const input =
    "h-9 w-full rounded-lg border border-line bg-raised px-3 text-sm text-ink outline-none placeholder:text-faint focus:border-accent/70 focus:ring-2 focus:ring-accent/20";

  return (
    <form
      className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_1fr_1fr_1fr_auto] lg:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        addLot({ symbol, shares: nShares, cost: nCost, date: date || null });
        setSymbol("");
        setShares("");
        setCost("");
        setDate("");
      }}
    >
      <div>
        <span className="mb-1.5 block text-xs text-muted">Symbol</span>
        {symbol ? (
          <div className="flex h-9 items-center justify-between rounded-lg border border-line bg-raised pl-3 pr-1.5 text-sm">
            <span>
              <b className="font-semibold">{symbol}</b>
              {price != null && <span className="num ml-2 text-muted">{fmtPrice(price)}</span>}
            </span>
            <button
              type="button"
              onClick={() => setSymbol("")}
              className="rounded px-1.5 py-0.5 text-xs text-muted hover:bg-line hover:text-ink"
            >
              Change
            </button>
          </div>
        ) : (
          <SymbolSearch placeholder="Search symbol…" onSelect={(r) => setSymbol(r.symbol)} />
        )}
      </div>
      <label>
        <span className="mb-1.5 block text-xs text-muted">Shares</span>
        <input
          className={input}
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder="10"
          value={shares}
          onChange={(e) => setShares(e.target.value)}
        />
      </label>
      <label>
        <span className="mb-1.5 block text-xs text-muted">Cost per share</span>
        <input
          className={input}
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder={price != null ? `${price.toFixed(2)} (current)` : "0.00"}
          value={cost}
          onChange={(e) => setCost(e.target.value)}
        />
      </label>
      <label>
        <span className="mb-1.5 block text-xs text-muted">Purchase date (optional)</span>
        <input
          className={`${input} [color-scheme:dark]`}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <button
        type="submit"
        disabled={!valid}
        className="h-9 rounded-lg bg-accent px-4 text-sm font-semibold text-bg transition-opacity disabled:opacity-40"
      >
        Add holding
      </button>
    </form>
  );
}

function Donut({ rows, total }: { rows: Row[]; total: number }) {
  const r = 52;
  const circ = 2 * Math.PI * r;
  const slices = rows
    .filter((x) => (x.value ?? 0) > 0)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const top = slices.slice(0, COLORS.length - 1);
  const rest = slices.slice(COLORS.length - 1);
  const parts = top.map((x) => ({ label: x.symbol, value: x.value ?? 0 }));
  if (rest.length) parts.push({ label: "Other", value: rest.reduce((n, x) => n + (x.value ?? 0), 0) });

  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-6 p-4">
      <svg viewBox="0 0 128 128" className="size-36 shrink-0 -rotate-90" role="img" aria-label="Allocation by holding">
        <circle cx="64" cy="64" r={r} fill="none" stroke="var(--color-line)" strokeWidth="14" />
        {total > 0 &&
          parts.map((p, i) => {
            const len = (p.value / total) * circ;
            const el = (
              <circle
                key={p.label}
                cx="64"
                cy="64"
                r={r}
                fill="none"
                stroke={COLORS[i]}
                strokeWidth="14"
                strokeDasharray={`${Math.max(0, len - 1.5)} ${circ}`}
                strokeDashoffset={-offset}
              />
            );
            offset += len;
            return el;
          })}
      </svg>
      <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: COLORS[i] }} />
            <span className="font-medium">{p.label}</span>
            <span className="num ml-auto text-muted">
              {total > 0 ? ((p.value / total) * 100).toFixed(1) : "0.0"}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const CARD_HELP: Record<string, string> = {
  "Total value": "What all the holdings you've entered are worth at current prices.",
  "Day change": "How much your holdings have gained or lost today, in dollars and as a percentage.",
  "Total return": "Your overall gain or loss: current value minus what you paid.",
  "Cost basis": "The total you paid for your holdings: shares multiplied by the cost per share you entered.",
};

function Card({ label, children, sub }: { label: string; children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-panel px-4 py-3.5">
      <div className="text-xs text-muted">
        {label}
        {CARD_HELP[label] && <Help label={`About ${label}`}>{CARD_HELP[label]}</Help>}
      </div>
      <div className="num mt-1 text-xl font-semibold tracking-tight">{children}</div>
      {sub && <div className="num mt-0.5 text-xs">{sub}</div>}
    </div>
  );
}

export function PortfolioView() {
  const lots = useLots();
  const loaded = useUserLoaded();
  const addParam = (useSearchParams().get("add") ?? "").toUpperCase();
  const initialSymbol = /^[A-Z0-9.\-^=]{1,20}$/.test(addParam) ? addParam : "";
  const symbols = [...new Set(lots.map((l) => l.symbol))];
  const { quotes, error } = useQuotes(symbols);

  const rows: Row[] = symbols.map((symbol) => {
    const mine = lots.filter((l) => l.symbol === symbol);
    const shares = mine.reduce((n, l) => n + l.shares, 0);
    const cost = mine.reduce((n, l) => n + l.shares * l.cost, 0);
    const q = quotes[symbol];
    const price = q?.price ?? null;
    const value = price != null ? price * shares : null;
    const gain = value != null ? value - cost : null;
    return {
      symbol,
      name: q?.name ?? "",
      shares,
      cost,
      price,
      value,
      dayChange: q?.change != null ? q.change * shares : null,
      dayPct: q?.changePct ?? null,
      gain,
      gainPct: gain != null && cost > 0 ? (gain / cost) * 100 : null,
    };
  });

  const priced = rows.filter((r) => r.value != null);
  const ready = rows.length > 0 && priced.length === rows.length;
  const total = priced.reduce((n, r) => n + (r.value ?? 0), 0);
  const totalCost = priced.reduce((n, r) => n + r.cost, 0);
  const dayChange = priced.reduce((n, r) => n + (r.dayChange ?? 0), 0);
  const prevTotal = total - dayChange;
  const gain = total - totalCost;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Portfolio</h1>
        <p className="mt-1 text-sm text-muted">
          Holdings are saved to your account. Values update with live quotes.
        </p>
      </div>

      <div data-tour="summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card label="Total value">
          {ready ? <Flash value={total}>{fmtMoney(total)}</Flash> : rows.length ? "…" : fmtMoney(0)}
        </Card>
        <Card
          label="Day change"
          sub={ready && <span className={tone(dayChange)}>{fmtPct(prevTotal ? (dayChange / prevTotal) * 100 : 0)}</span>}
        >
          <span className={ready ? tone(dayChange) : ""}>{ready ? fmtSignedMoney(dayChange) : "—"}</span>
        </Card>
        <Card
          label="Total return"
          sub={ready && <span className={tone(gain)}>{fmtPct(totalCost ? (gain / totalCost) * 100 : 0)}</span>}
        >
          <span className={ready ? tone(gain) : ""}>{ready ? fmtSignedMoney(gain) : "—"}</span>
        </Card>
        <Card label="Cost basis">{ready ? fmtMoney(totalCost) : "—"}</Card>
      </div>

      <Panel title="Add a holding" tour="add-holding">
        <AddHolding key={initialSymbol} initialSymbol={initialSymbol} />
      </Panel>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel
          title={
            <>
              Holdings <span className="ml-1 font-normal text-faint">{rows.length}</span>
            </>
          }
          className="min-w-0"
        >
          {!loaded ? (
            <ErrorNote>Loading your holdings…</ErrorNote>
          ) : rows.length === 0 ? (
            <ErrorNote>
              No holdings yet. Add the shares you own above to see their value, day change and total
              return.
            </ErrorNote>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="whitespace-nowrap text-right text-xs text-faint">
                    <th className="px-4 py-2.5 text-left font-medium">Symbol</th>
                    <th className="px-2 py-2.5 font-medium">Shares</th>
                    <th className="hidden px-2 py-2.5 font-medium md:table-cell">Avg cost</th>
                    <th className="px-2 py-2.5 font-medium">Price</th>
                    <th className="hidden px-2 py-2.5 font-medium sm:table-cell">Day change</th>
                    <th className="px-2 py-2.5 font-medium">Value</th>
                    <th className="px-2 py-2.5 font-medium">Total return</th>
                    <th className="w-10 px-2 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.symbol} className="group border-t border-line/70 text-right hover:bg-raised/50">
                      <td className="max-w-[10rem] px-4 py-2.5 text-left">
                        <Link href={quoteHref(r.symbol)} className="block">
                          <div className="font-semibold">{r.symbol}</div>
                          <div className="truncate text-xs text-muted">{r.name || " "}</div>
                        </Link>
                      </td>
                      <td className="num px-2 py-2.5">{fmtNumber(r.shares, r.shares % 1 ? 4 : 0)}</td>
                      <td className="num hidden px-2 py-2.5 text-muted md:table-cell">
                        {fmtPrice(r.shares ? r.cost / r.shares : null)}
                      </td>
                      <td className="px-2 py-2.5 font-medium">
                        <Flash value={r.price}>{fmtPrice(r.price)}</Flash>
                      </td>
                      <td className={`num hidden px-2 py-2.5 sm:table-cell ${tone(r.dayChange)}`}>
                        <div>{fmtSignedMoney(r.dayChange)}</div>
                        <div className="text-xs">{fmtPct(r.dayPct)}</div>
                      </td>
                      <td className="num px-2 py-2.5 font-medium">{fmtMoney(r.value)}</td>
                      <td className={`num px-2 py-2.5 ${tone(r.gain)}`}>
                        <div>{fmtSignedMoney(r.gain)}</div>
                        <div className="text-xs">{fmtPct(r.gainPct)}</div>
                      </td>
                      <td className="px-2 py-2.5">
                        <button
                          type="button"
                          onClick={() => removeSymbolLots(r.symbol)}
                          aria-label={`Remove ${r.symbol} from portfolio`}
                          title="Remove"
                          className="rounded p-1 text-faint opacity-0 transition hover:bg-line hover:text-ink focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                        >
                          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                            <path d="m4 4 8 8M12 4l-8 8" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {error && <ErrorNote>Live quotes are temporarily unavailable. Retrying…</ErrorNote>}
        </Panel>

        <Panel title="Allocation">
          {rows.length === 0 ? <ErrorNote>Add holdings to see your allocation.</ErrorNote> : <Donut rows={rows} total={total} />}
        </Panel>
      </div>
    </div>
  );
}
