import type { NextRequest } from "next/server";
import { respond } from "@/lib/api";
import { search } from "@/lib/market";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  return respond(() => search(q), 300);
}
