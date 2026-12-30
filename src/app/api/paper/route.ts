import { currentUser } from "@/lib/auth";
import { StorageError } from "@/lib/db";
import { PaperError, cancelOrder, getAccount, placeOrder, setupAccount, updateSettings } from "@/lib/paper";
import { readBody } from "@/lib/respond-auth";
import { UpstreamError } from "@/lib/market";

const noStore = { headers: { "Cache-Control": "no-store" } };

function fail(err: unknown): Response {
  if (err instanceof PaperError) return Response.json({ error: err.message }, { status: err.status });
  if (err instanceof StorageError) return Response.json({ error: err.message }, { status: 503 });
  if (err instanceof UpstreamError) {
    return Response.json({ error: "Couldn't get a live price right now. Please try again." }, { status: 502 });
  }
  console.error("[paper]", err);
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

/** The signed-in user's own paper account (null until they set one up). */
export async function GET() {
  try {
    const username = await currentUser();
    if (!username) return Response.json({ error: "Not signed in" }, { status: 401 });
    return Response.json({ account: await getAccount(username) }, noStore);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request) {
  try {
    const username = await currentUser();
    if (!username) return Response.json({ error: "Not signed in" }, { status: 401 });
    const body = await readBody(req);
    switch (body.action) {
      case "setup":
        return Response.json({ account: await setupAccount(username, body) }, noStore);
      case "settings":
        return Response.json({ account: await updateSettings(username, body) }, noStore);
      case "cancel":
        return Response.json({ account: await cancelOrder(username, body.id) }, noStore);
      case "order":
        return Response.json(await placeOrder(username, body), noStore);
      default:
        return Response.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (err) {
    return fail(err);
  }
}
