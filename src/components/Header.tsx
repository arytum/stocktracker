"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuotes } from "@/lib/hooks";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";
import { quoteHref } from "@/lib/format";
import { logOut, useUsername } from "@/lib/store";
import { SymbolSearch } from "./SymbolSearch";

const NAV: { href: string; label: string; short?: string }[] = [
  { href: "/", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/paper", label: "Paper Trading", short: "Paper" },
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
            {n.short ? (
              <>
                <span className="sm:hidden">{n.short}</span>
                <span className="hidden sm:inline">{n.label}</span>
              </>
            ) : (
              n.label
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function ActiveNav() {
  return <NavLinks pathname={usePathname()} />;
}

function AccountMenu() {
  const username = useUsername();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!username) return <div className="size-8 rounded-full bg-raised" aria-hidden />;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${username}`}
        className="flex size-8 items-center justify-center rounded-full bg-accent/15 text-sm font-semibold uppercase text-accent ring-1 ring-accent/30 hover:bg-accent/25"
      >
        {username[0]}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 w-52 rounded-lg border border-line bg-raised p-1.5 shadow-2xl shadow-black/50"
        >
          <div className="px-2.5 py-2">
            <div className="text-xs text-faint">Signed in as</div>
            <div className="truncate text-sm font-semibold">{username}</div>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => void logOut()}
            className="w-full rounded-md px-2.5 py-2 text-left text-sm text-ink hover:bg-line"
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

export function Header() {
  const router = useRouter();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur">
      <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:flex-nowrap sm:gap-x-6 sm:px-6 sm:py-0">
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
          className="order-last min-w-0 basis-full sm:order-none sm:max-w-md sm:flex-1 sm:basis-auto"
          onSelect={(r) => router.push(quoteHref(r.symbol))}
        />
        <div className="ml-auto flex shrink-0 items-center gap-4">
          <MarketStatus />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
