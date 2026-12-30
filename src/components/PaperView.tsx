"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useRef, useState } from "react";
import { useSWRConfig } from "swr";
import { usePaper, useQuotes } from "@/lib/hooks";
import { fmtMoney, fmtPct, fmtPrice, fmtSigned, fmtSignedMoney, quoteHref, tone } from "@/lib/format";
import {
  optionLabel,
  orderLabel,
  parseOptionSymbol,
  summarize,
  tradePrice,
  untradableReason,
  type Order,
  type PaperAccount,
} from "@/lib/paper-shared";
import { usePrefs } from "@/lib/prefs";
import { Help } from "./Help";
import { PriceChart, type ChartLine } from "./PriceChart";
import { SymbolSearch } from "./SymbolSearch";
import { ErrorNote, Flash, Panel, Skeleton } from "./ui";
import { OptionChain } from "./paper/OptionChain";
import { OptionTicket } from "./paper/OptionTicket";
import { Performance } from "./paper/Performance";
import { BALANCE_PRESETS, RuleFields, SettingsDialog } from "./paper/Settings";
import { OrderHistory, Positions, TradeLog, WorkingOrders } from "./paper/Tables";
import { Ticket } from "./paper/Ticket";
import { Seg, inputCls, type Act } from "./paper/ui";

const SYMBOL = /^[A-Z0-9.\-^=]{1,20}$/;

/** Send an action to the paper trading API and refresh the cached account with the result. */
function usePaperActions(): Act {
  const { mutate } = useSWRConfig();
  return useCallback<Act>(
    async (payload) => {
      try {
        const res = await fetch("/api/paper", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const body = (await res.json().catch(() => null)) as
          | { account?: PaperAccount; order?: Order; error?: string }
          | null;
        if (!res.ok || !body?.account) {
          // A rejected order may still have changed the account (e.g. logged the rejection).
          void mutate("/api/paper");
          return { ok: false, error: body?.error ?? "Something went wrong. Please try again." };
        }
        await mutate("/api/paper", { account: body.account }, { revalidate: false });
        return { ok: true, order: body.order };
      } catch {
        return { ok: false, error: "Couldn't reach the server. Check your connection." };
      }
    },
    [mutate],
  );
}

/* ---------------------------------------------------------------- setup */

function Setup({ act }: { act: Act }) {
  const [balance, setBalance] = useState("100000");
  const [commission, setCommission] = useState("0");
  const [leverage, setLeverage] = useState<1 | 2>(1);
  const [allowShort, setAllowShort] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="mx-auto max-w-xl">
      <Panel>
        <form
          className="p-6"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            const res = await act({
              action: "setup",
              startingCash: Number(balance),
              commission: Number(commission) || 0,
              leverage,
              allowShort,
            });
            setBusy(false);
            if (!res.ok) setError(res.error);
          }}
        >
          <span className="rounded bg-accent/12 px-2 py-1 text-xs font-semibold uppercase tracking-wider text-accent">
            Simulated money
          </span>
          <h1 className="mt-3 text-xl font-semibold tracking-tight">Set up your paper trading account</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            Practise buying and selling at real market prices without risking anything. Your account,
            trades and history are private to you. You can change these choices or start over later.
          </p>

          <h2 className="mt-6 text-sm font-semibold">Starting balance</h2>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {BALANCE_PRESETS.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBalance(String(b))}
                className={`num rounded-lg border py-2.5 text-sm font-semibold ${
                  Number(balance) === b
                    ? "border-accent bg-accent/12 text-accent"
                    : "border-line text-ink hover:border-faint"
                }`}
              >
                {fmtMoney(b).replace(".00", "")}
              </button>
            ))}
          </div>
          <label className="mt-3 block">
            <span className="mb-1.5 block text-xs text-muted">Or enter your own amount</span>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-faint">$</span>
              <input
                className={`${inputCls} pl-6`}
                type="number"
                inputMode="decimal"
                min="100"
                max="100000000"
                step="any"
                required
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
              />
            </div>
          </label>

          <h2 className="mt-6 text-sm font-semibold">Rules</h2>
          <div className="mt-3">
            <RuleFields
              commission={commission}
              setCommission={setCommission}
              leverage={leverage}
              setLeverage={setLeverage}
              allowShort={allowShort}
              setAllowShort={setAllowShort}
            />
          </div>

          {error && (
            <p role="alert" className="mt-4 rounded-lg bg-down/12 px-3 py-2 text-sm text-down">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="mt-6 h-10 w-full rounded-lg bg-accent text-sm font-semibold text-bg disabled:opacity-50"
          >
            {busy ? "Creating…" : "Start paper trading"}
          </button>
        </form>
      </Panel>
    </div>
  );
}

