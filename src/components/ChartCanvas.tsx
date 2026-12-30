"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { bollinger, ema, macd, rsi, sma, vwap } from "@/lib/indicators";
import type { Prefs } from "@/lib/prefs";
import type { Candle } from "@/lib/types";

/* The site's own chart renderer: price (line or candles), volume, overlays,
   RSI / MACD panes, price markers and a crosshair, drawn on one canvas. */

export interface ChartLine {
  price: number;
  color: string;
  title: string;
}

const UP = "#1fc77e";
const DOWN = "#f2545b";
const GRID = "rgba(34, 41, 56, 0.7)";
const TEXT = "#8a93a6";
const FAINT = "#5b6476";
const TAG_BG = "#222938";

export const INDICATOR_COLORS = {
  sma20: "#f5b74f",
  sma50: "#5b9dff",
  sma200: "#c084fc",
  ema20: "#2dd4bf",
  bollinger: "#94a3b8",
  vwap: "#fb923c",
  rsi: "#c084fc",
  macd: "#5b9dff",
  macdSignal: "#f5b74f",
} as const;

const AXIS_W = 64;
const AXIS_H = 24;
const MAIN_H = 380;
const SUB_H = 104;
const MIN_BARS = 12;

type Series = (number | null)[];

function niceStep(span: number, target: number): number {
  const raw = span / Math.max(1, target);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n >= 5 ? 10 : n >= 2 ? 5 : n >= 1 ? 2 : 1) * mag;
}

