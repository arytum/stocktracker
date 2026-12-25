"use client";

import Link from "next/link";
import { useState } from "react";
import { useMovers } from "@/lib/hooks";
import { fmtPrice, quoteHref } from "@/lib/format";
import type { Movers as MoversData } from "@/lib/types";
import { ChangePill, ErrorNote, Panel, Skeleton } from "./ui";

const TABS: { key: keyof MoversData; label: string }[] = [
  { key: "gainers", label: "Gainers" },
  { key: "losers", label: "Losers" },
  { key: "actives", label: "Most active" },
];

export function Movers() {
  const [tab, setTab] = useState<keyof MoversData>("gainers");
  const { data, error } = useMovers();
  const rows = data?.[tab];
  return (
    <Panel
      tour="movers"
      title="Market movers"
      action={
        <div className="flex gap-1 rounded-lg bg-raised p-0.5">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                tab === t.key ? "bg-line text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      }
    >
      {error && !rows ? (
        <ErrorNote>Movers are unavailable right now.</ErrorNote>
      ) : (
        <ul>
          {(rows ?? Array.from({ length: 6 }, () => null)).map((q, i) => (
            <li key={q?.symbol ?? i} className="border-t border-line/70 first:border-t-0">
              {q ? (
                <Link
                  href={quoteHref(q.symbol)}
                  className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-raised/50"
                >
                  <span className="w-16 shrink-0 font-semibold">{q.symbol}</span>
                  <span className="min-w-0 flex-1 truncate text-muted">{q.name}</span>
                  <span className="num font-medium">{fmtPrice(q.price)}</span>
                  <ChangePill pct={q.changePct} />
                </Link>
              ) : (
                <div className="px-4 py-3">
                  <Skeleton className="h-4 w-full" />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
