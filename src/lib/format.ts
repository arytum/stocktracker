const DASH = "—";

export function fmtPrice(v: number | null | undefined, currency?: string): string {
  if (v == null) return DASH;
  const abs = Math.abs(v);
  const digits = abs >= 1 || abs === 0 ? 2 : abs >= 0.01 ? 4 : 6;
  const s = v.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return currency ? `${currencySymbol(currency)}${s}` : s;
}

export function currencySymbol(code: string): string {
  switch (code) {
    case "USD":
      return "$";
    case "EUR":
      return "€";
    case "GBP":
      return "£";
    case "JPY":
      return "¥";
    case "INR":
      return "₹";
    default:
      return `${code} `;
  }
}

export function fmtMoney(v: number | null | undefined, currency = "USD"): string {
  if (v == null) return DASH;
  const sign = v < 0 ? "-" : "";
  return `${sign}${currencySymbol(currency)}${Math.abs(v).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function fmtSigned(v: number | null | undefined, digits?: number): string {
  if (v == null) return DASH;
  const abs = Math.abs(v);
  const d = digits ?? (abs >= 0.01 || abs === 0 ? 2 : 4);
  const s = abs.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${s}`;
}

export function fmtSignedMoney(v: number | null | undefined, currency = "USD"): string {
  if (v == null) return DASH;
  const s = Math.abs(v).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${currencySymbol(currency)}${s}`;
}

export function fmtPct(v: number | null | undefined): string {
  if (v == null) return DASH;
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}%`;
}

export function fmtCompact(v: number | null | undefined): string {
  if (v == null) return DASH;
  const abs = Math.abs(v);
  const units: [number, string][] = [
    [1e12, "T"],
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ];
  for (const [n, u] of units) {
    if (abs >= n) return `${(v / n).toFixed(abs / n >= 100 ? 1 : 2)}${u}`;
  }
  return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function fmtNumber(v: number | null | undefined, digits = 2): string {
  if (v == null) return DASH;
  return v.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function timeAgo(unixSeconds: number): string {
  const diff = Math.max(0, Date.now() / 1000 - unixSeconds);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(unixSeconds * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function fmtDate(unixSeconds: number | null | undefined): string {
  if (unixSeconds == null) return DASH;
  return new Date(unixSeconds * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function tone(v: number | null | undefined): string {
  if (v == null || v === 0) return "text-muted";
  return v > 0 ? "text-up" : "text-down";
}

export function quoteHref(symbol: string): string {
  return `/quote/${encodeURIComponent(symbol)}`;
}
