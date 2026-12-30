import type { NextRequest } from "next/server";
import { respond } from "@/lib/api";
import { RANGES, type RangeKey } from "@/lib/types";
import { getChart, normalizeSymbols } from "@/lib/market";

export async function GET(req: NextRequest) {
  const [symbol] = normalizeSymbols(req.nextUrl.searchParams.get("symbol") ?? "");
  const range = (req.nextUrl.searchParams.get("range") ?? "1D") as RangeKey;
  if (!symbol || !RANGES.includes(range)) {
    return Response.json({ error: "Invalid symbol or range" }, { status: 400 });
  }
  return respond(() => getChart(symbol, range));
}
