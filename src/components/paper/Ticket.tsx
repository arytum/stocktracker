"use client";

import { useState } from "react";
import { fmtMoney, fmtPrice, fmtSignedMoney, tone } from "@/lib/format";
import {
  tradePrice,
  untradableReason,
  type OrderType,
  type PaperAccount,
  type Position,
  type Side,
  type Summary,
} from "@/lib/paper-shared";
import type { Quote } from "@/lib/types";
import { Help } from "../Help";
import { Seg, fmtQty, inputCls, type Act } from "./ui";

const TYPE_HELP: Record<OrderType, string> = {
  market: "Fills right away at the current price.",
  limit: "Fills only at your price or better. Waits until the market gets there.",
  stop: "Becomes a market order once the price reaches your stop.",
};

function floorTo(n: number, decimals: number) {
  const f = 10 ** decimals;
  return Math.floor(n * f) / f;
}

export function Ticket({
  account,
  summary,
  symbol,
  quote,
  position,
  act,
  onNotice,
}: {
  account: PaperAccount;
  summary: Summary;
  symbol: string;
  quote: Quote | undefined;
  position: Position | undefined;
  act: Act;
  onNotice: (text: string) => void;
}) {
  const { settings } = account;
  const [side, setSide] = useState<Side>("buy");
  const [type, setType] = useState<OrderType>("market");
  const [mode, setMode] = useState(settings.qtyMode);
  const [amount, setAmount] = useState("");
  const [limit, setLimit] = useState("");
  const [stop, setStop] = useState("");
  const [tpOn, setTpOn] = useState(false);
  const [slOn, setSlOn] = useState(false);
  const [tp, setTp] = useState("");
  const [sl, setSl] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const px = tradePrice(quote);
  const blocked = quote ? untradableReason(quote) : null;
  const typed = type === "limit" ? Number(limit) : type === "stop" ? Number(stop) : NaN;
  const ref = type === "market" ? px : typed > 0 ? typed : px;
  const n = Number(amount);
  const crypto = quote?.quoteType === "CRYPTOCURRENCY";
  const qty = !(n > 0) || !ref ? 0 : mode === "shares" ? n : floorTo(n / ref, crypto ? 6 : 4);
  const cost = ref ? qty * ref : 0;

  // The most this account could trade on this side right now.
  const held = position?.qty ?? 0;
  const room = Math.max(0, summary.buyingPower - settings.commission);
  const maxQty = !ref
    ? 0
    : side === "buy"
      ? room / ref + (held < 0 ? -held : 0)
      : (held > 0 ? held : 0) + (settings.allowShort ? room / ref : 0);

  const setFraction = (f: number) => {
    if (!ref) return;
    const q = maxQty * f;
    if (mode === "shares") {
      const whole = Math.floor(q);
      setAmount(String(whole >= 1 && !crypto ? whole : floorTo(q, crypto ? 6 : 4)));
    } else {
      setAmount(String(floorTo(q * ref, 2)));
    }
    setError(null);
  };

  const changeType = (t: OrderType) => {
    setType(t);
    setError(null);
    setConfirming(false);
    if (px != null) {
      if (t === "limit" && !limit) setLimit(px.toFixed(2));
      if (t === "stop" && !stop) setStop((side === "buy" ? px * 1.01 : px * 0.99).toFixed(2));
    }
  };

  const tpNum = tpOn ? Number(tp) : NaN;
  const slNum = slOn ? Number(sl) : NaN;
  const dir = side === "buy" ? 1 : -1;
  const tpGain = tpNum > 0 && ref ? (tpNum - ref) * qty * dir : null;
  const slLoss = slNum > 0 && ref ? (slNum - ref) * qty * dir : null;

  const problem = blocked
    ? blocked
    : !(qty > 0)
      ? null
      : type !== "market" && !(typed > 0)
        ? `Enter a ${type} price.`
        : null;
  const canSend = !busy && !blocked && qty > 0 && (type === "market" || typed > 0);

  const describe = () =>
    `${side === "buy" ? "Buy" : "Sell"} ${fmtQty(qty)} ${symbol} ${
      type === "market" ? "at market" : `${type} at ${fmtPrice(typed, "USD")}`
    }`;

  async function send() {
    setBusy(true);
    setError(null);
    const res = await act({
      action: "order",
      symbol,
      side,
      type,
      qty,
      limitPrice: type === "limit" ? typed : undefined,
      stopPrice: type === "stop" ? typed : undefined,
      tp: tpOn && tp ? Number(tp) : undefined,
      sl: slOn && sl ? Number(sl) : undefined,
    });
    setBusy(false);
    setConfirming(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const o = res.order;
    onNotice(
      o?.status === "filled"
        ? `${side === "buy" ? "Bought" : "Sold"} ${fmtQty(o.qty)} ${symbol} at ${fmtPrice(o.fillPrice, "USD")}`
        : `${type === "limit" ? "Limit" : "Stop"} order placed for ${fmtQty(qty)} ${symbol}`,
    );
    setAmount("");
    setTpOn(false);
    setSlOn(false);
    setTp("");
    setSl("");
  }

  const buy = side === "buy";
  return (
    <form
      data-tour="paper-ticket"
      className="space-y-4 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSend) return;
        if (settings.confirmOrders && !confirming) setConfirming(true);
        else void send();
      }}
    >
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-raised p-1">
        {(["buy", "sell"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={side === s}
            onClick={() => {
              setSide(s);
              setConfirming(false);
              setError(null);
            }}
            className={`rounded-md py-2 text-sm font-semibold capitalize transition-colors ${
              side === s
                ? s === "buy"
                  ? "bg-up text-bg"
                  : "bg-down text-white"
                : "text-muted hover:text-ink"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div>
        <Seg
          value={type}
          onChange={changeType}
          options={[
            { value: "market", label: "Market" },
            { value: "limit", label: "Limit" },
            { value: "stop", label: "Stop" },
          ]}
        />
        <p className="mt-1.5 text-xs text-faint">
          {TYPE_HELP[type]}
          <Help label="About order types">
            <b>Market</b> buys or sells immediately at the current price. <b>Limit</b> sets the worst
            price you&apos;ll accept and waits for it: use it to buy below, or sell above, today&apos;s
            price. <b>Stop</b> waits for the price to move through a level and then trades at the
            market: use it to buy a breakout above, or sell on a drop below, today&apos;s price.
          </Help>
        </p>
      </div>

      {type !== "market" && (
        <label className="block">
          <span className="mb-1.5 block text-xs text-muted">
            {type === "limit" ? "Limit price" : "Stop price"}
          </span>
          <input
            className={inputCls}
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={type === "limit" ? limit : stop}
            onChange={(e) => (type === "limit" ? setLimit(e.target.value) : setStop(e.target.value))}
          />
        </label>
      )}

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs text-muted">
            {mode === "shares" ? "Quantity" : "Amount"}
            <Help label="About order size">
              How much to trade. Switch between a number of shares and a dollar amount; in dollars,
              the site works out how many shares that buys. The % buttons fill in that share of the
              most you can currently trade.
            </Help>
          </span>
          <Seg
            size="sm"
            value={mode}
            onChange={(m) => {
              setMode(m);
              setAmount("");
            }}
            options={[
              { value: "shares", label: crypto ? "Units" : "Shares" },
              { value: "dollars", label: "USD" },
            ]}
          />
        </div>
        <input
          className={inputCls}
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder={mode === "shares" ? "0" : "0.00"}
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value);
            setError(null);
            setConfirming(false);
          }}
          aria-label={mode === "shares" ? "Quantity" : "Amount in dollars"}
        />
        <div className="mt-1.5 grid grid-cols-4 gap-1">
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <button
              key={f}
              type="button"
              disabled={!ref || maxQty <= 0}
              onClick={() => setFraction(f)}
              className="rounded-md border border-line py-1 text-xs font-medium text-muted hover:border-faint hover:text-ink disabled:opacity-40"
            >
              {f === 1 ? "Max" : `${f * 100}%`}
            </button>
          ))}
        </div>
        {mode === "dollars" && qty > 0 && (
          <p className="num mt-1.5 text-xs text-faint">
            ≈ {fmtQty(qty)} {crypto ? "units" : "shares"}
          </p>
        )}
      </div>

      <div className="space-y-2 rounded-lg border border-line p-3">
        {(
          [
            ["Take profit", tpOn, setTpOn, tp, setTp, tpGain, buy ? "above" : "below", "An exit order that closes this trade automatically once it has gained enough: when the price reaches the level you set. The amount shown is the profit it would lock in."],
            ["Stop loss", slOn, setSlOn, sl, setSl, slLoss, buy ? "below" : "above", "An exit order that closes this trade automatically to cap the damage if the price moves against you to the level you set. If the price gaps past it, it fills at the next available price."],
          ] as const
        ).map(([label, on, setOn, val, setVal, pnl, where, help]) => (
          <div key={label}>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-3.5 accent-[var(--color-accent)]"
                checked={on}
                onChange={(e) => setOn(e.target.checked)}
              />
              <span>
                {label}
                <Help label={`About ${label.toLowerCase()}`}>{help}</Help>
              </span>
              {on && pnl != null && (
                <span className={`num ml-auto text-xs ${tone(pnl)}`}>{fmtSignedMoney(pnl)}</span>
              )}
            </label>
            {on && (
              <input
                className={`${inputCls} mt-1.5`}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder={`Price ${where} entry`}
                value={val}
                onChange={(e) => setVal(e.target.value)}
                aria-label={`${label} price`}
              />
            )}
          </div>
        ))}
      </div>

      <dl className="num space-y-1.5 text-xs">
        <div className="flex justify-between">
          <dt className="text-muted">Estimated {buy ? "cost" : "proceeds"}</dt>
          <dd className="font-medium">{qty > 0 ? fmtMoney(cost) : "—"}</dd>
        </div>
        {settings.commission > 0 && (
          <div className="flex justify-between">
            <dt className="text-muted">Commission</dt>
            <dd>{fmtMoney(settings.commission)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-muted">
            Buying power
            <Help label="About buying power">
              The most you can add to positions right now. An order larger than this is rejected.
            </Help>
          </dt>
          <dd>{fmtMoney(summary.buyingPower)}</dd>
        </div>
        {held !== 0 && (
          <div className="flex justify-between">
            <dt className="text-muted">You hold</dt>
            <dd>
              {fmtQty(Math.abs(held))} {held > 0 ? "long" : "short"}
            </dd>
          </div>
        )}
      </dl>

      {(error || problem) && (
        <p role="alert" className="rounded-lg bg-down/12 px-3 py-2 text-xs leading-relaxed text-down">
          {error ?? problem}
        </p>
      )}

      {confirming ? (
        <div className="space-y-2 rounded-lg border border-accent/40 bg-accent/8 p-3">
          <p className="text-sm font-medium">{describe()}?</p>
          <p className="num text-xs text-muted">
            About {fmtMoney(cost)}
            {tpOn && tp ? ` · take profit ${fmtPrice(Number(tp), "USD")}` : ""}
            {slOn && sl ? ` · stop loss ${fmtPrice(Number(sl), "USD")}` : ""}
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
              className={`h-9 rounded-lg text-sm font-semibold disabled:opacity-50 ${
                buy ? "bg-up text-bg" : "bg-down text-white"
              }`}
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
          {busy ? "Sending…" : `${buy ? "Buy" : "Sell"} ${symbol}`}
        </button>
      )}
      {quote && quote.marketState !== "REGULAR" && quote.quoteType !== "CRYPTOCURRENCY" && !blocked && (
        <p className="text-xs leading-relaxed text-faint">
          The market is closed. Market orders fill at the latest available price.
        </p>
      )}
    </form>
  );
}