function fmtAxis(v: number, step: number): string {
  const digits = step >= 1 ? (Math.abs(v) >= 1000 ? 0 : 2) : Math.min(6, Math.max(2, Math.ceil(-Math.log10(step))));
  return v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function ChartCanvas({
  candles,
  gmtoffset,
  intraday,
  type,
  up,
  prevClose,
  lines,
  prefs,
  onHover,
}: {
  candles: Candle[];
  /** Seconds to add to timestamps to show the exchange's local time. */
  gmtoffset: number;
  intraday: boolean;
  type: "area" | "candles";
  up: boolean;
  prevClose?: number | null;
  lines?: ChartLine[];
  prefs: Prefs;
  onHover: (c: Candle | null) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  // The window of bars on screen: how many, and how far back from the newest.
  const [view, setView] = useState<{ count: number | null; offset: number }>({ count: null, offset: 0 });
  const [hover, setHover] = useState<{ i: number; y: number } | null>(null);
  const drag = useRef<{ x: number; offset: number } | null>(null);

  const n = candles.length;
  const count = Math.min(n, Math.max(Math.min(MIN_BARS, n), view.count ?? n));
  const offset = Math.min(Math.max(0, view.offset), n - count);
  const start = n - offset - count;
  const subPanes = [prefs.rsi && "rsi", prefs.macd && "macd"].filter(Boolean) as ("rsi" | "macd")[];
  const height = MAIN_H + subPanes.length * SUB_H;

  // Indicators are computed over all bars so zooming doesn't change their values.
  const ind = useMemo(() => {
    const closes = candles.map((c) => c.c);
    const dayOf = (i: number) => Math.floor((candles[i].t + gmtoffset) / 86400);
    return {
      sma20: prefs.sma20 ? sma(closes, 20) : null,
      sma50: prefs.sma50 ? sma(closes, 50) : null,
      sma200: prefs.sma200 ? sma(closes, 200) : null,
      ema20: prefs.ema20 ? ema(closes, 20) : null,
      bb: prefs.bollinger ? bollinger(closes) : null,
      vwap: prefs.vwap && intraday ? vwap(candles, dayOf) : null,
      rsi: prefs.rsi ? rsi(closes) : null,
      macd: prefs.macd ? macd(closes) : null,
    };
  }, [candles, gmtoffset, intraday, prefs.sma20, prefs.sma50, prefs.sma200, prefs.ema20, prefs.bollinger, prefs.vwap, prefs.rsi, prefs.macd]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || count <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const family = getComputedStyle(document.body).fontFamily;
    ctx.font = `11px ${family}`;
    ctx.textBaseline = "middle";

    const plotW = width - AXIS_W;
    const barW = plotW / count;
    const x = (i: number) => (i - start + 0.5) * barW;
    const vis = candles.slice(start, start + count);
    const mainBottom = MAIN_H - AXIS_H - (subPanes.length ? 0 : 0);
    const volH = prefs.volume && vis.some((c) => c.v > 0) ? Math.round(mainBottom * 0.17) : 0;
    const priceTop = 22;
    const priceBottom = mainBottom - volH - 6;

    /* ---- price scale ---- */
    let lo = Infinity;
    let hi = -Infinity;
    for (const c of vis) {
      lo = Math.min(lo, type === "candles" ? c.l : c.c);
      hi = Math.max(hi, type === "candles" ? c.h : c.c);
    }
    const overlays: [Series | null | undefined, string, number[]?][] = [
      [ind.sma20, INDICATOR_COLORS.sma20],
      [ind.sma50, INDICATOR_COLORS.sma50],
      [ind.sma200, INDICATOR_COLORS.sma200],
      [ind.ema20, INDICATOR_COLORS.ema20],
      [ind.vwap, INDICATOR_COLORS.vwap],
      [ind.bb?.upper, INDICATOR_COLORS.bollinger, [4, 3]],
      [ind.bb?.mid, INDICATOR_COLORS.bollinger],
      [ind.bb?.lower, INDICATOR_COLORS.bollinger, [4, 3]],
    ];
    for (const [s] of overlays) {
      if (!s) continue;
      for (let i = start; i < start + count; i++) {
        const v = s[i];
        if (v != null) {
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
      }
    }
    // Keep nearby markers (previous close, your orders) in view without letting far ones squash the chart.
    const span0 = hi - lo || hi * 0.01 || 1;
    for (const p of [prevClose, ...(lines ?? []).map((l) => l.price)]) {
      if (p != null && p > lo - span0 * 0.6 && p < hi + span0 * 0.6) {
        lo = Math.min(lo, p);
        hi = Math.max(hi, p);
      }
    }
    const pad = (hi - lo) * 0.08 || hi * 0.005 || 1;
    lo -= pad;
    hi += pad;
    const y = (v: number) => priceTop + ((hi - v) / (hi - lo)) * (priceBottom - priceTop);

    const step = niceStep(hi - lo, 6);
    ctx.strokeStyle = GRID;
    ctx.lineWidth = 1;
    ctx.fillStyle = TEXT;
    ctx.textAlign = "left";
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
      const yy = Math.round(y(v)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.lineTo(plotW, yy);
      ctx.stroke();
      ctx.fillText(fmtAxis(v, step), plotW + 8, yy);
    }

    /* ---- volume ---- */
    if (volH > 0) {
      const maxV = Math.max(...vis.map((c) => c.v), 1);
      const w = Math.max(1, barW * 0.7);
      vis.forEach((c, k) => {
        const h = (c.v / maxV) * volH;
        ctx.fillStyle = c.c >= c.o ? "rgba(31,199,126,0.35)" : "rgba(242,84,91,0.35)";
        ctx.fillRect(x(start + k) - w / 2, mainBottom - h, w, h);
      });
    }

    /* ---- price ---- */
    const color = up ? UP : DOWN;
    if (type === "area") {
      ctx.beginPath();
      vis.forEach((c, k) => {
        const px = x(start + k);
        if (k === 0) ctx.moveTo(px, y(c.c));
        else ctx.lineTo(px, y(c.c));
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.lineTo(x(start + vis.length - 1), priceBottom);
      ctx.lineTo(x(start), priceBottom);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, priceTop, 0, priceBottom);
      g.addColorStop(0, up ? "rgba(31,199,126,0.28)" : "rgba(242,84,91,0.28)");
      g.addColorStop(1, up ? "rgba(31,199,126,0)" : "rgba(242,84,91,0)");
      ctx.fillStyle = g;
      ctx.fill();
    } else {
      const w = Math.max(1, Math.min(14, barW * 0.7));
      vis.forEach((c, k) => {
        const px = Math.round(x(start + k)) + 0.5;
        const col = c.c >= c.o ? UP : DOWN;
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px, y(c.h));
        ctx.lineTo(px, y(c.l));
        ctx.stroke();
        const top = y(Math.max(c.o, c.c));
        ctx.fillRect(px - w / 2, top, w, Math.max(1, y(Math.min(c.o, c.c)) - top));
      });
    }

    /* ---- overlays ---- */
    const drawSeries = (s: Series, col: string, yy: (v: number) => number, dash?: number[], lw = 1.4) => {
      ctx.beginPath();
      let pen = false;
      for (let i = start; i < start + count; i++) {
        const v = s[i];
        if (v == null) {
          pen = false;
          continue;
        }
        if (pen) ctx.lineTo(x(i), yy(v));
        else ctx.moveTo(x(i), yy(v));
        pen = true;
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.setLineDash(dash ?? []);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, plotW, mainBottom);
    ctx.clip();
    for (const [s, col, dash] of overlays) if (s) drawSeries(s, col, y, dash);
    ctx.restore();

    /* ---- price markers ---- */
    const tag = (yy: number, text: string, bg: string, fg = "#0a0d13") => {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(plotW + 2, yy - 9, AXIS_W - 4, 18, 3);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.textAlign = "left";
      ctx.fillText(text, plotW + 8, yy + 0.5);
    };
    const hline = (yy: number, col: string, dash: number[]) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(0, Math.round(yy) + 0.5);
      ctx.lineTo(plotW, Math.round(yy) + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    if (prevClose != null && prevClose > lo && prevClose < hi) {
      hline(y(prevClose), FAINT, [1, 3]);
      ctx.fillStyle = FAINT;
      ctx.textAlign = "right";
      ctx.fillText("Prev close", plotW - 6, y(prevClose) - 8);
    }
    for (const l of lines ?? []) {
      if (l.price <= lo || l.price >= hi) continue;
      const yy = y(l.price);
      hline(yy, l.color, [5, 4]);
      ctx.fillStyle = l.color;
      ctx.textAlign = "left";
      ctx.fillText(l.title, 8, yy - 8);
      tag(yy, fmtAxis(l.price, step), l.color);
    }
    const last = vis[vis.length - 1];
    if (offset === 0 && last) tag(y(last.c), fmtAxis(last.c, Math.min(step, 0.01)), color);

    /* ---- sub panes ---- */
    subPanes.forEach((pane, k) => {
      const top = MAIN_H + k * SUB_H;
      const bottom = top + SUB_H - 8;
      ctx.strokeStyle = GRID;
      ctx.beginPath();
      ctx.moveTo(0, top + 0.5);
      ctx.lineTo(width, top + 0.5);
      ctx.stroke();
      ctx.fillStyle = TEXT;
      ctx.textAlign = "left";
      if (pane === "rsi" && ind.rsi) {
        const yy = (v: number) => top + 18 + ((100 - v) / 100) * (bottom - top - 18);
        for (const lvl of [70, 30]) {
          hline(yy(lvl), FAINT, [2, 3]);
          ctx.fillStyle = TEXT;
          ctx.fillText(String(lvl), plotW + 8, yy(lvl));
        }
        drawSeries(ind.rsi, INDICATOR_COLORS.rsi, yy);
        const v = ind.rsi[hover?.i ?? start + count - 1];
        ctx.fillStyle = INDICATOR_COLORS.rsi;
        ctx.fillText(`RSI 14${v != null ? `  ${v.toFixed(1)}` : ""}`, 8, top + 10);
      }
      if (pane === "macd" && ind.macd) {
        let m = 0;
        for (let i = start; i < start + count; i++) {
          for (const s of [ind.macd.line, ind.macd.signal, ind.macd.hist]) {
            const v = s[i];
            if (v != null) m = Math.max(m, Math.abs(v));
          }
        }
        m = m || 1;
        const mid = (top + 18 + bottom) / 2;
        const yy = (v: number) => mid - (v / m) * ((bottom - top - 18) / 2);
        hline(mid, FAINT, [2, 3]);
        const w = Math.max(1, barW * 0.6);
        for (let i = start; i < start + count; i++) {
          const v = ind.macd.hist[i];
          if (v == null) continue;
          ctx.fillStyle = v >= 0 ? "rgba(31,199,126,0.5)" : "rgba(242,84,91,0.5)";
          ctx.fillRect(x(i) - w / 2, Math.min(mid, yy(v)), w, Math.abs(yy(v) - mid));
        }
        drawSeries(ind.macd.line, INDICATOR_COLORS.macd, yy);
        drawSeries(ind.macd.signal, INDICATOR_COLORS.macdSignal, yy);
        const at = hover?.i ?? start + count - 1;
        const v = ind.macd.line[at];
        const sg = ind.macd.signal[at];
        ctx.fillStyle = INDICATOR_COLORS.macd;
        ctx.fillText(`MACD 12 26 9${v != null ? `  ${v.toFixed(2)}` : ""}`, 8, top + 10);
        if (sg != null) {
          ctx.fillStyle = INDICATOR_COLORS.macdSignal;
          ctx.fillText(`signal ${sg.toFixed(2)}`, 8 + ctx.measureText(`MACD 12 26 9  ${v?.toFixed(2) ?? ""}   `).width, top + 10);
        }
      }
    });

    /* ---- time axis ---- */
    const axisY = MAIN_H - AXIS_H / 2;
    const date = (c: Candle) => new Date((c.t + gmtoffset) * 1000);
    const spanDays = (vis[vis.length - 1].t - vis[0].t) / 86400;
    const label = (c: Candle, prev: Candle | undefined): string => {
      const d = date(c);
      const day = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
      if (intraday) {
        const newDay = !prev || date(prev).getUTCDate() !== d.getUTCDate();
        if (newDay && spanDays > 0.9) return day;
        return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
      }
      if (spanDays > 500) return `${MONTHS[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`;
      return day;
    };
    ctx.fillStyle = TEXT;
    ctx.textAlign = "center";
    const maxLabels = Math.max(2, Math.floor(plotW / 86));
    // Prefer labels on natural boundaries: new days, or round clock times.
    let marks: number[] = [];
    if (intraday) {
      const dayStarts: number[] = [];
      vis.forEach((c, k) => {
        if (k > 0 && date(vis[k - 1]).getUTCDate() !== date(c).getUTCDate()) dayStarts.push(k);
      });
      if (dayStarts.length >= 2 && dayStarts.length <= maxLabels) {
        marks = dayStarts;
      } else {
        for (const stepMin of [5, 10, 15, 30, 60, 120, 180, 360]) {
          const hits: number[] = [];
          vis.forEach((c, k) => {
            const d = date(c);
            if ((d.getUTCHours() * 60 + d.getUTCMinutes()) % stepMin === 0) hits.push(k);
          });
          if (hits.length >= 2 && hits.length <= maxLabels) {
            marks = hits;
            break;
          }
        }
      }
    }
    if (marks.length === 0) {
      const every = Math.max(1, Math.ceil(count / maxLabels));
      for (let k = Math.floor(every / 2); k < vis.length; k += every) marks.push(k);
    }
    let prevLabelled: Candle | undefined;
    for (const k of marks) {
      const px = x(start + k);
      if (px < 24 || px > plotW - 24) continue;
      ctx.fillText(label(vis[k], prevLabelled), px, axisY);
      prevLabelled = vis[k];
    }

    /* ---- indicator key ---- */
    const key: [string, string][] = [];
    if (ind.sma20) key.push(["SMA 20", INDICATOR_COLORS.sma20]);
    if (ind.sma50) key.push(["SMA 50", INDICATOR_COLORS.sma50]);
    if (ind.sma200) key.push(["SMA 200", INDICATOR_COLORS.sma200]);
    if (ind.ema20) key.push(["EMA 20", INDICATOR_COLORS.ema20]);
    if (ind.bb) key.push(["Bollinger 20, 2", INDICATOR_COLORS.bollinger]);
    if (ind.vwap) key.push(["VWAP", INDICATOR_COLORS.vwap]);
    ctx.textAlign = "left";
    let kx = 8;
    for (const [name, col] of key) {
      ctx.fillStyle = col;
      ctx.fillText(name, kx, 10);
      kx += ctx.measureText(name).width + 12;
    }

    /* ---- crosshair ---- */
    if (hover && hover.i >= start && hover.i < start + count) {
      const px = Math.round(x(hover.i)) + 0.5;
      ctx.strokeStyle = FAINT;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();
      if (hover.y > priceTop && hover.y < priceBottom) {
        ctx.beginPath();
        ctx.moveTo(0, Math.round(hover.y) + 0.5);
        ctx.lineTo(plotW, Math.round(hover.y) + 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
        const v = hi - ((hover.y - priceTop) / (priceBottom - priceTop)) * (hi - lo);
        tag(hover.y, fmtAxis(v, Math.min(step, 0.01)), TAG_BG, "#e7eaf0");
      }
      ctx.setLineDash([]);
      const c = candles[hover.i];
      if (type === "area") {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x(hover.i), y(c.c), 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [candles, width, height, count, start, offset, type, up, prevClose, lines, prefs.volume, ind, hover, gmtoffset, intraday, subPanes.length]); // eslint-disable-line react-hooks/exhaustive-deps -- subPanes is derived from prefs, covered by ind and its length

  const indexAt = (clientX: number): number | null => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || count <= 0) return null;
    const px = clientX - rect.left;
    const plotW = rect.width - AXIS_W;
    if (px < 0 || px > plotW) return null;
    return Math.min(start + count - 1, Math.max(start, start + Math.floor((px / plotW) * count)));
  };

  const zoom = (factor: number) =>
    setView((v) => {
      const cur = Math.min(n, v.count ?? n);
      const next = Math.round(Math.min(n, Math.max(Math.min(MIN_BARS, n), cur * factor)));
      return { count: next >= n ? null : next, offset: Math.min(v.offset, Math.max(0, n - next)) };
    });

  const zoomed = count < n;
  const btn =
    "flex size-7 items-center justify-center rounded-md border border-line bg-panel/90 text-sm text-muted hover:border-faint hover:text-ink disabled:opacity-40";

  return (
    <div ref={wrapRef} className="relative w-full select-none" style={{ height }}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Price chart"
        className={`block w-full touch-pan-y ${zoomed ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"}`}
        style={{ height }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (drag.current && zoomed) {
            const barW = (rect.width - AXIS_W) / count;
            const moved = Math.round((e.clientX - drag.current.x) / barW);
            const next = Math.min(Math.max(0, drag.current.offset + moved), n - count);
            setView((v) => (v.offset === next ? v : { ...v, offset: next }));
          }
          const i = indexAt(e.clientX);
          if (i == null) {
            setHover(null);
            onHover(null);
          } else {
            setHover({ i, y: e.clientY - rect.top });
            onHover(candles[i]);
          }
        }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && zoomed) {
            drag.current = { x: e.clientX, offset };
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerLeave={() => {
          drag.current = null;
          setHover(null);
          onHover(null);
        }}
      />
      {n > MIN_BARS && (
        <div className="absolute bottom-8 left-2 flex gap-1" style={{ bottom: height - MAIN_H + AXIS_H + 6 }}>
          <button type="button" className={btn} onClick={() => zoom(0.6)} disabled={count <= MIN_BARS} aria-label="Zoom in" title="Zoom in">
            +
          </button>
          <button type="button" className={btn} onClick={() => zoom(1 / 0.6)} disabled={!zoomed} aria-label="Zoom out" title="Zoom out">
            −
          </button>
          {zoomed && (
            <button
              type="button"
              className={`${btn} w-auto px-2 text-xs`}
              onClick={() => setView({ count: null, offset: 0 })}
            >
              Reset
            </button>
          )}
        </div>
      )}
    </div>
  );
}
