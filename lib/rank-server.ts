// Server-side ranking of custom ropes, on Upstash Redis (connected from Vercel's Storage tab, which sets
// KV_REST_API_URL / KV_REST_API_TOKEN). Never import this from a client component.
//
// Per rope key:  lb:<key>   sorted set, lower score = better place; the member is the entry itself (JSON)
//                lbd:<key>  hash player -> member, so each player enters a rope once. The player is
//                           "u:<account id>" when signed in, else the device's random id.
//                lbp:<key>  hash entry id -> the films used (see cleanPath), shown only to players
//                           who are in the ranking themselves, so it can't spoil the rope.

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

/** n: nickname, f: films (each hint already counted as one), w: weirdness, t: ms, h: hints, e: entry id,
    p: the films used were kept (entries from before that have none) */
export type Entry = { n: string; f: number; w: number; t: number; h: number; e: string; p?: 1 };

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

const ROPE_PATH = /^(\d{1,9}\.\d{1,9}\.\d{1,9}(,\d{1,9}\.\d{1,9}\.\d{1,9}){0,49})?$/;
const ENTRY_RE = /^[a-f0-9-]{8}$/;

/** The films a player used, as sent: one rope per key pair, "|" between ropes, "," between steps,
    each step "<from>.<film>.<to>". "" if it doesn't fit the key. */
export function cleanPath(v: unknown, key: string): string {
  if (typeof v !== "string" || v.length > 12_000) return "";
  const ropes = v.split("|");
  const pairs = key.split(".").filter((p) => p !== "0").length;
  return ropes.length === pairs && ropes.every((r) => ROPE_PATH.test(r)) && ropes.some(Boolean) ? v : "";
}

export type Board = { total: number; top: (Entry & { me?: boolean })[]; rank?: number; mine?: Entry };

/** Who is asking: the signed-in account ("u:<id>") first, then this device's random id. An entry is
    found under either; one made before signing in becomes the account's too. */
export type Ids = string[];

/** This player's entry in a rope's ranking, if any (linking a device's entry to the account). */
async function mineOf(key: string, ids: Ids): Promise<string | null> {
  if (!ids.length) return null;
  const found = (await redis([["HMGET", `lbd:${key}`, ...ids]])) as [(string | null)[]];
  const mine = found[0].find((x) => x) ?? null;
  if (mine && ids[0].startsWith("u:") && !found[0][0]) await redis([["HSETNX", `lbd:${key}`, ids[0], mine]]);
  return mine;
}

/** The rope's top 10, how many finished it, and where this player stands. */
export async function board(key: string, ids: Ids = []): Promise<Board> {
  const [[total, top], mine] = await Promise.all([
    redis([["ZCARD", `lb:${key}`], ["ZRANGE", `lb:${key}`, 0, TOP - 1]]) as Promise<[number, string[]]>,
    mineOf(key, ids),
  ]);
  const out: Board = { total, top: top.map((m) => ({ ...(JSON.parse(m) as Entry), me: m === mine || undefined })) };
  if (mine) {
    const [rank] = (await redis([["ZRANK", `lb:${key}`, mine]])) as [number | null];
    if (rank !== null) Object.assign(out, { rank: rank + 1, mine: JSON.parse(mine) as Entry });
  }
  return out;
}

// Usernames are unique: the first player to use one (in Stats, or entering a ranking) owns it.
//   nicks   hash  name, folded (lower case, no accents) -> its owner ("u:<account id>" or a device id)
//   nickof  hash  owner -> their name, folded, so changing names frees the old one

/** A name as compared for uniqueness: "Juán" and "juan" are the same name. */
export const foldNick = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Takes this name for the player (ids: account first, then device). false: someone else has it.
    A name a device took moves to its account once signed in there. */
export async function claimNick(nick: string, ids: Ids): Promise<boolean> {
  const k = foldNick(nick);
  if (!k || !ids.length) return false;
  const me = ids[0];
  const [, owner, old] = (await redis([
    ["HSETNX", "nicks", k, me],
    ["HGET", "nicks", k],
    ["HGET", "nickof", me],
  ])) as [number, string, string | null];
  if (!ids.includes(owner)) return false;
  const cmds: (string | number)[][] = [];
  if (owner !== me) cmds.push(["HSET", "nicks", k, me], ["HDEL", "nickof", owner]);
  if (old !== k) {
    cmds.push(["HSET", "nickof", me, k]);
    if (old && (await redis([["HGET", "nicks", old]]))[0] === me) cmds.push(["HDEL", "nicks", old]);
  }
  if (cmds.length) await redis(cmds);
  return true;
}

/** Frees the player's name (deleting the account). */
export async function releaseNick(owner: string) {
  const [k] = (await redis([["HGET", "nickof", owner]])) as [string | null];
  if (!k) return;
  const [cur] = (await redis([["HGET", "nicks", k]])) as [string | null];
  await redis([...(cur === owner ? [["HDEL", "nicks", k]] : []), ["HDEL", "nickof", owner]]);
}

/** Adds this player's result to a rope's ranking. The first result stays (no retries), and an account
    has one entry whatever device it plays on. "taken": the nickname belongs to someone else. */
export async function enter(key: string, ids: Ids, x: Entry, path = ""): Promise<Board | "taken"> {
  if (!(await mineOf(key, ids))) {
    if (!(await claimNick(x.n, ids))) return "taken";
    if (path) x = { ...x, p: 1 };
    const member = JSON.stringify(x);
    const [isNew] = (await redis([["HSETNX", `lbd:${key}`, ids[0], member]])) as [number];
    if (isNew)
      await redis([
        ["ZADD", `lb:${key}`, score(x), member],
        ["EXPIRE", `lb:${key}`, TTL],
        ["EXPIRE", `lbd:${key}`, TTL],
        ...(path ? [["HSET", `lbp:${key}`, x.e, path], ["EXPIRE", `lbp:${key}`, TTL]] : []),
      ]);
  }
  return board(key, ids);
}

/** Another entry's films: only for a player who is in this ranking too (null: not yet; "": not kept). */
export async function pathOf(key: string, ids: Ids, e: string): Promise<string | null> {
  if (!ENTRY_RE.test(e) || !(await mineOf(key, ids))) return null;
  const [path] = (await redis([["HGET", `lbp:${key}`, e]])) as [string | null];
  return path ?? "";
}

/** How many players finished each rope (for the "your ropes" list). */
export async function counts(keys: string[]): Promise<Record<string, number>> {
  const res = (await redis(keys.map((k) => ["ZCARD", `lb:${k}`]))) as number[];
  return Object.fromEntries(keys.map((k, i) => [k, res[i]]));
}
