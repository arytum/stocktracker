"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useSearch } from "@/lib/hooks";
import type { SearchResult } from "@/lib/types";

export function SymbolSearch({
  onSelect,
  placeholder = "Search stocks, ETFs, indices, crypto…",
  className = "",
  autoFocus = false,
  tour,
}: {
  onSelect: (r: SearchResult) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  tour?: string;
}) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => {
    const t = setTimeout(() => setQuery(text), 180);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const { data, isLoading } = useSearch(query);
  const results = text.trim() ? (data ?? []) : [];
  const show = open && text.trim().length > 0;

  const choose = (r: SearchResult) => {
    onSelect(r);
    setText("");
    setQuery("");
    setOpen(false);
    inputRef.current?.blur();
  };

  return (
    <div ref={boxRef} data-tour={tour} className={`relative ${className}`}>
      <svg
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden
      >
        <circle cx="9" cy="9" r="6" />
        <path d="m14 14 4 4" strokeLinecap="round" />
      </svg>
      <input
        ref={inputRef}
        value={text}
        autoFocus={autoFocus}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            const r = results[active];
            if (r) choose(r);
          } else if (e.key === "Escape") {
            setOpen(false);
            inputRef.current?.blur();
          }
        }}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={show}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label="Search symbols"
        autoComplete="off"
        spellCheck={false}
        className="h-9 w-full rounded-lg border border-line bg-raised pl-9 pr-3 text-sm text-ink outline-none placeholder:text-faint focus:border-accent/70 focus:ring-2 focus:ring-accent/20"
      />
      {show && (
        <ul
          id={listId}
          role="listbox"
          className="absolute right-0 top-full z-50 mt-1.5 max-h-96 w-full min-w-[min(20rem,calc(100vw-2rem))] overflow-y-auto overflow-x-hidden rounded-lg border border-line bg-raised py-1 shadow-2xl shadow-black/50"
        >
          {results.length === 0 && (
            <li className="px-3 py-3 text-sm text-muted">
              {isLoading || query !== text ? "Searching…" : "No matches"}
            </li>
          )}
          {results.map((r, i) => (
            <li key={r.symbol} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(r)}
                className={`flex w-full items-center gap-3 px-3 py-1.5 text-left ${
                  i === active ? "bg-accent/12" : ""
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{r.symbol}</span>
                  <span className="block truncate text-xs text-muted">{r.name}</span>
                </span>
                <span className="max-w-[45%] shrink-0 truncate text-right text-xs text-faint">
                  {r.type}
                  {r.exchange ? ` · ${r.exchange}` : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
