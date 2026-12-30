"use client";

import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import { useChart } from "@/lib/hooks";
import { fmtCompact, fmtPct, fmtPrice, fmtSigned, tone } from "@/lib/format";
import { RANGES, type Candle, type RangeKey } from "@/lib/types";

const UP = "#1fc77e";
const DOWN = "#f2545b";
const GRID = "rgba(34, 41, 56, 0.6)";
const TEXT = "#8a93a6";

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

export interface ChartLine {
  price: number;
  color: string;
  title: string;
}

export function PriceChart({
  symbol,
  livePrice,
  live,
  lines,
}: {
  symbol: string;
  /** Extra horizontal price markers, e.g. a position's cost or waiting orders. Memoise it. */
  lines?: ChartLine[];
  /** Latest quote price; used to keep the last bar of the 1D chart ticking. */
  livePrice: number | null;
  live: boolean;
}) {
  const [range, setRange] = useState<RangeKey>("1D");
  const [type, setType] = useState<ChartType>("area");
  const [hover, setHover] = useState<Candle | null>(null);
  const { data, error, isLoading } = useChart(symbol, range);

  const elRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainRef = useRef<ISeriesApi<"Area"> | ISeriesApi<"Candlestick"> | null>(null);
  const volRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const byTimeRef = useRef(new Map<number, Candle>());
  const lastRef = useRef<{ time: UTCTimestamp; candle: Candle } | null>(null);
  const fitKeyRef = useRef("");

  // Create the chart once.
  useEffect(() => {
    if (!elRef.current) return;
    const chart = createChart(elRef.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: TEXT,
        fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: { vertLines: { visible: false }, horzLines: { color: GRID } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.08, bottom: 0.24 } },
      timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: { color: "#5b6476", labelBackgroundColor: "#222938", style: LineStyle.Dashed },
        horzLine: { color: "#5b6476", labelBackgroundColor: "#222938", style: LineStyle.Dashed },
      },
      // Leave the mouse wheel to the page so scrolling past the chart works.
      handleScroll: { mouseWheel: false, pressedMouseMove: true },
      handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: false },
    });
    chart.subscribeCrosshairMove((p) => {
      const c = p.time != null ? byTimeRef.current.get(p.time as number) : undefined;
      setHover(c ?? null);
    });
    chartRef.current = chart;
    return () => {
      chart.remove();
      chartRef.current = null;
      mainRef.current = null;
      volRef.current = null;
    };
  }, []);

  // (Re)build the series whenever the data or chart type changes.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !data) return;
    if (mainRef.current) chart.removeSeries(mainRef.current);
    if (volRef.current) chart.removeSeries(volRef.current);
    mainRef.current = null;
    volRef.current = null;
    byTimeRef.current = new Map();
    lastRef.current = null;

    const intraday = !["1d", "1wk", "1mo"].includes(data.interval);
    // Shift into the exchange's local time: the chart renders timestamps as UTC.
    const rows: { time: UTCTimestamp; c: Candle }[] = [];
    let prevT = -Infinity;
    for (const c of data.candles) {
      const time = (c.t + data.gmtoffset) as UTCTimestamp;
      if (time <= prevT) continue;
      prevT = time;
      rows.push({ time, c });
      byTimeRef.current.set(time, c);
    }
    if (rows.length === 0) return;

    const first = data.prevClose ?? rows[0].c.c;
    const last = rows[rows.length - 1];
    const up = last.c.c >= (range === "1D" ? first : rows[0].c.c);
    const color = up ? UP : DOWN;
    const precision = last.c.c >= 1 ? 2 : 4;
    const priceFormat = { type: "price" as const, precision, minMove: 1 / 10 ** precision };

    if (type === "area") {
      const s = chart.addSeries(AreaSeries, {
        lineColor: color,
        lineWidth: 2,
        topColor: up ? "rgba(31,199,126,0.28)" : "rgba(242,84,91,0.28)",
        bottomColor: up ? "rgba(31,199,126,0)" : "rgba(242,84,91,0)",
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerRadius: 4,
        priceFormat,
      });
      s.setData(rows.map((r) => ({ time: r.time, value: r.c.c })));
      mainRef.current = s;
    } else {
      const s = chart.addSeries(CandlestickSeries, {
        upColor: UP,
        downColor: DOWN,
        borderUpColor: UP,
        borderDownColor: DOWN,
        wickUpColor: UP,
        wickDownColor: DOWN,
        priceLineVisible: false,
        priceFormat,
      });
      s.setData(
        rows.map((r) => ({ time: r.time, open: r.c.o, high: r.c.h, low: r.c.l, close: r.c.c })),
      );
      mainRef.current = s;
    }
    if (range === "1D" && data.prevClose != null) {
      mainRef.current.createPriceLine({
        price: data.prevClose,
        color: "#5b6476",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: false,
        title: "Prev close",
      });
    }

    if (rows.some((r) => r.c.v > 0)) {
      const v = chart.addSeries(HistogramSeries, {
        priceScaleId: "",
        priceFormat: { type: "volume" },
        priceLineVisible: false,
        lastValueVisible: false,
      });
      v.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
      v.setData(
        rows.map((r) => ({
          time: r.time,
          value: r.c.v,
          color: r.c.c >= r.c.o ? "rgba(31,199,126,0.35)" : "rgba(242,84,91,0.35)",
        })),
      );
      volRef.current = v;
    }

    lastRef.current = { time: last.time, candle: last.c };
    chart.applyOptions({ timeScale: { timeVisible: intraday, secondsVisible: false } });
    const fitKey = `${data.symbol}|${data.range}|${type}`;
    if (fitKeyRef.current !== fitKey) {
      fitKeyRef.current = fitKey;
      chart.timeScale().fitContent();
    }
  }, [data, type, range]);

  // Draw the caller's price markers on whichever series is current.
  useEffect(() => {
    const s = mainRef.current;
    if (!s || !lines?.length) return;
    const made = lines.map((l) =>
      s.createPriceLine({
        price: l.price,
        color: l.color,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: l.title,
      }),
    );
    return () => {
      for (const pl of made) {
        try {
          s.removePriceLine(pl);
        } catch {
          // The series was already torn down with the chart.
        }
      }
    };
  }, [lines, data, type, range]);

  // Keep the final bar of the intraday chart in step with the live quote.
  useEffect(() => {
    const s = mainRef.current;
    const last = lastRef.current;
    if (!live || range !== "1D" || !s || !last || livePrice == null) return;
    if (data?.range !== "1D" || data.symbol !== symbol) return;
    const c = last.candle;
    if (s.seriesType() === "Area") {
      (s as ISeriesApi<"Area">).update({ time: last.time, value: livePrice });
    } else {
      (s as ISeriesApi<"Candlestick">).update({
        time: last.time,
        open: c.o,
        high: Math.max(c.h, livePrice),
        low: Math.min(c.l, livePrice),
        close: livePrice,
      });
    }
  }, [livePrice, live, range, data, symbol, type]);

  const candles = data?.range === range ? data.candles : [];
  // On the intraday view prefer the official quote so the header and chart agree.
  const lastClose = candles.length
    ? range === "1D" && livePrice != null
      ? livePrice
      : candles[candles.length - 1].c
    : null;
  const base = candles.length
    ? range === "1D"
      ? (data?.prevClose ?? candles[0].c)
      : candles[0].c
    : null;
  const periodChange = lastClose != null && base != null ? lastClose - base : null;
  const periodPct = periodChange != null && base ? (periodChange / base) * 100 : null;

  const hoverLabel = hover
    ? new Date((hover.t + (data?.gmtoffset ?? 0)) * 1000).toLocaleString("en-US", {
        timeZone: "UTC",
        month: "short",
        day: "numeric",
        ...(["1D", "5D", "1M"].includes(range)
          ? { hour: "numeric", minute: "2-digit" }
          : { year: "numeric" }),
      })
    : null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3">
        <div className="flex gap-0.5 rounded-lg bg-raised p-0.5">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRange(r);
                setHover(null);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                range === r ? "bg-line text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="flex gap-0.5 rounded-lg bg-raised p-0.5">
          {(["area", "candles"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${
                type === t ? "bg-line text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {t === "area" ? "Line" : "Candles"}
            </button>
          ))}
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

      <div className="relative h-[380px] px-1 pb-2">
        <div ref={elRef} className="size-full" />
        {(isLoading || error || (data && data.candles.length === 0)) && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-muted">
            {error
              ? "Chart data is unavailable for this range."
              : isLoading
                ? "Loading chart…"
                : "No trades in this range yet."}
          </div>
        )}
      </div>
    </div>
  );
}
