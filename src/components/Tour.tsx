"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { APP_NAME } from "@/lib/config";

/* A guided demo. It moves through the real pages, spotlights each feature and
   operates a few of them (typing a search, switching the chart) so a new
   visitor sees how things work. It opens once for new visitors and can be
   replayed from the footer; "seen" is remembered per browser. */

const SEEN_KEY = "st.tourSeen.v2";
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

/* ------------------------------------------------------- demo helpers */

type Later = (ms: number, fn: () => void) => void;

/** Set a React-controlled input's value so its onChange handler fires. */
function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/** Type text into the search box inside `el`, one character at a time. */
function typeDemo(el: HTMLElement, text: string, later: Later) {
  const input = el.querySelector("input");
  if (!input) return;
  for (let i = 1; i <= text.length; i++) {
    later(250 + i * 110, () => setInputValue(input, text.slice(0, i)));
  }
  return () => setInputValue(input, "");
}

function clickButton(scope: HTMLElement, label: string) {
  for (const b of scope.querySelectorAll("button")) {
    if (b.textContent?.trim() === label) {
      b.click();
      return;
    }
  }
}

/* --------------------------------------------------------------- steps */

interface Step {
  title: string;
  body: string;
  /** Page this step lives on; the tour navigates there when needed. */
  route?: string;
  /** `data-tour` name of the element to spotlight. Omit for a centred card. */
  target?: string;
  /** Optional live demo, run once the target is on screen. May return an undo. */
  run?: (el: HTMLElement, later: Later) => void | (() => void);
}

const STEPS: Step[] = [
  {
    title: `Welcome to ${APP_NAME}`,
    body: "Follow the stock market and the companies you care about. This quick demo walks through the site and shows each feature in action — it takes about a minute.",
  },
  {
    route: "/",
    target: "indices",
    title: "The market at a glance",
    body: "These cards track the major indices, oil, gold and Bitcoin. Green is up today, red is down, and each mini-chart shows the day so far. Click any card for the full picture.",
  },
  {
    route: "/",
    target: "watchlist",
    title: "Your watchlist",
    body: "The stocks you follow, with live prices that refresh every few seconds and flash when they move. Click a row to open that stock, or use the × at the end of a row to remove it.",
  },
  {
    route: "/",
    target: "watch-add",
    title: "Add a stock to follow",
    body: "Watch: typing a company name or ticker here brings up matches. Pick one and it joins your watchlist straight away.",
    run: (el, later) => typeDemo(el, "Costco", later),
  },
  {
    route: "/",
    target: "movers",
    title: "Today's biggest movers",
    body: "See which stocks are up the most, down the most, or trading the heaviest today. The tabs switch between the three lists — watch them change.",
    run: (el, later) => {
      later(1400, () => clickButton(el, "Losers"));
      later(3000, () => clickButton(el, "Most active"));
      return () => clickButton(el, "Gainers");
    },
  },
  {
    route: "/",
    target: "search",
    title: "Look up anything",
    body: "The search bar is on every page. It finds stocks, funds, indices and crypto by name or ticker. Let's look up Apple and open its page next.",
    run: (el, later) => typeDemo(el, "Apple", later),
  },
  {
    route: "/quote/AAPL",
    target: "price",
    title: "A stock's page",
    body: "The current price and today's change sit at the top, updating live. Outside trading hours you also see the pre-market or after-hours price underneath.",
  },
  {
    route: "/quote/AAPL",
    target: "chart",
    title: "Interactive chart",
    body: "Pick any period from one day to all-time, and switch between a line and candlesticks. Watch: it's changing to one year, then to candles. Hover or touch the chart to read exact prices.",
    run: (el, later) => {
      later(1300, () => clickButton(el, "1Y"));
      later(3000, () => clickButton(el, "Candles"));
      return () => {
        clickButton(el, "Line");
        clickButton(el, "1D");
      };
    },
  },
  {
    route: "/quote/AAPL",
    target: "stats",
    title: "Key statistics",
    body: "The numbers investors check most: the day's and year's price range, volume, market value, P/E ratio, dividend yield and the next earnings date.",
  },
  {
    route: "/quote/AAPL",
    target: "watch-actions",
    title: "Follow it or own it",
    body: "“Watch” adds this stock to your watchlist. “Add holding” takes you to your portfolio to record shares you own.",
  },
  {
    route: "/portfolio",
    target: "add-holding",
    title: "Your portfolio",
    body: "Record what you own here: pick a stock, enter how many shares and what you paid per share. Leave the cost blank to use today's price.",
  },
  {
    route: "/portfolio",
    target: "summary",
    title: "See how you're doing",
    body: "These totals update with live prices: what your holdings are worth, how much they moved today, and your overall gain or loss since you bought.",
  },
  {
    route: "/paper",
    title: "Paper trading",
    body: "Practise trading with simulated money at real prices. Choose a starting balance, then buy and sell with market, limit and stop orders, attach a take-profit or stop-loss, and track every position, order and trade. It's private to your account and never touches real money.",
  },
  {
    title: "That's the tour",
    body: "Your watchlist and portfolio are saved to your account, so they follow you to any device you log in on. You can replay this demo any time from the link at the bottom of every page.",
  },
];

