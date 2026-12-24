import type { NextRequest } from "next/server";
import { respond } from "@/lib/api";
import { getNews } from "@/lib/yahoo";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  return respond(() => getNews(q, 10), 300);
}
