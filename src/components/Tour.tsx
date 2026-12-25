"use client";

import { useState, useSyncExternalStore } from "react";
import { APP_NAME } from "@/lib/config";

/* A short welcome walkthrough: opens once for new visitors and can be
   reopened from the footer. Whether it has been seen is stored per browser. */

const SEEN_KEY = "st.tourSeen.v1";
let open: boolean | null = null; // null until first read on the client
const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function isOpen() {
  if (open === null) {
    try {
      open = !window.localStorage.getItem(SEEN_KEY);
    } catch {
      open = false;
    }
  }
  return open;
}

function setOpen(next: boolean) {
  open = next;
  if (!next) {
    try {
      window.localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Storage unavailable: the tour will simply show again next visit.
    }
  }
  listeners.forEach((fn) => fn());
}

const STEPS: { title: string; body: string }[] = [
  {
    title: `Welcome to ${APP_NAME}`,
    body: "A place to follow the stock market and the companies you care about. Here is a 20-second look at what's where.",
  },
  {
    title: "The market at a glance",
    body: "The cards across the top of the Markets page show the major indices, oil, gold and Bitcoin. Green means up today, red means down, and prices refresh every few seconds.",
  },
  {
    title: "Your watchlist",
    body: "Type a company or ticker into “Add symbol…” to follow it. Hover a row and press × to remove it. Click any row to open that stock.",
  },
  {
    title: "Stock pages",
    body: "Use the search bar at the top to look up any stock, fund, index or crypto. Each page has a chart you can switch from 1 day to all-time, key statistics, company details and news.",
  },
  {
    title: "Your portfolio",
    body: "On the Portfolio page, enter the shares you own and what you paid. You'll see their current value, today's change and your total return. Everything is saved in this browser.",
  },
];

export function Tour() {
  const visible = useSyncExternalStore(subscribe, isOpen, () => false);
  const [step, setStep] = useState(0);
  if (!visible) return null;

  const close = () => {
    setOpen(false);
    setStep(0);
  };
  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
      onClick={close}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-line bg-panel p-6 shadow-2xl shadow-black/60"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-accent">
            {step === 0 ? "Quick tour" : `Step ${step} of ${STEPS.length - 1}`}
          </span>
          <button
            type="button"
            onClick={close}
            className="rounded px-1.5 py-0.5 text-xs text-muted hover:bg-raised hover:text-ink"
          >
            Skip
          </button>
        </div>
        <h2 id="tour-title" className="mt-3 text-lg font-semibold tracking-tight">
          {s.title}
        </h2>
        <p className="mt-2 min-h-[5.5rem] text-sm leading-relaxed text-muted">{s.body}</p>
        <div className="mt-5 flex items-center justify-between">
          <div className="flex gap-1.5" aria-hidden>
            {STEPS.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === step ? "w-5 bg-accent" : "w-1.5 bg-line"
                }`}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="h-9 rounded-lg border border-line bg-raised px-3.5 text-sm font-medium hover:border-faint"
              >
                Back
              </button>
            )}
            <button
              key={step}
              type="button"
              autoFocus
              onClick={() => (last ? close() : setStep(step + 1))}
              className="h-9 rounded-lg bg-accent px-4 text-sm font-semibold text-bg"
            >
              {last ? "Get started" : step === 0 ? "Show me around" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TourButton() {
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="font-medium text-accent hover:underline"
    >
      Take the quick tour
    </button>
  );
}