/* ------------------------------------------------------------ component */

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
  vw: number;
  vh: number;
}

const PAD = 8;
const CARD_GAP = 14; // space between the spotlight and the card

function measure(el: HTMLElement): Box {
  let { top, left, right, bottom } = el.getBoundingClientRect();
  // Include an open search dropdown so its results are lit as well.
  const list = el.querySelector('[role="listbox"]');
  if (list) {
    const r = list.getBoundingClientRect();
    top = Math.min(top, r.top);
    left = Math.min(left, r.left);
    right = Math.max(right, r.right);
    bottom = Math.max(bottom, r.bottom);
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const t = Math.max(top - PAD, 4);
  const l = Math.max(left - PAD, 4);
  const b = Math.min(bottom + PAD, vh - 4);
  const r = Math.min(right + PAD, vw - 4);
  return {
    top: Math.round(t),
    left: Math.round(l),
    width: Math.round(Math.max(0, r - l)),
    height: Math.round(Math.max(0, b - t)),
    vw,
    vh,
  };
}

export function Tour() {
  const visible = useSyncExternalStore(subscribe, isOpen, () => false);
  const pathname = usePathname();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [status, setStatus] = useState<"finding" | "ready" | "missing">("ready");
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(220);

  const go = useCallback((n: number) => {
    setStep(n);
    setBox(null);
    setStatus(STEPS[n].target ? "finding" : "ready");
  }, []);

  const close = useCallback(
    (finished: boolean) => {
      setOpen(false);
      go(0);
      if (finished && pathname !== "/") router.push("/");
    },
    [go, pathname, router],
  );

  const next = useCallback(() => {
    if (step === STEPS.length - 1) close(true);
    else go(step + 1);
  }, [step, go, close]);

  const back = useCallback(() => {
    if (step > 0) go(step - 1);
  }, [step, go]);

  // Go to the step's page, find its target, keep the spotlight on it and run
  // the step's live demo.
  useEffect(() => {
    if (!visible) return;
    const s = STEPS[step];
    if (s.route && pathname !== s.route) {
      router.push(s.route);
      return;
    }
    if (!s.target) return;

    let cancelled = false;
    let raf = 0;
    let undo: void | (() => void);
    const timers: number[] = [];
    const later: Later = (ms, fn) => {
      timers.push(
        window.setTimeout(() => {
          if (!cancelled) fn();
        }, ms),
      );
    };
    const started = performance.now();
    let el: HTMLElement | null = null;
    let last = "";

    const tick = () => {
      if (cancelled) return;
      if (!el) {
        el = document.querySelector<HTMLElement>(`[data-tour="${s.target}"]`);
        if (el) {
          const found = el;
          // Tall targets go to the top of the screen so the card fits beneath.
          const tall = found.getBoundingClientRect().height > window.innerHeight * 0.45;
          found.scrollIntoView({ block: tall ? "start" : "center", behavior: "smooth" });
          later(500, () => {
            setStatus("ready");
            undo = s.run?.(found, later);
          });
        } else if (performance.now() - started > 6000) {
          setStatus("missing");
          return;
        }
      }
      if (el) {
        const b = measure(el);
        const key = `${b.top},${b.left},${b.width},${b.height},${b.vw},${b.vh}`;
        if (key !== last) {
          last = key;
          setBox(b);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      timers.forEach((t) => window.clearTimeout(t));
      undo?.();
    };
  }, [visible, step, pathname, router]);

  // Track the card's real height so it is never placed where it won't fit.
  const cardShown = visible && (!STEPS[step].target || status !== "finding");
  useEffect(() => {
    const el = cardRef.current;
    if (!cardShown || !el) return;
    const ro = new ResizeObserver(() => setCardH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [cardShown, step]);

  // Keyboard: arrows / Enter to move, Escape to leave.
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(false);
      else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, close, next, back]);

  if (!visible) return null;

  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  const spot = s.target && status === "ready" && box && box.width > 0 ? box : null;
  const centred = !s.target || status === "missing";
  const showCard = centred || spot != null;

  // Place the card below the spotlight, else above it, else pinned inside it.
  let cardStyle: React.CSSProperties = {};
  let arrow: { side: "top" | "bottom" | "left"; x: number } | null = null;
  if (spot) {
    const w = Math.min(360, spot.vw - 24);
    const left = Math.min(Math.max(spot.left + spot.width / 2 - w / 2, 12), spot.vw - w - 12);
    const ax = Math.min(Math.max(spot.left + spot.width / 2 - left, 24), w - 24);
    const need = cardH + CARD_GAP + 12;
    const below = spot.vh - (spot.top + spot.height);
    if (below >= need) {
      cardStyle = { top: spot.top + spot.height + CARD_GAP, left, width: w };
      arrow = { side: "top", x: ax };
    } else if (spot.top >= need) {
      cardStyle = { bottom: spot.vh - spot.top + CARD_GAP, left, width: w };
      arrow = { side: "bottom", x: ax };
    } else if (spot.vw - (spot.left + spot.width) >= w + 28) {
      // Tall target: sit beside it, level with its upper part.
      cardStyle = { top: Math.max(spot.top + 24, 72), left: spot.left + spot.width + 14, width: w };
      arrow = { side: "left", x: 28 };
    } else {
      cardStyle = { bottom: 20, left, width: w };
    }
  }

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {/* Blocks clicks on the page while the demo is running. */}
      <div className={`absolute inset-0 transition-colors duration-300 ${spot ? "" : "bg-[#04060a]/70"}`} />

      {spot && (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-xl ring-2 ring-accent transition-[top,left,width,height] duration-200 ease-out"
          style={{
            top: spot.top,
            left: spot.left,
            width: spot.width,
            height: spot.height,
            boxShadow: "0 0 0 9999px rgba(4, 6, 10, 0.72), 0 0 24px 2px rgba(91, 157, 255, 0.45)",
          }}
        />
      )}

      {showCard && (
        <div
          key={step}
          ref={cardRef}
          style={centred ? undefined : cardStyle}
          className={`absolute rounded-2xl border border-line bg-raised p-5 shadow-2xl shadow-black/70 ${
            centred
              ? "left-1/2 top-1/2 w-[min(26rem,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2"
              : ""
          }`}
        >
          {arrow && (
            <span
              aria-hidden
              className={`absolute size-3 rotate-45 border-line bg-raised ${
                arrow.side === "top"
                  ? "-top-1.5 border-l border-t"
                  : arrow.side === "bottom"
                    ? "-bottom-1.5 border-b border-r"
                    : "-left-1.5 border-b border-l"
              }`}
              style={arrow.side === "left" ? { top: arrow.x - 6 } : { left: arrow.x - 6 }}
            />
          )}
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-accent">
              {step === 0 ? "Guided demo" : last ? "All done" : `${step} of ${STEPS.length - 2}`}
            </span>
            {!last && (
              <button
                type="button"
                onClick={() => close(false)}
                className="rounded px-1.5 py-0.5 text-xs text-muted hover:bg-line hover:text-ink"
              >
                Skip
              </button>
            )}
          </div>
          <h2 id="tour-title" className="mt-2 text-base font-semibold tracking-tight">
            {s.title}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.body}</p>
          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-line" aria-hidden>
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${(step / (STEPS.length - 1)) * 100}%` }}
              />
            </div>
            <div className="flex shrink-0 gap-2">
              {step > 0 && !last && (
                <button
                  type="button"
                  onClick={back}
                  className="h-8 rounded-lg border border-line px-3 text-sm font-medium hover:border-faint"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={next}
                className="h-8 rounded-lg bg-accent px-3.5 text-sm font-semibold text-bg"
              >
                {last ? "Start exploring" : step === 0 ? "Start the demo" : "Next"}
              </button>
            </div>
          </div>
        </div>
      )}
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
      Take the guided demo
    </button>
  );
}
