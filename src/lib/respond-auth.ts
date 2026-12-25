import "server-only";
import { AuthError } from "./auth";
import { StorageError } from "./db";

/** Turn a thrown auth/storage error into a JSON error response. */
export function authErrorResponse(err: unknown): Response {
  if (err instanceof AuthError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof StorageError) {
    console.error("[accounts]", err.message);
    return Response.json({ error: err.message }, { status: 503 });
  }
  console.error("[accounts]", err);
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await req.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
