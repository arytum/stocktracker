"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useChart } from "@/lib/hooks";
import { fmtCompact, fmtPct, fmtPrice, fmtSigned, tone } from "@/lib/format";
import { setPref, usePrefs, type Prefs } from "@/lib/prefs";
import { RANGES, type Candle, type RangeKey } from "@/lib/types";
import { ChartCanvas, INDICATOR_COLORS, type ChartLine } from "./ChartCanvas";
import { Help } from "./Help";

export type { ChartLine };

const RANGE_LABEL: Record<RangeKey, string> = {
  "1D": "today",
  "5D": "past 5 days",
  "1M": "past month",
  "6M": "past 6 months",
  YTD: "year to date",
  "1Y": "past year",
  "5Y": "past 5 years",
  MAX: "all time",
};

type ChartType = "area" | "candles";

const INDICATORS: { key: keyof Prefs; name: string; color?: string; help: string }[] = [
  {
    key: "volume",
    name: "Volume",
    help: "Bars along the bottom showing how many shares traded in each period. Big moves on high volume are usually taken more seriously than moves on thin trading.",
  },
  {
    key: "sma20",
    name: "SMA 20",
    color: INDICATOR_COLORS.sma20,
    help: "Simple moving average: the average closing price of the last 20 bars. It smooths out noise so the short-term trend is easier to see.",
  },
  {
    key: "sma50",
    name: "SMA 50",
    color: INDICATOR_COLORS.sma50,
    help: "The average close of the last 50 bars. A widely watched medium-term trend line; price above it is often read as an uptrend.",
  },
  {
    key: "sma200",
    name: "SMA 200",
    color: INDICATOR_COLORS.sma200,
    help: "The average close of the last 200 bars. On a daily chart this is the classic long-term trend line. It needs at least 200 bars, so it only appears on longer ranges.",
  },
  {
    key: "ema20",
    name: "EMA 20",
    color: INDICATOR_COLORS.ema20,
    help: "Exponential moving average over 20 bars. Like the SMA, but recent prices count for more, so it reacts faster to new moves.",
  },
  {
    key: "bollinger",
    name: "Bollinger Bands",
    color: INDICATOR_COLORS.bollinger,
    help: "A 20-bar average with a band two standard deviations above and below. The bands widen when price is volatile and narrow when it is calm; price near the outer band is stretched relative to its recent range.",
  },
  {
    key: "vwap",
    name: "VWAP",
    color: INDICATOR_COLORS.vwap,
    help: "Volume-weighted average price: the average price paid today, weighted by how much traded at each price. Day traders use it as a fair-value line. Shown on the 1D and 5D charts only.",
  },
  {
    key: "rsi",
    name: "RSI",
    color: INDICATOR_COLORS.rsi,
    help: "Relative Strength Index, from 0 to 100, measuring how strong recent gains are against recent losses over 14 bars. Above 70 is commonly called overbought, below 30 oversold. Opens in its own panel.",
  },
  {
    key: "macd",
    name: "MACD",
    color: INDICATOR_COLORS.macd,
    help: "Moving Average Convergence Divergence: the gap between a 12-bar and a 26-bar average, with a 9-bar signal line. The line crossing above its signal suggests momentum turning up; below, turning down. Opens in its own panel.",
  },
];

function Switch({ on }: { on: boolean }) {
  return (
    <span className={`relative h-4 w-7 shrink-0 rounded-full transition-colors ${on ? "bg-accent" : "bg-line"}`}>
      <span className={`absolute left-0.5 top-0.5 size-3 rounded-full bg-ink transition-transform ${on ? "translate-x-3" : ""}`} />
    </span>
  );
}

