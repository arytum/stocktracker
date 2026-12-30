"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * A small "?" that explains the thing next to it. Opens on hover or keyboard
 * focus, and on tap for touchscreens. The bubble is positioned against the
 * viewport so it is never clipped by a scrolling table or panel.
 */
export function Help({ children, label = "What is this?" }: { children: ReactNode; label?: string }) {
  const [pos, setPos] = useState<{ top: number; left: number; width: number; above: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();

  const open = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.min(260, window.innerWidth - 16);
    const left = Math.min(Math.max(r.left + r.width / 2 - width / 2, 8), window.innerWidth - width - 8);
    const above = r.top > 170;
    setPos({ top: above ? r.top - 8 : r.bottom + 8, left, width, above });
  }, []);
  const close = useCallback(() => setPos(null), []);

  // Any scroll, resize, outside tap or Escape puts it away.
  useEffect(() => {
    if (!pos) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onDown = (e: PointerEvent) => {
      if (!btn.current?.contains(e.target as Node)) close();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [pos, close]);

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={label}
        aria-describedby={pos ? id : undefined}
        onMouseEnter={open}
        onMouseLeave={close}
        onFocus={open}
        onBlur={close}
        onClick={(e) => {
          // Keep a tap from also activating a surrounding label or link.
          e.preventDefault();
          e.stopPropagation();
          if (pos) close();
          else open();
        }}
        className="ml-1 inline-flex size-3.5 shrink-0 cursor-help items-center justify-center rounded-full border border-faint/70 align-middle text-[9px] font-bold leading-none text-faint hover:border-accent hover:text-accent focus-visible:border-accent focus-visible:text-accent focus-visible:outline-none"
      >
        ?
      </button>
      {pos && (
        <span
          id={id}
          role="tooltip"
          style={{
            top: pos.top,
            left: pos.left,
            width: pos.width,
            transform: pos.above ? "translateY(-100%)" : undefined,
          }}
          className="pointer-events-none fixed z-[70] rounded-lg border border-line bg-raised px-3 py-2 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-ink shadow-2xl shadow-black/60"
        >
          {children}
        </span>
      )}
    </>
  );
}
