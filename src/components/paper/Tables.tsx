"use client";

import Link from "next/link";
import { fmtMoney, fmtPct, fmtPrice, fmtSignedMoney, quoteHref, tone } from "@/lib/format";
import {
  instrumentLabel,
  multiplier,
  orderLabel,
  tradePrice,
  type OptionInfo,
  type Order,
  type PaperAccount,
} from "@/lib/paper-shared";
import type { Quote } from "@/lib/types";
import { ErrorNote, Flash } from "../ui";
import { SidePill, fmtQty, fmtTime, type Act } from "./ui";

const th = "px-3 py-2.5 font-medium first:pl-4 last:pr-4";
const td = "px-3 py-2.5 first:pl-4 last:pr-4";
const rowBtn =
  "rounded-md border border-line px-2 py-1 text-xs font-medium text-muted hover:border-faint hover:text-ink disabled:opacity-40";

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-sm">
        <thead>
          <tr className="text-right text-xs text-faint">
            {head.map((h, i) => (
              <th key={i} className={`${th} ${i === 0 ? "text-left" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const tr = "border-t border-line/70 text-right hover:bg-raised/50";

type Pick = (x: { symbol: string; opt?: OptionInfo }) => void;

/** Where the instrument's own page lives: an option links to its underlying stock. */
const pageOf = (x: { symbol: string; opt?: OptionInfo }) => quoteHref(x.opt?.underlying ?? x.symbol);

export function Positions({
  account,
  quotes,
  onSelect,
  act,
  onNotice,
  busyId,
}: {
  account: PaperAccount;
  quotes: Record<string, Quote>;
  onSelect: Pick;
  act: Act;
  onNotice: (text: string) => void;
  busyId: string | null;
}) {
  if (account.positions.length === 0) {
    return (
      <ErrorNote>
        No open positions. Pick a symbol and use the order ticket to place your first trade.
      </ErrorNote>
    );
  }
  return (
    <Table head={["Symbol", "Side", "Qty", "Avg price", "Last", "Value", "Open P&L", ""]}>
      {account.positions.map((p) => {
        const px = tradePrice(quotes[p.symbol]);
        const m = multiplier(p);
        const pnl = px != null ? (px - p.avgPrice) * p.qty * m : null;
        const pct = px != null ? ((px - p.avgPrice) / p.avgPrice) * 100 * Math.sign(p.qty) : null;
        return (
          <tr key={p.symbol} className={tr}>
            <td className={`${td} text-left`}>
              <button type="button" onClick={() => onSelect(p)} className="font-semibold hover:text-accent">
                {instrumentLabel(p)}
              </button>
            </td>
            <td className={td}>
              <SidePill side={p.qty > 0 ? "long" : "short"} />
            </td>
            <td className={`${td} num`}>{fmtQty(Math.abs(p.qty))}</td>
            <td className={`${td} num text-muted`}>{fmtPrice(p.avgPrice)}</td>
            <td className={`${td} font-medium`}>
              <Flash value={px}>{fmtPrice(px)}</Flash>
            </td>
            <td className={`${td} num`}>{px != null ? fmtMoney(Math.abs(p.qty) * px * m) : "—"}</td>
            <td className={`${td} num ${tone(pnl)}`}>
              {fmtSignedMoney(pnl)} <span className="text-xs">({fmtPct(pct)})</span>
            </td>
            <td className={td}>
              <span className="flex justify-end gap-1.5">
                <button type="button" className={rowBtn} onClick={() => onSelect(p)}>
                  Trade
                </button>
                <button
                  type="button"
                  className={rowBtn}
                  disabled={busyId === p.symbol}
                  onClick={async () => {
                    const res = await act({ action: "order", symbol: p.symbol, close: true });
                    onNotice(
                      res.ok
                        ? `Closed ${instrumentLabel(p)} at ${fmtPrice(res.order?.fillPrice, "USD")}`
                        : res.error,
                    );
                  }}
                >
                  Close
                </button>
              </span>
            </td>
          </tr>
        );
      })}
    </Table>
  );
}

function trigger(o: Order): number | undefined {
  return o.limitPrice ?? o.stopPrice;
}

export function WorkingOrders({
  account,
  quotes,
  onSelect,
  act,
  onNotice,
}: {
  account: PaperAccount;
  quotes: Record<string, Quote>;
  onSelect: Pick;
  act: Act;
  onNotice: (text: string) => void;
}) {
  const working = account.orders.filter((o) => o.status === "working");
  if (working.length === 0) {
    return (
      <ErrorNote>
        No waiting orders. Limit and stop orders, and any take-profit or stop-loss you attach, wait
        here until the price reaches them.
      </ErrorNote>
    );
  }
  return (
    <Table head={["Symbol", "Side", "Type", "Qty", "Price", "Last", "Distance", "Placed", ""]}>
      {working.map((o) => {
        const px = tradePrice(quotes[o.symbol]);
        const at = trigger(o);
        const dist = px != null && at != null ? ((at - px) / px) * 100 : null;
        return (
          <tr key={o.id} className={tr}>
            <td className={`${td} text-left`}>
              <button type="button" onClick={() => onSelect(o)} className="font-semibold hover:text-accent">
                {instrumentLabel(o)}
              </button>
            </td>
            <td className={td}>
              <SidePill side={o.side} />
            </td>
            <td className={`${td} text-muted`}>{orderLabel(o)}</td>
            <td className={`${td} num`}>{fmtQty(o.qty)}</td>
            <td className={`${td} num font-medium`}>{fmtPrice(at)}</td>
            <td className={`${td} num text-muted`}>{fmtPrice(px)}</td>
            <td className={`${td} num text-muted`}>{fmtPct(dist)}</td>
            <td className={`${td} text-muted`}>{fmtTime(o.createdAt)}</td>
            <td className={td}>
              <button
                type="button"
                className={rowBtn}
                onClick={async () => {
                  const res = await act({ action: "cancel", id: o.id });
                  onNotice(res.ok ? `Cancelled ${orderLabel(o).toLowerCase()} order for ${instrumentLabel(o)}` : res.error);
                }}
              >
                Cancel
              </button>
            </td>
          </tr>
        );
      })}
    </Table>
  );
}

const STATUS: Record<string, string> = {
  filled: "bg-up/12 text-up",
  cancelled: "bg-raised text-muted",
  rejected: "bg-down/12 text-down",
};

export function OrderHistory({ account }: { account: PaperAccount }) {
  const done = account.orders.filter((o) => o.status !== "working").slice(-100).reverse();
  if (done.length === 0) return <ErrorNote>Every order you place is recorded here.</ErrorNote>;
  return (
    <Table head={["Time", "Symbol", "Side", "Type", "Qty", "Price", "Status", "Note"]}>
      {done.map((o) => (
        <tr key={o.id} className={tr}>
          <td className={`${td} text-left text-muted`}>{fmtTime(o.filledAt ?? o.createdAt)}</td>
          <td className={`${td} font-semibold`}>
            <Link href={pageOf(o)} className="hover:text-accent">
              {instrumentLabel(o)}
            </Link>
          </td>
          <td className={td}>
            <SidePill side={o.side} />
          </td>
          <td className={`${td} text-muted`}>{orderLabel(o)}</td>
          <td className={`${td} num`}>{fmtQty(o.qty)}</td>
          <td className={`${td} num`}>{fmtPrice(o.fillPrice ?? trigger(o))}</td>
          <td className={td}>
            <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${STATUS[o.status]}`}>
              {o.status}
            </span>
          </td>
          <td className={`${td} max-w-sm truncate text-left text-xs text-muted`} title={o.reason}>
            {o.reason ?? ""}
          </td>
        </tr>
      ))}
    </Table>
  );
}

