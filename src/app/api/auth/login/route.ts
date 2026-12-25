import { logIn, startSession } from "@/lib/auth";
import { authErrorResponse, readBody } from "@/lib/respond-auth";

export async function POST(req: Request) {
  try {
    const body = await readBody(req);
    const username = await logIn({ username: body.username, password: body.password });
    await startSession(username);
    return Response.json({ username });
  } catch (err) {
    return authErrorResponse(err);
  }
}
