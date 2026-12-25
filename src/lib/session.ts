// Session tokens: a signed value naming the user and an expiry. Kept free of
// request helpers so the site-wide gate (proxy.ts) can verify tokens too.
import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getJSON, setJSON } from "./db";

export const SESSION_COOKIE = "tm_session";
export const SESSION_DAYS = 30;

export function safeEqual(a: string, b: string): boolean {
  // Compare digests so the lengths always match.
  const da = createHmac("sha256", "cmp").update(a).digest();
  const db = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(da, db);
}

let cachedSecret: string | null = null;

/** Signing key: AUTH_SECRET if set, otherwise one generated once and kept in storage. */
async function getSecret(): Promise<string> {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (cachedSecret) return cachedSecret;
  const key = "config:session-secret";
  let secret = await getJSON<string>(key);
  if (!secret) {
    await setJSON(key, randomBytes(32).toString("base64url"), { nx: true });
    secret = await getJSON<string>(key);
  }
  if (!secret) throw new Error("Could not load the session secret.");
  cachedSecret = secret;
  return secret;
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export async function createSessionToken(username: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  const payload = Buffer.from(JSON.stringify({ u: username, exp })).toString("base64url");
  return `${payload}.${sign(payload, await getSecret())}`;
}

/** Returns the username for a valid, unexpired session token, else null. */
export async function readSessionToken(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  let secret: string;
  try {
    secret = await getSecret();
  } catch {
    return null;
  }
  if (!safeEqual(sig, sign(payload, secret))) return null;
  try {
    const { u, exp } = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
      u?: unknown;
      exp?: unknown;
    };
    if (typeof u !== "string" || typeof exp !== "number") return null;
    if (exp < Date.now() / 1000) return null;
    return u;
  } catch {
    return null;
  }
}

