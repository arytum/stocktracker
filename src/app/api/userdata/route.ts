import { currentUser, loadUserData, saveUserData } from "@/lib/auth";
import { authErrorResponse, readBody } from "@/lib/respond-auth";

const signedOut = () => Response.json({ error: "Not signed in" }, { status: 401 });

/** The signed-in user's own watchlist and holdings. */
export async function GET() {
  try {
    const username = await currentUser();
    if (!username) return signedOut();
    return Response.json(
      { username, ...(await loadUserData(username)) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return authErrorResponse(err);
  }
}

export async function PUT(req: Request) {
  try {
    const username = await currentUser();
    if (!username) return signedOut();
    const data = await saveUserData(username, await readBody(req));
    return Response.json({ username, ...data });
  } catch (err) {
    return authErrorResponse(err);
  }
}
