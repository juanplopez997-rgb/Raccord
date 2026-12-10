// Server side of accounts: a player's saved data, in the same Upstash Redis as the rankings.
// One hash per account, u:<account id>, field = sync key (see lib/sync-merge), value = JSON.
// Never import this from a client component.
import { claimNick, releaseNick, redis } from "./rank-server";
import { isSyncKey, merge } from "./sync-merge";

const hash = (uid: string) => `u:${uid}`;
const MAX_ITEMS = 400; // per request
const MAX_VALUE = 60_000; // bytes of JSON per item: a finished match of 10 ropes is far smaller

export type Items = Record<string, unknown>;

export async function load(uid: string): Promise<Items> {
  const [flat] = (await redis([["HGETALL", hash(uid)]])) as [string[] | null];
  const out: Items = {};
  for (let i = 0; flat && i < flat.length; i += 2) {
    try {
      out[flat[i]] = JSON.parse(flat[i + 1]);
    } catch {
      /* skip a broken value */
    }
  }
  return out;
}

/** Keeps only the keys an account stores, with values of a sane size. */
export function clean(raw: unknown): Items {
  const out: Items = {};
  if (typeof raw !== "object" || raw === null) return out;
  for (const [k, v] of Object.entries(raw).slice(0, MAX_ITEMS)) {
    if (!isSyncKey(k) || v === null || v === undefined) continue;
    if (k === "nick" ? typeof v !== "string" || v.length > 40 : JSON.stringify(v).length > MAX_VALUE) continue;
    out[k] = v;
  }
  return out;
}

/** Joins what a device sends with what the account has, saves what changed, returns everything. */
export async function sync(uid: string, incoming: Items): Promise<Items> {
  const stored = await load(uid);
  const out = { ...stored };
  const changed: string[] = [];
  for (const [k, v] of Object.entries(incoming)) {
    const m = merge(k, stored[k], v);
    const s = JSON.stringify(m);
    if (s !== JSON.stringify(stored[k])) changed.push(k, s);
    out[k] = m;
  }
  if (changed.length) await redis([["HSET", hash(uid), ...changed]]);
  // the username: taken for the account if nobody has it (a taken one is caught when entering a ranking)
  if (typeof out.nick === "string" && out.nick.trim()) await claimNick(out.nick, [hash(uid)]).catch(() => false);
  return out;
}

export async function remove(uid: string) {
  await redis([["DEL", hash(uid)]]);
  await releaseNick(hash(uid));
}
