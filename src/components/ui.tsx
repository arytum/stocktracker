"use client";

import { useState, type ReactNode } from "react";
import { fmtPct, fmtSigned, tone } from "@/lib/format";

export function Panel({
  title,
  action,
  children,
  className = "",
  tour,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Anchor name used by the guided tour to spotlight this panel. */
  tour?: string;
}) {
  return (
    <section data-tour={tour} className={`rounded-xl border border-line bg-panel ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold tracking-tight text-ink">{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/** Wraps a value and briefly tints the background when it ticks up or down. */
export function Flash({
  value,
  children,
  className = "",
}: {
  value: number | null | undefined;
  children: ReactNode;
  className?: string;
}) {
  const [prev, setPrev] = useState(value);
  const [flash, setFlash] = useState<{ dir: "up" | "down"; n: number } | null>(null);
  if (value !== prev) {
    setPrev(value);
    if (value != null && prev != null) {
      setFlash({ dir: value > prev ? "up" : "down", n: (flash?.n ?? 0) + 1 });
    }
  }
  const anim = flash ? (flash.dir === "up" ? "animate-flash-up" : "animate-flash-down") : "";
  return (
    <span key={flash?.n ?? 0} className={`num -mx-1 rounded px-1 ${anim} ${className}`}>
      {children}
    </span>
  );
}

export function ChangePill({ pct, className = "" }: { pct: number | null; className?: string }) {
  const bg =
    pct == null || pct === 0
      ? "bg-raised text-muted"
      : pct > 0
        ? "bg-up/12 text-up"
        : "bg-down/12 text-down";
  return (
    <span
      className={`num inline-block min-w-[4.5rem] rounded-md px-2 py-1 text-right text-xs font-medium ${bg} ${className}`}
    >
      {fmtPct(pct)}
    </span>
  );
}

export function Change({
  change,
  pct,
  className = "",
}: {
  change: number | null;
  pct: number | null;
  className?: string;
}) {
  return (
    <span className={`num ${tone(change)} ${className}`}>
      {fmtSigned(change)} ({fmtPct(pct)})
    </span>
  );
}

export function Sparkline({
  closes,
  base,
  width = 96,
  height = 32,
}: {
  closes: number[] | undefined;
  base: number | null | undefined;
  width?: number;
  height?: number;
}) {
  if (!closes || closes.length < 2) {
    return <div style={{ width, height }} aria-hidden />;
  }
  const ref = base ?? closes[0];
  const min = Math.min(ref, ...closes);
  const max = Math.max(ref, ...closes);
  const span = max - min || 1;
  const pad = 2;
  const x = (i: number) => (i / (closes.length - 1)) * width;
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);
  const d = closes.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const up = closes[closes.length - 1] >= ref;
  const color = up ? "var(--color-up)" : "var(--color-down)";
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <line
        x1={0}
        x2={width}
        y1={y(ref)}
        y2={y(ref)}
        stroke="var(--color-faint)"
        strokeWidth={1}
        strokeDasharray="2 3"
        opacity={0.6}
      />
      <path d={`${d}L${width},${height}L0,${height}Z`} fill={color} opacity={0.1} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-raised ${className}`} />;
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-center text-sm text-muted">{children}</p>;
}
