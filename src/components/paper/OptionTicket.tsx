"use client";

import { useState } from "react";
import { fmtMoney, fmtPrice, fmtSignedMoney, tone } from "@/lib/format";
import { useNow } from "@/lib/now";
import {
  CONTRACT_SIZE,
  fmtExpiry,
  optionFillPrice,
  optionLabel,
  parseOptionSymbol,
  type PaperAccount,
  type Position,
  type Side,
} from "@/lib/paper-shared";
import type { Quote } from "@/lib/types";
import { Help } from "../Help";
import { ErrorNote } from "../ui";
import { Seg, inputCls, type Act } from "./ui";

export function OptionTicket({
  account,
  contract,
  quote,
  position,
  act,
  onNotice,
  onBack,
}: {
  account: PaperAccount;
  contract: string;
  quote: Quote | undefined;
  position: Position | undefined;
  act: Act;
  onNotice: (text: string) => void;
  onBack: () => void;
}) {
  const { settings } = account;
  const opt = parseOptionSymbol(contract);
  const held = position?.qty ?? 0;
  const [side, setSide] = useState<Side>("buy");
  const [type, setType] = useState<"market" | "limit">("market");
  const [qty, setQty] = useState("1");
  const [limit, setLimit] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = useNow();

  if (!opt) return <ErrorNote>That isn&apos;t a valid option contract.</ErrorNote>;

  const market = optionFillPrice(quote, side);
  const typed = Number(limit);
  const price = type === "market" ? market : typed > 0 ? typed : market;
  const n = Math.floor(Number(qty));
  const contracts = n > 0 ? n : 0;
  const total = price != null ? contracts * price * CONTRACT_SIZE : 0;
  const buy = side === "buy";
  const maxBuy = market ? Math.max(0, Math.floor((account.cash - settings.commission) / (market * CONTRACT_SIZE))) : 0;
  const max = buy ? maxBuy : held;
  const breakEven = price != null ? (opt.type === "call" ? opt.strike + price : opt.strike - price) : null;
  const pnl = !buy && position && price != null ? (price - position.avgPrice) * contracts * CONTRACT_SIZE : null;
  const days = now ? Math.ceil((opt.expiry * 1000 + 21 * 3600_000 - now) / 86400_000) : null;
  const canSend = !busy && contracts > 0 && price != null && (type === "market" || typed > 0) && (buy || held > 0);

  async function send() {
    setBusy(true);
    setError(null);
    const res = await act({
      action: "order",
      symbol: contract,
      side,
      type,
      qty: contracts,
      limitPrice: type === "limit" ? typed : undefined,
    });
    setBusy(false);
    setConfirming(false);
    if (!res.ok) return setError(res.error);
    const o = res.order;
    onNotice(
      o?.status === "filled"
        ? `${buy ? "Bought" : "Sold"} ${o.qty} ${optionLabel(opt!)} at ${fmtPrice(o.fillPrice, "USD")}`
        : `Limit order placed for ${contracts} ${optionLabel(opt!)}`,
    );
  }

  const row = "flex justify-between gap-3";
  return (
    <form
      className="space-y-4 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSend) return;
        if (settings.confirmOrders && !confirming) setConfirming(true);
        else void send();
      }}
    >
      <div>
        <button type="button" onClick={onBack} className="text-xs font-medium text-accent hover:underline">
          ← Trade {opt.underlying} shares instead
        </button>
        <div className="mt-2 flex items-center gap-2">
          <span
            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
              opt.type === "call" ? "bg-up/12 text-up" : "bg-down/12 text-down"
            }`}
          >
            {opt.type}
          </span>
          <span className="text-sm font-semibold">
            {opt.underlying} ${opt.strike.toLocaleString("en-US")}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted">
          Expires {fmtExpiry(opt.expiry, true)}
          {days != null && ` · ${days <= 0 ? "today" : days === 1 ? "1 day left" : `${days} days left`}`}
        </p>
      </div>

      <dl className="num grid grid-cols-3 gap-2 text-center text-xs">
        {(
          [
            ["Bid", quote?.bid, "What buyers are offering right now. Selling fills at this price."],
            ["Ask", quote?.ask, "What sellers are asking right now. Buying fills at this price."],
            ["Last", quote?.price, "The most recent trade in this contract."],
          ] as const
        ).map(([label, v, help]) => (
          <div key={label} className="rounded-lg border border-line py-2">
            <dt className="text-muted">
              {label}
              <Help label={`About ${label}`}>{help}</Help>
            </dt>
            <dd className="mt-0.5 text-sm font-semibold">{v && v > 0 ? v.toFixed(2) : "—"}</dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-2 gap-1 rounded-lg bg-raised p-1">
        {(["buy", "sell"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={side === s}
            disabled={s === "sell" && held <= 0}
            title={s === "sell" && held <= 0 ? "You don't hold this contract" : undefined}
            onClick={() => {
              setSide(s);
              setConfirming(false);
              setError(null);
              if (s === "sell") setQty(String(held));
            }}
            className={`rounded-md py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              side === s ? (s === "buy" ? "bg-up text-bg" : "bg-down text-white") : "text-muted hover:text-ink"
            }`}
          >
            {s === "buy" ? "Buy to open" : "Sell to close"}
          </button>
        ))}
      </div>

      <div>
        <Seg
          value={type}
          onChange={(t) => {
            setType(t);
            setConfirming(false);
            if (t === "limit" && !limit && market != null) setLimit(market.toFixed(2));
          }}
          options={[
            { value: "market", label: "Market" },
            { value: "limit", label: "Limit" },
          ]}
        />
        <p className="mt-1.5 text-xs text-faint">
          {type === "market"
            ? `Fills now at the ${buy ? "ask" : "bid"}.`
            : `Waits until the ${buy ? "ask drops to" : "bid rises to"} your price.`}
          <Help label="About option order types">
            Option prices have a gap between bid and ask. A <b>market</b> order pays that gap to
            trade immediately. A <b>limit</b> order names your price and waits; it may never fill.
            Waiting option orders are only checked while you have the site open.
          </Help>
        </p>
      </div>

      {type === "limit" && (
        <label className="block">
          <span className="mb-1.5 block text-xs text-muted">Limit price (per share)</span>
          <input
            className={inputCls}
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
          />
        </label>
      )}

      <div>
        <span className="mb-1.5 block text-xs text-muted">
          Contracts
          <Help label="About contracts">
            Options trade in contracts, each covering {CONTRACT_SIZE} shares. A contract quoted at
            $2.50 costs $250.
          </Help>
        </span>
        <input
          className={inputCls}
          type="number"
          inputMode="numeric"
          min="1"
          step="1"
          value={qty}
          onChange={(e) => {
            setQty(e.target.value);
            setConfirming(false);
            setError(null);
          }}
          aria-label="Number of contracts"
        />
        <div className="mt-1.5 grid grid-cols-4 gap-1">
          {[1, 5, 10, max].map((v, i) => (
            <button
              key={i}
              type="button"
              disabled={v <= 0 || v > max}
              onClick={() => setQty(String(v))}
              className="rounded-md border border-line py-1 text-xs font-medium text-muted hover:border-faint hover:text-ink disabled:opacity-40"
            >
              {i === 3 ? "Max" : v}
            </button>
          ))}
        </div>
      </div>

      <dl className="num space-y-1.5 text-xs">
        <div className={row}>
          <dt className="text-muted">
            {buy ? "Total cost" : "Total proceeds"}
            <Help label="About the total">
              Contracts × {CONTRACT_SIZE} shares × the price per share
              {settings.commission > 0 ? ", plus your commission" : ""}. Options are paid for in full
              from cash; leverage doesn&apos;t apply.
            </Help>
          </dt>
          <dd className="font-medium">{contracts > 0 && price != null ? fmtMoney(total) : "—"}</dd>
        </div>
        {buy ? (
          <>
            <div className={row}>
              <dt className="text-muted">
                Break-even at expiry
                <Help label="About break-even">
                  Where {opt.underlying} needs to be at expiry for this trade to pay back exactly what
                  it cost: the strike {opt.type === "call" ? "plus" : "minus"} the price you pay. Beyond
                  it you profit; short of it you lose some or all of the cost.
                </Help>
              </dt>
              <dd>{breakEven != null ? fmtPrice(breakEven, "USD") : "—"}</dd>
            </div>
            <div className={row}>
              <dt className="text-muted">
                Most you can lose
                <Help label="About maximum loss">
                  When you buy an option, your loss is capped at what you paid. If the contract expires
                  out of the money, it is worth nothing and you lose the whole amount.
                </Help>
              </dt>
              <dd className="text-down">{contracts > 0 && price != null ? fmtMoney(total + settings.commission) : "—"}</dd>
            </div>
            <div className={row}>
              <dt className="text-muted">Cash available</dt>
              <dd>{fmtMoney(Math.max(0, account.cash))}</dd>
            </div>
          </>
        ) : (
          <div className={row}>
            <dt className="text-muted">Profit / loss on this sale</dt>
            <dd className={tone(pnl)}>{pnl != null && contracts > 0 ? fmtSignedMoney(pnl) : "—"}</dd>
          </div>
        )}
        {held > 0 && (
          <div className={row}>
            <dt className="text-muted">You hold</dt>
            <dd>
              {held} contract{held === 1 ? "" : "s"} at {position?.avgPrice.toFixed(2)}
            </dd>
          </div>
        )}
      </dl>

      {error && (
        <p role="alert" className="rounded-lg bg-down/12 px-3 py-2 text-xs leading-relaxed text-down">
          {error}
        </p>
      )}

      {confirming ? (
        <div className="space-y-2 rounded-lg border border-accent/40 bg-accent/8 p-3">
          <p className="text-sm font-medium">
            {buy ? "Buy" : "Sell"} {contracts} × {optionLabel(opt)}?
          </p>
          <p className="num text-xs text-muted">
            {type === "market" ? "At market" : `Limit ${fmtPrice(typed, "USD")}`} · about {fmtMoney(total)}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="h-9 rounded-lg border border-line text-sm font-medium hover:border-faint"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`h-9 rounded-lg text-sm font-semibold disabled:opacity-50 ${buy ? "bg-up text-bg" : "bg-down text-white"}`}
            >
              {busy ? "Sending…" : "Confirm"}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="submit"
          disabled={!canSend}
          className={`h-10 w-full rounded-lg text-sm font-semibold transition-opacity disabled:opacity-40 ${
            buy ? "bg-up text-bg" : "bg-down text-white"
          }`}
        >
          {busy ? "Sending…" : buy ? "Buy to open" : "Sell to close"}
        </button>
      )}
      <p className="text-xs leading-relaxed text-faint">
        Buying calls and puts only: selling options you don&apos;t own isn&apos;t supported. Contracts
        held to expiry are settled in cash automatically.
      </p>
    </form>
  );
}