function IndicatorMenu({ prefs }: { prefs: Prefs }) {
  const [open, setOpen] = useState(false);
  // Open towards whichever side has room, since the toolbar can wrap.
  const [alignLeft, setAlignLeft] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const active = INDICATORS.filter((i) => i.key !== "volume" && prefs[i.key]).length;
  return (
    <div ref={ref} className="relative" data-tour="indicators">
      <button
        type="button"
        onClick={() => {
          const r = ref.current?.getBoundingClientRect();
          if (r) setAlignLeft(r.right < 256);
          setOpen(!open);
        }}
        aria-expanded={open}
        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
          open || active ? "bg-accent/12 text-accent" : "bg-raised text-muted hover:text-ink"
        }`}
      >
        <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M1.5 11.5 5 7l3 2.5 3-5 3.5 3" />
          <path d="M1.5 14.5h13" />
        </svg>
        Indicators
        {active > 0 && <span className="num rounded bg-accent/20 px-1">{active}</span>}
      </button>
      {open && (
        <div className={`absolute top-full z-30 mt-1.5 w-60 rounded-lg ${alignLeft ? "left-0" : "right-0"}`} data-menu="indicators"><div className="rounded-lg border border-line bg-raised p-1.5 shadow-2xl shadow-black/50">
          {INDICATORS.map((i) => (
            <div key={i.key} className="flex items-center rounded-md hover:bg-line/60">
              <button
                type="button"
                role="switch"
                aria-checked={prefs[i.key]}
                onClick={() => setPref(i.key, !prefs[i.key])}
                className="flex flex-1 items-center gap-2.5 px-2 py-1.5 text-left text-sm"
              >
                <Switch on={prefs[i.key]} />
                {i.color && <span className="size-2 rounded-full" style={{ background: i.color }} />}
                {i.name}
              </button>
              <span className="pr-2">
                <Help label={`About ${i.name}`}>{i.help}</Help>
              </span>
            </div>
          ))}
        </div></div>
      )}
    </div>
  );
}

export function PriceChart({
  symbol,
  livePrice,
  live,
  lines,
}: {
  symbol: string;
  /** Latest quote price; used to keep the last bar of the 1D chart ticking. */
  livePrice: number | null;
  live: boolean;
  /** Extra horizontal price markers, e.g. a position's cost or waiting orders. */
  lines?: ChartLine[];
}) {
  const [range, setRange] = useState<RangeKey>("1D");
  const [type, setType] = useState<ChartType>("area");
  const [hover, setHover] = useState<Candle | null>(null);
  const prefs = usePrefs();
  const { data, error, isLoading } = useChart(symbol, range);
  const ready = data && data.symbol === symbol && data.range === range ? data : null;

  // Keep the final bar of the intraday chart in step with the live quote.
  const candles = useMemo(() => {
    const list = ready?.candles ?? [];
    if (!live || range !== "1D" || livePrice == null || list.length === 0) return list;
    const last = list[list.length - 1];
    return [
      ...list.slice(0, -1),
      { ...last, c: livePrice, h: Math.max(last.h, livePrice), l: Math.min(last.l, livePrice) },
    ];
  }, [ready, live, range, livePrice]);

  const intraday = ready ? !["1d", "1wk", "1mo"].includes(ready.interval) : true;
  // On the intraday view prefer the official quote so the header and chart agree.
  const lastClose = candles.length
    ? range === "1D" && livePrice != null
      ? livePrice
      : candles[candles.length - 1].c
    : null;
  const base = candles.length ? (range === "1D" ? (ready?.prevClose ?? candles[0].c) : candles[0].c) : null;
  const periodChange = lastClose != null && base != null ? lastClose - base : null;
  const periodPct = periodChange != null && base ? (periodChange / base) * 100 : null;

  const hoverLabel = hover
    ? new Date((hover.t + (ready?.gmtoffset ?? 0)) * 1000).toLocaleString("en-US", {
        timeZone: "UTC",
        month: "short",
        day: "numeric",
        ...(["1D", "5D", "1M"].includes(range)
          ? { hour: "numeric", minute: "2-digit" }
          : { year: "numeric" }),
      })
    : null;

  const tab = (on: boolean) =>
    `rounded-md px-2.5 py-1 text-xs font-medium ${on ? "bg-line text-ink" : "text-muted hover:text-ink"}`;
  const subPanes = Number(prefs.rsi) + Number(prefs.macd);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
        <div className="flex gap-0.5 rounded-lg bg-raised p-0.5">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRange(r);
                setHover(null);
              }}
              className={tab(range === r)}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <IndicatorMenu prefs={prefs} />
          <div className="flex gap-0.5 rounded-lg bg-raised p-0.5">
            {(["area", "candles"] as const).map((t) => (
              <button key={t} type="button" onClick={() => setType(t)} className={tab(type === t)}>
                {t === "area" ? "Line" : "Candles"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="num flex h-7 items-center gap-x-4 overflow-hidden whitespace-nowrap px-4 text-xs">
        {hover ? (
          <>
            <span className="text-ink">{hoverLabel}</span>
            {type === "candles" ? (
              <>
                <span className="text-muted">O <b className="font-medium text-ink">{fmtPrice(hover.o)}</b></span>
                <span className="text-muted">H <b className="font-medium text-ink">{fmtPrice(hover.h)}</b></span>
                <span className="text-muted">L <b className="font-medium text-ink">{fmtPrice(hover.l)}</b></span>
                <span className="text-muted">C <b className="font-medium text-ink">{fmtPrice(hover.c)}</b></span>
              </>
            ) : (
              <span className="text-muted">Price <b className="font-medium text-ink">{fmtPrice(hover.c)}</b></span>
            )}
            {hover.v > 0 && (
              <span className="text-muted">Vol <b className="font-medium text-ink">{fmtCompact(hover.v)}</b></span>
            )}
          </>
        ) : periodChange != null ? (
          <span className={tone(periodChange)}>
            {fmtSigned(periodChange)} ({fmtPct(periodPct)}){" "}
            <span className="text-muted">{RANGE_LABEL[range]}</span>
          </span>
        ) : null}
      </div>

      <div className="relative px-1 pb-2" style={{ minHeight: 380 + subPanes * 104 }}>
        {candles.length > 0 && ready && (
          <ChartCanvas
            key={`${symbol}|${range}`}
            candles={candles}
            gmtoffset={ready.gmtoffset}
            intraday={intraday}
            type={type}
            up={(periodChange ?? 0) >= 0}
            prevClose={range === "1D" ? ready.prevClose : null}
            lines={lines}
            prefs={prefs}
            onHover={setHover}
          />
        )}
        {candles.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-muted">
            {error
              ? "Chart data is unavailable for this range."
              : isLoading || !ready
                ? "Loading chart…"
                : "No trades in this range yet."}
          </div>
        )}
      </div>
    </div>
  );
}
