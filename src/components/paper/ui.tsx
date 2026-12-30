"use client";

import type { ReactNode } from "react";
import type { Order } from "@/lib/paper-shared";

export type Act = (
  payload: Record<string, unknown>,
) => Promise<{ ok: true; order?: Order } | { ok: false; error: string }>;

export const inputCls =
  "num h-9 w-full rounded-lg border border-line bg-raised px-3 text-sm text-ink outline-none placeholder:text-faint focus:border-accent/70 focus:ring-2 focus:ring-accent/20 disabled:opacity-50";

export function Seg<T extends string | number>({
  value,
  options,
  onChange,
  className = "",
  size = "md",
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div className={`flex gap-0.5 rounded-lg bg-raised p-0.5 ${className}`}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`flex-1 whitespace-nowrap rounded-md font-medium ${
            size === "sm" ? "px-2 py-1 text-xs" : "px-3 py-1.5 text-sm"
          } ${value === o.value ? "bg-line text-ink" : "text-muted hover:text-ink"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span>
        <span className="block text-sm">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-faint">{hint}</span>}
      </span>
      <span className="relative mt-0.5 shrink-0">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="block h-5 w-9 rounded-full bg-line transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40" />
        <span className="absolute left-0.5 top-0.5 size-4 rounded-full bg-ink transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

export function SidePill({ side, short }: { side: "buy" | "sell" | "long" | "short"; short?: boolean }) {
  const up = side === "buy" || side === "long";
  return (
    <span
      className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
        up ? "bg-up/12 text-up" : "bg-down/12 text-down"
      }`}
    >
      {short ? side[0] : side}
    </span>
  );
}

export function fmtTime(ms: number): string {
  return new Date(ms).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function fmtQty(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 6 });
}
