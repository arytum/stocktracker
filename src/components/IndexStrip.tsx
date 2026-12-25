"use client";

import Link from "next/link";
import { useQuotes, useSparks } from "@/lib/hooks";
import { fmtPct, fmtPrice, fmtSigned, quoteHref, tone } from "@/lib/format";
import { Flash, Skeleton, Sparkline } from "./ui";

const INDICES: { symbol: string; label: string }[] = [
  { symbol: "^GSPC", label: "S&P 500" },
  { symbol: "^DJI", label: "Dow 30" },
  { symbol: "^IXIC", label: "Nasdaq" },
  { symbol: "^RUT", label: "Russell 2000" },
  { symbol: "^VIX", label: "VIX" },
  { symbol: "^TNX", label: "10-Yr Yield" },
  { symbol: "CL=F", label: "Crude Oil" },
  { symbol: "GC=F", label: "Gold" },
  { symbol: "BTC-USD", label: "Bitcoin" },
];
const SYMBOLS = INDICES.map((i) => i.symbol);

export function IndexStrip() {
  const { quotes } = useQuotes(SYMBOLS);
  const sparks = useSparks(SYMBOLS);
  return (
    <div data-tour="indices" className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 [scrollbar-width:none]">
      {INDICES.map(({ symbol, label }) => {
        const q = quotes[symbol];
        return (
          <Link
            key={symbol}
            href={quoteHref(symbol)}
            className="flex min-w-[190px] flex-1 snap-start items-center justify-between gap-3 rounded-xl border border-line bg-panel px-3.5 py-3 transition-colors hover:border-faint/60"
          >
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-muted">{label}</div>
              {q ? (
                <>
                  <div className="mt-0.5 text-[15px] font-semibold">
                    <Flash value={q.price}>{fmtPrice(q.price)}</Flash>
                  </div>
                  <div className={`num mt-0.5 whitespace-nowrap text-xs ${tone(q.change)}`}>
                    {fmtSigned(q.change, 2)} ({fmtPct(q.changePct)})
                  </div>
                </>
              ) : (
                <>
                  <Skeleton className="mt-1.5 h-4 w-20" />
                  <Skeleton className="mt-1.5 h-3 w-24" />
                </>
              )}
            </div>
            <Sparkline
              closes={sparks[symbol]?.closes}
              base={sparks[symbol]?.prevClose}
              width={64}
              height={34}
            />
          </Link>
        );
      })}
    </div>
  );
}
