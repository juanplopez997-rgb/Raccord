// Server-side ranking of custom ropes, on Upstash Redis (connected from Vercel's Storage tab, which sets
// KV_REST_API_URL / KV_REST_API_TOKEN). Never import this from a client component.
//
// Per rope key:  lb:<key>   sorted set, lower score = better place; the member is the entry itself (JSON)
//                lbd:<key>  hash device id -> member, so each device enters a rope once

const url = () => (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL)?.trim();
const token = () => (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN)?.trim();
export const hasDb = () => !!(url() && token());

/** Runs commands in one round trip and returns their results in order. */
export async function redis(cmds: (string | number)[][]): Promise<unknown[]> {
  const r = await fetch(`${url()}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}` },
    body: JSON.stringify(cmds),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Redis ${r.status}`);
  return ((await r.json()) as { result?: unknown; error?: string }[]).map((x) => {
    if (x.error) throw new Error(x.error);
    return x.result;
  });
}

/** n: nickname, f: films (each hint already counted as one), w: weirdness, t: ms, h: hints, e: entry id */
export type Entry = { n: string; f: number; w: number; t: number; h: number; e: string };

/** A rope's key, or a match's (several ropes joined by dots: see lib/match). */
export const KEY_RE = /^\d{1,9}-\d{1,9}(-0)?$/;
export const MATCH_KEY_RE = /^\d{1,9}-\d{1,9}(\.\d{1,9}-\d{1,9}){1,9}(\.0)?$/;
export const isKey = (k: string) => KEY_RE.test(k) || MATCH_KEY_RE.test(k);
const TTL = 60 * 60 * 24 * 365; // a rope's ranking lives a year after its last entry
const TOP = 10;

/** Fewest films, then higher weirdness, then less time: packed into one number (lower is better). */
const score = (x: Entry) => x.f * 1e12 + (100 - x.w) * 1e9 + Math.min(Math.round(x.t / 100), 999_999_999);

export const cleanNick = (s: unknown) =>
  typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 20) : "";

/** Validates what a player sends; null if it doesn't look like a real finished rope (or match: up to
    10 ropes, so more films and hints). */
export function toEntry(b: Record<string, unknown>, match = false): Entry | null {
  const n = cleanNick(b.nick);
  const f = Number(b.films), w = Number(b.weird), t = Number(b.ms), h = Number(b.hints ?? 0);
  const int = (v: number, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
  const ropes = match ? 10 : 1;
  if (!n || !int(f, 1, 43 * ropes) || !int(w, 0, 100) || !int(t, 0, 365 * 864e5) || !int(h, 0, 3 * ropes)) return null;
  return { n, f, w, t, h, e: crypto.randomUUID().slice(0, 8) };
}

export type Board = { total: number; top: (Entry & { me?: boolean })[]; rank?: number; mine?: Entry };

/** The rope's top 10, how many finished it, and where this device stands. */
export async function board(key: string, device?: string): Promise<Board> {
  const [total, top, mine] = (await redis([
    ["ZCARD", `lb:${key}`],
    ["ZRANGE", `lb:${key}`, 0, TOP - 1],
    ["HGET", `lbd:${key}`, device || "-"],
  ])) as [number, string[], string | null];
  const out: Board = { total, top: top.map((m) => ({ ...(JSON.parse(m) as Entry), me: m === mine || undefined })) };
  if (mine) {
    const [rank] = (await redis([["ZRANK", `lb:${key}`, mine]])) as [number | null];
    if (rank !== null) Object.assign(out, { rank: rank + 1, mine: JSON.parse(mine) as Entry });
  }
  return out;
}

/** Adds this device's result to a rope's ranking (a device's first result stays: no retries). */
export async function enter(key: string, device: string, x: Entry): Promise<Board> {
  const member = JSON.stringify(x);
  const [isNew] = (await redis([["HSETNX", `lbd:${key}`, device, member]])) as [number];
  if (isNew)
    await redis([
      ["ZADD", `lb:${key}`, score(x), member],
      ["EXPIRE", `lb:${key}`, TTL],
      ["EXPIRE", `lbd:${key}`, TTL],
    ]);
  return board(key, device);
}

/** How many players finished each rope (for the "your ropes" list). */
export async function counts(keys: string[]): Promise<Record<string, number>> {
  const res = (await redis(keys.map((k) => ["ZCARD", `lb:${k}`]))) as number[];
  return Object.fromEntries(keys.map((k, i) => [k, res[i]]));
}
