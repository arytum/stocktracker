import type { NextRequest } from "next/server";
import { respond } from "@/lib/api";
import { getOptionChain, normalizeSymbols } from "@/lib/market";

export async function GET(req: NextRequest) {
  const [symbol] = normalizeSymbols(req.nextUrl.searchParams.get("symbol") ?? "");
  const date = Number(req.nextUrl.searchParams.get("expiry"));
  if (!symbol) return Response.json({ error: "Invalid symbol" }, { status: 400 });
  const expiry = Number.isInteger(date) && date > 0 ? date : undefined;
  return respond(() => getOptionChain(symbol, expiry));
}
