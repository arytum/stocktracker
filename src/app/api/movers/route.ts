import { connection } from "next/server";
import { respond } from "@/lib/api";
import { getMovers } from "@/lib/market";

export async function GET() {
  // Always live data: never attempt to prerender this at build time.
  await connection();
  return respond(() => getMovers(6));
}
