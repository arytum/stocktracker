"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuotes } from "@/lib/hooks";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";
import { quoteHref } from "@/lib/format";
import { SymbolSearch } from "./SymbolSearch";

const NAV = [
  { href: "/", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
];

function MarketStatus() {
  const { quotes } = useQuotes(["^GSPC"], 30_000);
  const state = quotes["^GSPC"]?.marketState;
  if (!state) return null;
  const map: Record<string, { label: string; dot: string }> = {
    REGULAR: { label: "US markets open", dot: "bg-up" },
    PRE: { label: "Pre-market", dot: "bg-amber-400" },
    POST: { label: "After hours", dot: "bg-amber-400" },
  };
  const s = map[state] ?? { label: "US markets closed", dot: "bg-faint" };
  return (
    <span className="hidden items-center gap-2 whitespace-nowrap text-xs text-muted lg:flex">
      <span className="relative flex size-2">
        {state === "REGULAR" && (
          <span className={`absolute inline-flex size-full animate-ping rounded-full opacity-60 ${s.dot}`} />
        )}
        <span className={`relative inline-flex size-2 rounded-full ${s.dot}`} />
      </span>
      {s.label}
    </span>
  );
}

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav className="flex shrink-0 items-center gap-1">
      {NAV.map((n) => {
        const on =
          pathname != null && (n.href === "/" ? pathname === "/" : pathname.startsWith(n.href));
        return (
          <Link
            key={n.href}
            href={n.href}
            className={`rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
              on ? "bg-raised text-ink" : "text-muted hover:text-ink"
            }`}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}

function ActiveNav() {
  return <NavLinks pathname={usePathname()} />;
}

export function Header() {
  const router = useRouter();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:gap-6 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
            <rect width="24" height="24" rx="6" fill="var(--color-accent)" />
            <path
              d="M5 15.5 9.5 11l3 3L19 7.5"
              fill="none"
              stroke="#0a0d13"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="hidden leading-tight sm:block">
            <span className="block text-[15px] font-semibold tracking-tight">{APP_NAME}</span>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-faint">
              {APP_TAGLINE}
            </span>
          </span>
        </Link>
        <Suspense fallback={<NavLinks pathname={null} />}>
          <ActiveNav />
        </Suspense>
        <SymbolSearch
          tour="search"
          className="min-w-0 flex-1 sm:max-w-md"
          onSelect={(r) => router.push(quoteHref(r.symbol))}
        />
        <div className="ml-auto">
          <MarketStatus />
        </div>
      </div>
    </header>
  );
}
