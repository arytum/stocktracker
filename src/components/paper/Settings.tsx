"use client";

import { useEffect, useState } from "react";
import { fmtMoney } from "@/lib/format";
import type { PaperAccount } from "@/lib/paper-shared";
import { setPref, usePrefs } from "@/lib/prefs";
import { Seg, Toggle, inputCls, type Act } from "./ui";

export const BALANCE_PRESETS = [10_000, 25_000, 100_000, 1_000_000];

/** The rules of the simulation: fee, leverage and shorting. Used at setup and in settings. */
export function RuleFields({
  commission,
  setCommission,
  leverage,
  setLeverage,
  allowShort,
  setAllowShort,
}: {
  commission: string;
  setCommission: (v: string) => void;
  leverage: 1 | 2;
  setLeverage: (v: 1 | 2) => void;
  allowShort: boolean;
  setAllowShort: (v: boolean) => void;
}) {
  return (
    <div className="space-y-4">
      <label className="block">
        <span className="block text-sm">Commission per trade</span>
        <span className="mb-1.5 mt-0.5 block text-xs text-faint">
          A flat fee taken on every fill. Most brokers charge $0 for stocks.
        </span>
        <div className="relative w-36">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-faint">$</span>
          <input
            className={`${inputCls} pl-6`}
            type="number"
            inputMode="decimal"
            min="0"
            max="100"
            step="0.01"
            value={commission}
            onChange={(e) => setCommission(e.target.value)}
          />
        </div>
      </label>
      <div>
        <span className="block text-sm">Leverage</span>
        <span className="mb-1.5 mt-0.5 block text-xs text-faint">
          1× means you can only spend what you have. 2× lets positions total twice your account value.
        </span>
        <Seg
          className="w-36"
          value={leverage}
          onChange={setLeverage}
          options={[
            { value: 1, label: "1×" },
            { value: 2, label: "2×" },
          ]}
        />
      </div>
      <Toggle
        checked={allowShort}
        onChange={setAllowShort}
        label="Allow short selling"
        hint="Sell shares you don't own to profit when a price falls."
      />
    </div>
  );
}

export function SettingsDialog({
  account,
  act,
  onClose,
  onNotice,
}: {
  account: PaperAccount;
  act: Act;
  onClose: () => void;
  onNotice: (text: string) => void;
}) {
  const s = account.settings;
  const [commission, setCommission] = useState(String(s.commission));
  const [leverage, setLeverage] = useState(s.leverage);
  const [allowShort, setAllowShort] = useState(s.allowShort);
  const [confirmOrders, setConfirmOrders] = useState(s.confirmOrders);
  const [qtyMode, setQtyMode] = useState(s.qtyMode);
  const [balance, setBalance] = useState(String(account.startingCash));
  const [resetting, setResetting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prefs = usePrefs();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const rules = { commission: Number(commission) || 0, leverage, allowShort, confirmOrders, qtyMode };

  async function run(payload: Record<string, unknown>, done: string) {
    setBusy(true);
    setError(null);
    const res = await act(payload);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onNotice(done);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#04060a]/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="paper-settings-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-panel p-6 shadow-2xl shadow-black/60"
      >
        <div className="flex items-center justify-between">
          <h2 id="paper-settings-title" className="text-lg font-semibold tracking-tight">
            Paper trading settings
          </h2>
          <button type="button" onClick={onClose} className="rounded px-2 py-1 text-sm text-muted hover:bg-raised hover:text-ink">
            Close
          </button>
        </div>

        <h3 className="mt-5 text-xs font-semibold uppercase tracking-wider text-faint">Trading rules</h3>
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

        <h3 className="mt-6 text-xs font-semibold uppercase tracking-wider text-faint">Order ticket</h3>
        <div className="mt-3 space-y-4">
          <Toggle
            checked={confirmOrders}
            onChange={setConfirmOrders}
            label="Confirm before sending"
            hint="Show a summary and ask once more before each order."
          />
          <div className="flex items-center justify-between gap-4">
            <span>
              <span className="block text-sm">Size orders in</span>
              <span className="mt-0.5 block text-xs text-faint">What the quantity box means by default.</span>
            </span>
            <Seg
              size="sm"
              value={qtyMode}
              onChange={setQtyMode}
              options={[
                { value: "shares", label: "Shares" },
                { value: "dollars", label: "Dollars" },
              ]}
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-lg bg-down/12 px-3 py-2 text-sm text-down">
            {error}
          </p>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => run({ action: "settings", ...rules }, "Settings saved")}
          className="mt-5 h-10 w-full rounded-lg bg-accent text-sm font-semibold text-bg disabled:opacity-50"
        >
          Save settings
        </button>

        <h3 className="mt-6 text-xs font-semibold uppercase tracking-wider text-faint">Layout</h3>
        <p className="mt-1 text-xs text-faint">Applies straight away, on this device.</p>
        <div className="mt-3 space-y-4">
          <Toggle
            checked={prefs.paperSummary}
            onChange={(v) => setPref("paperSummary", v)}
            label="Account summary"
            hint="The row of cards with account value, buying power and P&L."
          />
          <Toggle
            checked={prefs.paperChart}
            onChange={(v) => setPref("paperChart", v)}
            label="Price chart"
            hint="Hide it for a compact, tables-only view."
          />
          <Toggle
            checked={prefs.paperLines}
            onChange={(v) => setPref("paperLines", v)}
            label="My trades on the chart"
            hint="Draw your entry price and waiting orders as lines on the chart."
          />
        </div>

        <div className="mt-6 rounded-xl border border-down/30 p-4">
          <h3 className="text-sm font-semibold">Reset account</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Start over with a fresh balance. This permanently erases every position, order and trade
            in your paper account.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {BALANCE_PRESETS.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBalance(String(b))}
                className={`num rounded-md border px-2 py-1 text-xs font-medium ${
                  Number(balance) === b ? "border-accent/60 text-accent" : "border-line text-muted hover:text-ink"
                }`}
              >
                {fmtMoney(b).replace(".00", "")}
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-faint">$</span>
              <input
                className={`${inputCls} pl-6`}
                type="number"
                inputMode="decimal"
                min="100"
                step="any"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                aria-label="New starting balance"
              />
            </div>
            {resetting ? (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  run({ action: "setup", startingCash: Number(balance), ...rules }, "Account reset")
                }
                className="h-9 rounded-lg bg-down px-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                Yes, erase and reset
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setResetting(true)}
                className="h-9 rounded-lg border border-down/50 px-3 text-sm font-medium text-down hover:bg-down/10"
              >
                Reset…
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
