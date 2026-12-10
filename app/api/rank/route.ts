import { NextResponse } from "next/server";
import { accountId } from "@/auth";
import { board, cleanPath, counts, enter, hasDb, isKey, MATCH_KEY_RE, pathOf, toEntry, type Ids } from "@/lib/rank-server";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };
const DEVICE_RE = /^[a-z0-9-]{8,40}$/i;

/** The signed-in account first (one entry per account), then the device (players without an account). */
async function ids(device: string): Promise<Ids> {
  const uid = await accountId();
  return [...(uid ? [`u:${uid}`] : []), ...(DEVICE_RE.test(device) ? [device] : [])];
}

// A key is a rope's (<from>-<to>[-0]) or a match's (several of those joined by dots, see lib/match).
// GET /api/rank?key=<key>&device=<id>  → the ranking and this player's place
// GET /api/rank?keys=<key>,<key>...    → how many finished each one
// GET /api/rank?key=<key>&device=<id>&path=<entry id> → the films that entry used (to players in the ranking)
export async function GET(req: Request) {
  if (!hasDb()) return NextResponse.json({ error: "Ranking not configured" }, { status: 503 });
  const p = new URL(req.url).searchParams;
  try {
    const many = p.get("keys");
    if (many !== null) {
      const keys = [...new Set(many.split(","))].filter(isKey).slice(0, 60);
      return NextResponse.json({ counts: keys.length ? await counts(keys) : {} }, NO_STORE);
    }
    const key = p.get("key") ?? "";
    if (!isKey(key)) return NextResponse.json({ error: "Bad rope" }, { status: 400 });
    const e = p.get("path");
    if (e !== null) {
      const path = await pathOf(key, await ids(p.get("device") ?? ""), e);
      if (path === null) return NextResponse.json({ error: "Finish it first" }, { status: 403 });
      return NextResponse.json({ path }, NO_STORE);
    }
    return NextResponse.json(await board(key, await ids(p.get("device") ?? "")), NO_STORE);
  } catch {
    return NextResponse.json({ error: "Ranking unavailable" }, { status: 502 });
  }
}

// POST /api/rank { key, device, nick, films, weird, ms, hints, path } → enters the ranking, returns it
// (409 when the nickname is someone else's)
export async function POST(req: Request) {
  if (!hasDb()) return NextResponse.json({ error: "Ranking not configured" }, { status: 503 });
  try {
    const b = (await req.json()) as Record<string, unknown>;
    const key = String(b.key ?? ""), device = String(b.device ?? "");
    const entry = toEntry(b, MATCH_KEY_RE.test(key));
    if (!isKey(key) || !DEVICE_RE.test(device) || !entry) return NextResponse.json({ error: "Bad entry" }, { status: 400 });
    const out = await enter(key, await ids(device), entry, cleanPath(b.path, key));
    if (out === "taken") return NextResponse.json({ error: "Name taken" }, { status: 409 });
    return NextResponse.json(out, NO_STORE);
  } catch {
    return NextResponse.json({ error: "Ranking unavailable" }, { status: 502 });
  }
}