export function TradeLog({ account }: { account: PaperAccount }) {
  const trades = account.trades.slice(-150).reverse();
  if (trades.length === 0) {
    return <ErrorNote>Each fill shows up here with the profit or loss it locked in.</ErrorNote>;
  }
  return (
    <Table head={["Time", "Symbol", "Side", "Qty", "Price", "Value", "Commission", "Realized P&L"]}>
      {trades.map((t) => (
        <tr key={t.id} className={tr}>
          <td className={`${td} text-left text-muted`}>{fmtTime(t.t)}</td>
          <td className={`${td} font-semibold`}>
            <Link href={pageOf(t)} className="hover:text-accent">
              {instrumentLabel(t)}
            </Link>
          </td>
          <td className={td}>
            <SidePill side={t.side} />
          </td>
          <td className={`${td} num`}>{fmtQty(t.qty)}</td>
          <td className={`${td} num`}>{fmtPrice(t.price)}</td>
          <td className={`${td} num text-muted`}>{fmtMoney(t.qty * t.price * multiplier(t))}</td>
          <td className={`${td} num text-muted`}>{t.commission ? fmtMoney(t.commission) : "—"}</td>
          <td className={`${td} num ${t.closedQty ? tone(t.realized) : "text-faint"}`}>
            {t.closedQty ? fmtSignedMoney(t.realized) : "opened"}
          </td>
        </tr>
      ))}
    </Table>
  );
}
