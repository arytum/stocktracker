import type { NextRequest } from "next/server";
import { respond } from "@/lib/api";
import { getProfile, normalizeSymbols } from "@/lib/market";

export async function GET(req: NextRequest) {
  const [symbol] = normalizeSymbols(req.nextUrl.searchParams.get("symbol") ?? "");
  if (!symbol) return Response.json({ error: "Invalid symbol" }, { status: 400 });
  return respond(() => getProfile(symbol), 3600);
}