/* ----------------------------------------------------------------- desk */

function SummaryCard({
  label,
  hint,
  children,
  sub,
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
  sub?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-line bg-panel px-3.5 py-3">
      <div className="text-xs text-muted">
        {label}
        <Help label={`About ${label}`}>{hint}</Help>
      </div>
      <div className="num mt-0.5 truncate text-base font-semibold tracking-tight sm:text-lg">{children}</div>
      {sub && <div className="num text-xs">{sub}</div>}
    </div>
  );
}

type Tab = "positions" | "orders" | "history" | "trades" | "performance";

function Desk({ account, act, initialSymbol }: { account: PaperAccount; act: Act; initialSymbol: string }) {
  const [symbol, setSymbol] = useState(initialSymbol || account.positions[0]?.symbol || "AAPL");
  const [tab, setTab] = useState<Tab>("positions");
  // The left panel shows either the price chart or the option chain for the symbol.
  const [panel, setPanel] = useState<"chart" | "options">("chart");
  const [expiry, setExpiry] = useState<number | null>(null);
  /** The option contract loaded into the ticket, if any. */
  const [contract, setContract] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  const prefs = usePrefs();

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4500);
  }, []);

  // Wrap actions so a row can show it is busy.
  const rowAct = useCallback<Act>(
    async (payload) => {
      setBusyId(typeof payload.symbol === "string" ? payload.symbol : null);
      const res = await act(payload);
      setBusyId(null);
      return res;
    },
    [act],
  );

  const working = account.orders.filter((o) => o.status === "working");
  const symbols = useMemo(
    () => [...new Set([symbol, ...(contract ? [contract] : []), ...account.positions.map((p) => p.symbol), ...account.orders.filter((o) => o.status === "working").map((o) => o.symbol)])],
    [symbol, contract, account.positions, account.orders],
  );
  const { quotes } = useQuotes(symbols);
  const quote = quotes[symbol];
  const px = tradePrice(quote);
  const summary = summarize(account, (s) => tradePrice(quotes[s]), quotes);
  const position = account.positions.find((p) => p.symbol === symbol);

  // Mark this symbol's position and waiting orders on the chart.
  const lineKey = JSON.stringify([
    position && [position.qty, position.avgPrice],
    working.filter((o) => o.symbol === symbol).map((o) => [o.id, o.limitPrice ?? o.stopPrice]),
  ]);
  const lines = useMemo<ChartLine[]>(() => {
    const out: ChartLine[] = [];
    const pos = account.positions.find((p) => p.symbol === symbol);
    if (pos) {
      out.push({ price: pos.avgPrice, color: "#5b9dff", title: `${pos.qty > 0 ? "Long" : "Short"} ${Math.abs(pos.qty)}` });
    }
    for (const o of account.orders) {
      if (o.status !== "working" || o.symbol !== symbol) continue;
      const at = o.limitPrice ?? o.stopPrice;
      if (at == null) continue;
      out.push({
        price: at,
        color: o.role === "tp" ? "#1fc77e" : o.role === "sl" ? "#f2545b" : "#f5b74f",
        title: `${orderLabel(o)} ${o.side} ${o.qty}`,
      });
    }
    return out;
    // lineKey captures everything above that can change what is drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineKey, symbol]);

  const changeSymbol = (s: string) => {
    setSymbol(s);
    setContract(null);
    setExpiry(null);
  };
  // Bring a position's or order's instrument into the ticket.
  const select = (x: { symbol: string; opt?: { underlying: string; expiry: number } }) => {
    if (x.opt) {
      setSymbol(x.opt.underlying);
      setContract(x.symbol);
      setExpiry(x.opt.expiry);
      setPanel("options");
    } else {
      changeSymbol(x.symbol);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const contractInfo = contract ? parseOptionSymbol(contract) : null;

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: "positions", label: "Positions", count: account.positions.length },
    { key: "orders", label: "Orders", count: working.length },
    { key: "history", label: "Order history" },
    { key: "trades", label: "Trades" },
    { key: "performance", label: "Performance" },
  ];
  const blocked = quote ? untradableReason(quote) : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Paper Trading</h1>
          <span className="rounded bg-accent/12 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-accent">
            Simulated money
          </span>
        </div>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="flex h-9 items-center gap-2 rounded-lg border border-line bg-raised px-3 text-sm font-medium hover:border-faint"
        >
          <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
            <circle cx="10" cy="10" r="2.6" />
            <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" strokeLinecap="round" />
          </svg>
          Settings &amp; reset
        </button>
      </div>

      {prefs.paperSummary && (
      <div data-tour="paper-summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <SummaryCard label="Account value" hint="What your whole account is worth right now: your cash plus the current value of everything you hold.">
          <Flash value={summary.equity}>{fmtMoney(summary.equity)}</Flash>
        </SummaryCard>
        <SummaryCard label="Buying power" hint="How much more you could put into new positions right now. It shrinks as you buy and grows as you sell. With 2× leverage it can be up to twice your account value.">
          {fmtMoney(summary.buyingPower)}
        </SummaryCard>
        <SummaryCard label="Cash" hint="Money that isn't in positions. Selling short adds cash now, but you owe it back when you buy the shares back to close.">
          {fmtMoney(summary.cash)}
        </SummaryCard>
        <SummaryCard label="Day P&L" hint="Profit and loss so far today: today's price moves on what you hold, plus anything you closed today.">
          <span className={tone(summary.dayPnl)}>{fmtSignedMoney(summary.dayPnl)}</span>
        </SummaryCard>
        <SummaryCard label="Open P&L" hint="Profit or loss on positions you still hold, also called unrealized P&L. It keeps changing with the price and only becomes final when you close.">
          <span className={tone(summary.unrealized)}>{fmtSignedMoney(summary.unrealized)}</span>
        </SummaryCard>
        <SummaryCard
          label="Total return"
          hint="How much your account value has changed since you started or last reset, in dollars and as a percentage."
          sub={<span className={tone(summary.totalReturn)}>{fmtPct(summary.totalReturnPct)}</span>}
        >
          <span className={tone(summary.totalReturn)}>{fmtSignedMoney(summary.totalReturn)}</span>
        </SummaryCard>
      </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <Panel className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-semibold">{symbol}</span>
                <Link href={quoteHref(symbol)} className="truncate text-sm text-muted hover:text-accent">
                  {quote?.name ?? ""} ↗
                </Link>
              </div>
              {quote ? (
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                  <Flash value={px} className="text-2xl font-semibold tracking-tight">
                    {fmtPrice(px)}
                  </Flash>
                  <span className={`num text-sm font-medium ${tone(quote.change)}`}>
                    {fmtSigned(quote.change)} ({fmtPct(quote.changePct)})
                  </span>
                  {quote.extLabel && <span className="text-xs text-faint">{quote.extLabel}</span>}
                </div>
              ) : (
                <Skeleton className="mt-1.5 h-7 w-40" />
              )}
            </div>
            <SymbolSearch
              className="w-full sm:w-64"
              placeholder="Change symbol…"
              onSelect={(r) => changeSymbol(r.symbol)}
            />
          </div>
          <div className="flex items-center gap-2 border-b border-line px-4 py-2">
            <Seg
              size="sm"
              value={panel}
              onChange={setPanel}
              options={[
                { value: "chart", label: "Chart" },
                { value: "options", label: "Options chain" },
              ]}
            />
            <Help label="About options">
              Options are contracts that let you bet on a stock rising (calls) or falling (puts) by a
              certain date, for a fraction of the share price. Open the options chain to see every
              contract for {symbol} and pick one to trade.
            </Help>
          </div>
          {panel === "options" && (
            <OptionChain
              symbol={symbol}
              expiry={expiry}
              onExpiry={setExpiry}
              selected={contract}
              onPick={(c) => {
                setContract(c.symbol);
                // On narrow screens the ticket sits below the chain: bring it into view.
                if (window.innerWidth < 1024) {
                  window.setTimeout(
                    () => document.querySelector('[data-tour="paper-trade"]')?.scrollIntoView({ behavior: "smooth", block: "start" }),
                    50,
                  );
                }
              }}
            />
          )}
          {panel === "chart" && prefs.paperChart && (
            <PriceChart
              symbol={symbol}
              livePrice={quote?.price ?? null}
              live={quote?.marketState === "REGULAR"}
              lines={prefs.paperLines ? lines : undefined}
            />
          )}
        </Panel>

        <Panel
          title={contractInfo ? `Trade ${optionLabel(contractInfo)}` : `Trade ${symbol}`}
          className="self-start lg:sticky lg:top-20"
          tour="paper-trade"
        >
          {contract && contractInfo ? (
            <OptionTicket
              key={contract}
              account={account}
              contract={contract}
              quote={quotes[contract]}
              position={account.positions.find((p) => p.symbol === contract)}
              act={act}
              onNotice={showNotice}
              onBack={() => setContract(null)}
            />
          ) : blocked && quote ? (
            <ErrorNote>{blocked} Search for a stock, ETF or crypto to trade.</ErrorNote>
          ) : (
            <Ticket
              key={symbol}
              account={account}
              summary={summary}
              symbol={symbol}
              quote={quote}
              position={position}
              act={act}
              onNotice={showNotice}
            />
          )}
        </Panel>
      </div>

      <Panel>
        <div className="flex gap-1 overflow-x-auto border-b border-line px-2 [scrollbar-width:none]" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium ${
                tab === t.key ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {t.label}
              {t.count != null && t.count > 0 && (
                <span className="num ml-1.5 rounded bg-raised px-1.5 py-0.5 text-xs text-muted">{t.count}</span>
              )}
            </button>
          ))}
        </div>
        {tab === "positions" && (
          <Positions account={account} quotes={quotes} onSelect={select} act={rowAct} onNotice={showNotice} busyId={busyId} />
        )}
        {tab === "orders" && (
          <WorkingOrders account={account} quotes={quotes} onSelect={select} act={act} onNotice={showNotice} />
        )}
        {tab === "history" && <OrderHistory account={account} />}
        {tab === "trades" && <TradeLog account={account} />}
        {tab === "performance" && <Performance account={account} summary={summary} />}
      </Panel>

      <p className="text-xs leading-relaxed text-faint">
        Paper trading uses simulated money and the site&apos;s market data, which can be delayed. Orders
        fill at the latest available price, including outside market hours; real markets also have
        spreads, partial fills and slippage that are not simulated. Waiting orders are checked while
        the site is open and caught up from price history the next time you visit. Options are
        buy-to-open only, fill at the quoted bid or ask, and are settled in cash at expiry rather than
        exercised into shares.
      </p>

      {settingsOpen && (
        <SettingsDialog account={account} act={act} onClose={() => setSettingsOpen(false)} onNotice={showNotice} />
      )}
      {notice && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg border border-line bg-raised px-4 py-2.5 text-sm font-medium shadow-2xl shadow-black/60"
        >
          {notice}
        </div>
      )}
    </div>
  );
}

export function PaperView() {
  const { data, error, isLoading } = usePaper();
  const act = usePaperActions();
  const param = (useSearchParams().get("symbol") ?? "").toUpperCase();
  const initialSymbol = SYMBOL.test(param) ? param : "";

  if (isLoading && !data) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (!data) {
    return (
      <Panel>
        <ErrorNote>{error?.message ?? "Couldn't load your paper account."} Retrying…</ErrorNote>
      </Panel>
    );
  }
  if (!data.account) return <Setup act={act} />;
  // Remount on reset so nothing from the previous account lingers.
  return <Desk key={data.account.createdAt} account={data.account} act={act} initialSymbol={initialSymbol} />;
}
