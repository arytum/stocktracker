import type { NextRequest } from "next/server";
import { respond } from "@/lib/api";
import { getSparks, normalizeSymbols } from "@/lib/market";

export async function GET(req: NextRequest) {
  const symbols = normalizeSymbols(req.nextUrl.searchParams.get("symbols") ?? "");
  return respond(() => getSparks(symbols));
}
