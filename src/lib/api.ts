import "server-only";
import { UpstreamError } from "./market";

/** Run a data loader and turn the result (or failure) into a JSON response. */
export async function respond<T>(load: () => Promise<T>, maxAge = 0): Promise<Response> {
  try {
    const data = await load();
    return Response.json(data, {
      headers: {
        "Cache-Control": maxAge
          ? `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 2}`
          : "no-store",
      },
    });
  } catch (err) {
    const status = err instanceof UpstreamError && err.status === 404 ? 404 : 502;
    const message = err instanceof Error ? err.message : "Market data unavailable";
    console.error("[market-data]", message);
    return Response.json({ error: message }, { status });
  }
}
