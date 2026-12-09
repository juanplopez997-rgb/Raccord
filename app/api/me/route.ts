import { NextResponse } from "next/server";
import { accountId } from "@/auth";
import { clean, load, remove, sync } from "@/lib/account-server";
import { hasDb } from "@/lib/rank-server";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

// The signed-in player's saved ropes, matches, results and streaks (see lib/sync-merge).
// GET    → { items }
// POST   { items } → joins them with the account's, returns everything { items }
// DELETE → deletes the account's data
async function who() {
  if (!hasDb()) return { error: NextResponse.json({ error: "Accounts not configured" }, { status: 503 }) };
  const uid = await accountId();
  if (!uid) return { error: NextResponse.json({ error: "Not signed in" }, { status: 401 }) };
  return { uid };
}

export async function GET() {
  const { uid, error } = await who();
  if (!uid) return error;
  try {
    return NextResponse.json({ items: await load(uid) }, NO_STORE);
  } catch {
    return NextResponse.json({ error: "Unavailable" }, { status: 502 });
  }
}

export async function POST(req: Request) {
  const { uid, error } = await who();
  if (!uid) return error;
  try {
    const b = (await req.json()) as { items?: unknown };
    return NextResponse.json({ items: await sync(uid, clean(b.items)) }, NO_STORE);
  } catch {
    return NextResponse.json({ error: "Unavailable" }, { status: 502 });
  }
}

export async function DELETE() {
  const { uid, error } = await who();
  if (!uid) return error;
  try {
    await remove(uid);
    return NextResponse.json({ ok: true }, NO_STORE);
  } catch {
    return NextResponse.json({ error: "Unavailable" }, { status: 502 });
  }
}
