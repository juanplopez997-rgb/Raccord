// What an account keeps, and how two copies of the same thing (this device's and the account's) are
// joined. Shared by the server (lib/account-server.ts) and the browser (lib/sync.ts); no imports, so
// it stays small on both sides.
//
// Keys are the device's localStorage keys without the "dissolve:" prefix:
//   made              the ropes and matches you created (newest first, 30 at most)
//   custom:<key>      a custom rope you played, finished or not
//   match:<key>       a match you played
//   stats:<game>      a daily game's numbers and streak
//   day:<game>        today's finished daily game (so another device knows you already played)
//   nick              your ranking nickname (a plain string)

const ROPE = "\\d{1,9}-\\d{1,9}(-0)?";
const MATCH = "\\d{1,9}-\\d{1,9}(\\.\\d{1,9}-\\d{1,9}){1,9}(\\.0)?";
export const SYNC_KEY_RE = new RegExp(`^(made|nick|stats:(rope|director)|day:(rope|director)|custom:${ROPE}|match:${MATCH})$`);
export const isSyncKey = (k: string) => SYNC_KEY_RE.test(k);
export const MADE_MAX = 30;

type Obj = Record<string, unknown>;
type Made = { k: string; at: number };
type Placed = { ranked?: boolean; place?: [number, number] };

const obj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const len = (v: unknown) => (Array.isArray(v) ? v.length : 0);

/** How far a custom rope or match got: a finished one beats one in play, then the one with more moves.
    Two finished ones are a tie, whatever their films: the first result stands. */
function progress(k: string, v: Obj): number {
  if (k.startsWith("custom:")) return v.state !== "play" ? 1e6 : len(v.chain);
  if (v.done) return 1e6;
  const ropes = Array.isArray(v.ropes) ? (v.ropes as Obj[]) : [];
  const last = ropes[ropes.length - 1];
  return ropes.length * 1e3 + (last ? (last.state !== "play" ? 500 : 0) + len(last.chain) : 0);
}

/** A custom rope's or match's key ("custom:…", "match:…"), as kept by the account. */
export const isGameKey = (k: string) => k.startsWith("custom:") || k.startsWith("match:");

/** Whether copy a of a custom rope or match got further than copy b (finished on another device, say). */
export const further = (k: string, a: unknown, b: unknown) =>
  obj(a) && (!obj(b) || progress(k, a) > progress(k, b));

/** Joins the account's copy (a) with the one a device sends (b). The result is what both keep. */
export function merge(k: string, a: unknown, b: unknown): unknown {
  if (a === undefined || a === null) return b;
  if (b === undefined || b === null) return a;
  if (k === "nick") return typeof b === "string" && b.trim() ? b : a;
  if (k === "made") {
    if (!Array.isArray(a) || !Array.isArray(b)) return Array.isArray(b) ? b : a;
    const seen = new Map<string, Made>();
    for (const x of [...a, ...b] as Made[]) if (obj(x) && typeof x.k === "string" && !seen.has(x.k)) seen.set(x.k, x);
    return [...seen.values()].sort((x, y) => (y.at ?? 0) - (x.at ?? 0)).slice(0, MADE_MAX);
  }
  if (!obj(a) || !obj(b)) return a;
  if (k.startsWith("stats:")) {
    // the device with more games played is the fuller record; the best streak is the best of both
    const [base, other] = Number(b.played ?? 0) > Number(a.played ?? 0) ? [b, a] : [a, b];
    return { ...base, best: Math.max(Number(base.best ?? 0), Number(other.best ?? 0)) };
  }
  if (k.startsWith("day:")) return String(b.day ?? "") > String(a.day ?? "") ? b : a;
  // a custom rope or a match: keep the one that got further (the account's on a tie, so a finished
  // result never changes), but remember any ranking entry and the latest place seen on either side
  const keep = progress(k, b) > progress(k, a) ? b : a;
  const pa = a as Placed, pb = b as Placed;
  const place = !pa.place ? pb.place : !pb.place ? pa.place : pb.place[1] >= pa.place[1] ? pb.place : pa.place;
  return { ...keep, ...(pa.ranked || pb.ranked ? { ranked: true } : {}), ...(place ? { place } : {}) };
}
