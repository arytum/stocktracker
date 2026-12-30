"use client";

import { fmtMoney, fmtNumber, fmtSignedMoney, tone } from "@/lib/format";
import type { PaperAccount, Summary } from "@/lib/paper-shared";
import { Help } from "../Help";
import { fmtTime } from "./ui";

function EquityCurve({ account, equity }: { account: PaperAccount; equity: number }) {
  // End the line with the live value, drawn just past the last recorded point.
  const first = account.equity[0]?.t ?? account.createdAt;
  const lastT = account.equity[account.equity.length - 1]?.t ?? account.createdAt;
  const pts = [...account.equity, { t: lastT + Math.max(60_000, (lastT - first) * 0.03), v: equity }];
  const W = 800;
  const H = 180;
  const base = account.startingCash;
  const min = Math.min(base, ...pts.map((p) => p.v));
  const max = Math.max(base, ...pts.map((p) => p.v));
  const pad = (max - min) * 0.1 || base * 0.005;
  const lo = min - pad;
  const hi = max + pad;
  const t0 = pts[0].t;
  const span = Math.max(1, pts[pts.length - 1].t - t0);
  const x = (t: number) => ((t - t0) / span) * W;
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const up = equity >= base;
  const color = up ? "var(--color-up)" : "var(--color-down)";
  return (
    <div>
      <div className="num mb-1 flex justify-between text-xs text-faint">
        <span>{fmtMoney(hi)}</span>
        <span>Account value since {fmtTime(account.createdAt)}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-44 w-full"
        role="img"
        aria-label="Account value over time"
      >
        <line x1="0" x2={W} y1={y(base)} y2={y(base)} stroke="var(--color-faint)" strokeDasharray="4 5" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d={`${d}L${W},${H}L0,${H}Z`} fill={color} opacity="0.1" />
        <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="num mt-1 flex justify-between text-xs text-faint">
        <span>{fmtMoney(lo)}</span>
        <span>Dashed line: starting balance {fmtMoney(base)}</span>
      </div>
    </div>
  );
}

function Stat({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-lg border border-line px-3 py-2.5">
      <dt className="text-xs text-muted">
        {label}
        {hint && <Help label={`About ${label}`}>{hint}</Help>}
      </dt>
      <dd className="num mt-0.5 text-sm font-semibold">{children}</dd>
    </div>
  );
}

export function Performance({ account, summary }: { account: PaperAccount; summary: Summary }) {
  const closing = account.trades.filter((t) => t.closedQty > 0);
  const wins = closing.filter((t) => t.realized > 0);
  const losses = closing.filter((t) => t.realized < 0);
  const sum = (xs: typeof closing) => xs.reduce((n, t) => n + t.realized, 0);
  const grossWin = sum(wins);
  const grossLoss = -sum(losses);
  const fees = account.trades.reduce((n, t) => n + t.commission, 0);
  const best = closing.reduce<number | null>((m, t) => (m == null || t.realized > m ? t.realized : m), null);
  const worst = closing.reduce<number | null>((m, t) => (m == null || t.realized < m ? t.realized : m), null);
  const dash = "—";

  return (
    <div className="space-y-4 p-4">
      <EquityCurve account={account} equity={summary.equity} />
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Closed trades" hint="Fills that closed some or all of a position">
          {closing.length}
        </Stat>
        <Stat label="Win rate" hint="Share of closed trades that made money">
          {closing.length ? `${fmtNumber((wins.length / closing.length) * 100, 1)}%` : dash}
        </Stat>
        <Stat label="Average win" hint="The typical profit on a winning trade.">
          <span className="text-up">{wins.length ? fmtSignedMoney(grossWin / wins.length) : dash}</span>
        </Stat>
        <Stat label="Average loss" hint="The typical loss on a losing trade. Traders aim for average wins larger than average losses.">
          <span className="text-down">{losses.length ? fmtSignedMoney(-grossLoss / losses.length) : dash}</span>
        </Stat>
        <Stat label="Profit factor" hint="Total won divided by total lost. Above 1 is profitable.">
          {grossLoss > 0 ? fmtNumber(grossWin / grossLoss) : wins.length ? "∞" : dash}
        </Stat>
        <Stat label="Commissions paid" hint="Total fees charged on your fills, at the per-trade commission set in settings.">{fmtMoney(fees)}</Stat>
        <Stat label="Best trade" hint="The largest profit from a single closing trade.">
          <span className={tone(best)}>{best != null ? fmtSignedMoney(best) : dash}</span>
        </Stat>
        <Stat label="Worst trade" hint="The largest loss from a single closing trade.">
          <span className={tone(worst)}>{worst != null ? fmtSignedMoney(worst) : dash}</span>
        </Stat>
        <Stat label="Realized P&L" hint="Locked-in profit and loss, after commissions">
          <span className={tone(summary.realized)}>{fmtSignedMoney(summary.realized)}</span>
        </Stat>
        <Stat label="Open P&L" hint="Profit and loss on positions you still hold">
          <span className={tone(summary.unrealized)}>{fmtSignedMoney(summary.unrealized)}</span>
        </Stat>
        <Stat label="Invested" hint="Total size of open positions">
          {fmtMoney(summary.exposure)}
        </Stat>
        <Stat label="Starting balance" hint="The simulated cash this account began with. Change it by resetting the account in settings.">{fmtMoney(account.startingCash)}</Stat>
      </dl>
    </div>
  );
}
