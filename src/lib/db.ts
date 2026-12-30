// Small key-value store for accounts and per-user data.
//
// In production it talks to Upstash Redis over its REST API (the Redis
// integration from the Vercel Marketplace sets the environment variables).
// In local development, when those variables are absent, it falls back to a
// JSON file in .data/ so the app can be run without any setup.
import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";

export class StorageError extends Error {}

const REST_URL = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const REST_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
const useRedis = !!REST_URL && !!REST_TOKEN;

export function storageConfigured(): boolean {
  return useRedis || process.env.NODE_ENV !== "production";
}

function assertConfigured() {
  if (!storageConfigured()) {
    throw new StorageError(
      "Account storage is not set up yet. Add a Redis database to this project in Vercel.",
    );
  }
}

async function redis<T>(...command: (string | number)[]): Promise<T> {
  let res: Response;
  try {
    res = await fetch(REST_URL!, {
      method: "POST",
      headers: { Authorization: `Bearer ${REST_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(command),
      cache: "no-store",
    });
  } catch {
    throw new StorageError("Could not reach account storage.");
  }
  const body = (await res.json().catch(() => null)) as { result?: T; error?: string } | null;
  if (!res.ok || !body || body.error) {
    throw new StorageError(`Account storage error (${res.status}).`);
  }
  return body.result as T;
}

/* ------------------------------------------------ local file fallback */

type FileStore = Record<string, { v: string; exp?: number }>;
const FILE = path.join(process.cwd(), ".data", "store.json");
let queue: Promise<unknown> = Promise.resolve();

/** Run a read-modify-write on the file store, one at a time. */
function withFile<T>(fn: (data: FileStore) => T | Promise<T>, write: boolean): Promise<T> {
  const run = async () => {
    let data: FileStore = {};
    try {
      data = JSON.parse(await fs.readFile(FILE, "utf8")) as FileStore;
    } catch {
      // No file yet.
    }
    const now = Date.now();
    for (const [k, e] of Object.entries(data)) if (e.exp && e.exp <= now) delete data[k];
    const out = await fn(data);
    if (write) {
      await fs.mkdir(path.dirname(FILE), { recursive: true });
      await fs.writeFile(FILE, JSON.stringify(data, null, 2));
    }
    return out;
  };
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}

/* ------------------------------------------------------------ public */

export async function getJSON<T>(key: string): Promise<T | null> {
  assertConfigured();
  const raw = useRedis
    ? await redis<string | null>("GET", key)
    : await withFile((d) => d[key]?.v ?? null, false);
  if (raw == null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Store a value. With `nx`, only if the key does not exist; returns whether it was written. */
export async function setJSON(
  key: string,
  value: unknown,
  opts: { nx?: boolean; ttlSeconds?: number } = {},
): Promise<boolean> {
  assertConfigured();
  const raw = JSON.stringify(value);
  if (useRedis) {
    const cmd: (string | number)[] = ["SET", key, raw];
    if (opts.ttlSeconds) cmd.push("EX", opts.ttlSeconds);
    if (opts.nx) cmd.push("NX");
    return (await redis<string | null>(...cmd)) === "OK";
  }
  return withFile((d) => {
    if (opts.nx && d[key]) return false;
    d[key] = { v: raw, exp: opts.ttlSeconds ? Date.now() + opts.ttlSeconds * 1000 : undefined };
    return true;
  }, true);
}

/** Increment a counter that expires `ttlSeconds` after its first increment. */
export async function incr(key: string, ttlSeconds: number): Promise<number> {
  assertConfigured();
  if (useRedis) {
    const n = await redis<number>("INCR", key);
    if (n === 1) await redis<number>("EXPIRE", key, ttlSeconds);
    return n;
  }
  return withFile((d) => {
    const n = (d[key] ? Number(d[key].v) : 0) + 1;
    d[key] = { v: String(n), exp: d[key]?.exp ?? Date.now() + ttlSeconds * 1000 };
    return n;
  }, true);
}

export async function del(key: string): Promise<void> {
  assertConfigured();
  if (useRedis) {
    await redis<number>("DEL", key);
    return;
  }
  await withFile((d) => {
    delete d[key];
  }, true);
}
