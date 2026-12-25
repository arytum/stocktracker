"use client";

import Link from "next/link";
import { useQuotes, useSparks } from "@/lib/hooks";
import { fmtCompact, fmtPrice, fmtSigned, quoteHref, tone } from "@/lib/format";
import { removeWatch, toggleWatch, useUserLoaded, useWatchlist } from "@/lib/store";
import { SymbolSearch } from "./SymbolSearch";
import { ChangePill, ErrorNote, Flash, Panel, Skeleton, Sparkline } from "./ui";

export function Watchlist() {
  const symbols = useWatchlist();
  const loaded = useUserLoaded();
  const { quotes, error } = useQuotes(symbols);
  const sparks = useSparks(symbols);

  return (
    <Panel
      tour="watchlist"
      title={
        <>
          Watchlist{" "}
          {loaded && <span className="ml-1 font-normal text-faint">{symbols.length}</span>}
        </>
      }
      action={
        <SymbolSearch
          tour="watch-add"
          className="w-56 sm:w-64"
          placeholder="Add symbol…"
          onSelect={(r) => {
            if (!symbols.includes(r.symbol)) toggleWatch(r.symbol);
          }}
        />
      }
    >
      {!loaded ? (
        <div className="space-y-3 p-4" aria-label="Loading your watchlist">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      ) : symbols.length === 0 ? (
        <ErrorNote>Your watchlist is empty. Search for a symbol above to start tracking it.</ErrorNote>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="whitespace-nowrap text-left text-xs text-faint">
                <th className="px-4 py-2.5 font-medium">Symbol</th>
                <th className="hidden px-2 py-2.5 font-medium sm:table-cell">Today</th>
                <th className="px-2 py-2.5 text-right font-medium">Price</th>
                <th className="hidden px-2 py-2.5 text-right font-medium sm:table-cell">Change</th>
                <th className="px-2 py-2.5 text-right font-medium">% Change</th>
                <th className="hidden px-2 py-2.5 text-right font-medium md:table-cell">Volume</th>
                <th className="hidden px-2 py-2.5 text-right font-medium lg:table-cell">Mkt cap</th>
                <th className="w-10 px-2 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {symbols.map((s) => {
                const q = quotes[s];
                return (
                  <tr key={s} className="group border-t border-line/70 hover:bg-raised/50">
                    <td className="max-w-[11rem] px-4 py-2.5">
                      <Link href={quoteHref(s)} className="block">
                        <div className="font-semibold text-ink">{s}</div>
                        <div className="truncate text-xs text-muted">{q?.name ?? " "}</div>
                      </Link>
                    </td>
                    <td className="hidden px-2 py-1 sm:table-cell">
                      <Sparkline closes={sparks[s]?.closes} base={sparks[s]?.prevClose} />
                    </td>
                    <td className="px-2 py-2.5 text-right font-medium">
                      {q ? (
                        <Flash value={q.price}>{fmtPrice(q.price)}</Flash>
                      ) : (
                        <Skeleton className="ml-auto h-4 w-16" />
                      )}
                    </td>
                    <td className={`num hidden px-2 py-2.5 text-right sm:table-cell ${tone(q?.change)}`}>
                      {fmtSigned(q?.change)}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <ChangePill pct={q?.changePct ?? null} />
                    </td>
                    <td className="num hidden px-2 py-2.5 text-right text-muted md:table-cell">
                      {fmtCompact(q?.volume)}
                    </td>
                    <td className="num hidden px-2 py-2.5 text-right text-muted lg:table-cell">
                      {fmtCompact(q?.marketCap)}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => removeWatch(s)}
                        aria-label={`Remove ${s} from watchlist`}
                        title="Remove"
                        className="rounded p-1 text-faint opacity-0 transition hover:bg-line hover:text-ink focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                      >
                        <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                          <path d="m4 4 8 8M12 4l-8 8" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {error && <ErrorNote>Live quotes are temporarily unavailable. Retrying…</ErrorNote>}
    </Panel>
  );
}
