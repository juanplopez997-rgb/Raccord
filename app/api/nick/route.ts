import { NextResponse } from "next/server";
import { accountId } from "@/auth";
import { claimNick, cleanNick, hasDb } from "@/lib/rank-server";

const DEVICE_RE = /^[a-z0-9-]{8,40}$/i;

// POST /api/nick { nick, device } → takes the username for this player (the signed-in account, else the
// device); 409 when someone else has it. Names are unique without minding case or accents.
export async function POST(req: Request) {
  if (!hasDb()) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  try {
    const b = (await req.json()) as Record<string, unknown>;
    const nick = cleanNick(b.nick), device = String(b.device ?? "");
    const uid = await accountId();
    const ids = [...(uid ? [`u:${uid}`] : []), ...(DEVICE_RE.test(device) ? [device] : [])];
    if (!nick || !ids.length) return NextResponse.json({ error: "Bad name" }, { status: 400 });
    if (!(await claimNick(nick, ids))) return NextResponse.json({ error: "Name taken" }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unavailable" }, { status: 502 });
  }
}
