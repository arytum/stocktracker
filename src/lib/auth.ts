// Accounts, passwords and sessions.
//
// - Passwords are stored only as salted scrypt hashes.
// - A session is a signed cookie (HMAC-SHA256) naming the user and an expiry,
//   so it can be verified without a database lookup on every request.
// - The invite code needed to create an account comes from the SIGNUP_CODE
//   environment variable; it is deliberately not in the source code.
import "server-only";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { getJSON, incr, setJSON } from "./db";
import { SESSION_COOKIE, SESSION_DAYS, createSessionToken, readSessionToken, safeEqual } from "./session";
import { DEFAULT_WATCHLIST, sanitizeUserData, type UserData } from "./userdata";

interface UserRecord {
  username: string;
  password: string; // "scrypt$<salt>$<hash>", base64url
  createdAt: string;
}

/* ----------------------------------------------------------- usernames */

export function normalizeUsername(input: unknown): string {
  return typeof input === "string" ? input.trim().toLowerCase() : "";
}

export function usernameProblem(username: string): string | null {
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return "Usernames are 3–20 characters: letters, numbers or underscores.";
  }
  return null;
}

export function passwordProblem(password: unknown): string | null {
  if (typeof password !== "string" || password.length < 8) {
    return "Passwords need at least 8 characters.";
  }
  if (password.length > 200) return "That password is too long.";
  return null;
}

/* ----------------------------------------------------------- passwords */

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt);
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const actual = await scryptAsync(password, Buffer.from(salt, "base64url"));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/* ------------------------------------------------------------ sessions */

/** The signed-in user for the current request (route handlers), or null. */
export async function currentUser(): Promise<string | null> {
  const jar = await cookies();
  return readSessionToken(jar.get(SESSION_COOKIE)?.value);
}

export async function startSession(username: string): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await createSessionToken(username), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

/* -------------------------------------------------------- rate limiting */

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

/** True when this caller has made too many attempts of this kind recently. */
async function tooMany(kind: string, subject: string, max: number, windowSeconds: number) {
  return (await incr(`rl:${kind}:${subject}`, windowSeconds)) > max;
}

/* ------------------------------------------------------------- accounts */

export class AuthError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const userKey = (username: string) => `user:${username}`;
const dataKey = (username: string) => `data:${username}`;

export async function signUp(input: {
  username: unknown;
  password: unknown;
  code: unknown;
  importData?: unknown;
}): Promise<string> {
  const ip = await clientIp();
  if (await tooMany("signup", ip, 10, 3600)) {
    throw new AuthError("Too many attempts. Please try again in an hour.", 429);
  }

  const expected = process.env.SIGNUP_CODE;
  if (!expected) {
    throw new AuthError("Creating accounts is not enabled yet (no invite code is configured).", 503);
  }
  if (typeof input.code !== "string" || !safeEqual(input.code.trim(), expected)) {
    throw new AuthError("That invite code isn't right.", 403);
  }

  const username = normalizeUsername(input.username);
  const problem = usernameProblem(username) ?? passwordProblem(input.password);
  if (problem) throw new AuthError(problem);

  const record: UserRecord = {
    username,
    password: await hashPassword(input.password as string),
    createdAt: new Date().toISOString(),
  };
  const created = await setJSON(userKey(username), record, { nx: true });
  if (!created) throw new AuthError("That username is taken.", 409);

  // Start from what this browser had before accounts existed, if anything.
  const imported = sanitizeUserData(input.importData);
  const initial: UserData = {
    watchlist: imported.watchlist.length ? imported.watchlist : DEFAULT_WATCHLIST,
    lots: imported.lots,
  };
  await setJSON(dataKey(username), initial);
  return username;
}

export async function logIn(input: { username: unknown; password: unknown }): Promise<string> {
  const username = normalizeUsername(input.username);
  const ip = await clientIp();
  const limited =
    (await tooMany("login-ip", ip, 30, 900)) ||
    (username ? await tooMany("login-user", username, 10, 900) : false);
  if (limited) throw new AuthError("Too many attempts. Please try again in 15 minutes.", 429);

  const password = typeof input.password === "string" ? input.password.slice(0, 200) : "";
  const record = usernameProblem(username) ? null : await getJSON<UserRecord>(userKey(username));
  // Always do the hashing work so timing does not reveal which usernames exist.
  const ok = record
    ? await checkPassword(password, record.password)
    : (await hashPassword(password), false);
  if (!record || !ok) throw new AuthError("Wrong username or password.", 401);
  return username;
}

export async function loadUserData(username: string): Promise<UserData> {
  const data = await getJSON<UserData>(dataKey(username));
  return data ? sanitizeUserData(data) : { watchlist: DEFAULT_WATCHLIST, lots: [] };
}

export async function saveUserData(username: string, input: unknown): Promise<UserData> {
  const data = sanitizeUserData(input);
  await setJSON(dataKey(username), data);
  return data;
}
