// Client side of the custom-rope rankings (see lib/rank-server.ts). No accounts: a random id per
// device keeps one entry per rope, and the last nickname used is remembered.
import type { RopeGame } from "./game";

export type Entry = { n: string; f: number; w: number; t: number; h: number; e: string; me?: boolean };
export type Board = { total: number; top: Entry[]; rank?: number; mine?: Entry };

const DEVICE = "dissolve:device", NICK = "dissolve:nick";
const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* blocked storage: works for this visit */
  }
};

export function deviceId(): string {
  let id = read(DEVICE);
  if (!id) write(DEVICE, (id = crypto.randomUUID()));
  return id;
}
export const savedNick = () => read(NICK) ?? "";
export const NICK_MAX = 20;

/** null: rankings aren't set up on this server (no database), so the UI stays out of the way. */
export async function getBoard(key: string): Promise<Board | null> {
  const r = await fetch(`/api/rank?key=${key}&device=${deviceId()}`, { cache: "no-store" });
  if (r.status === 503) return null;
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export async function enterBoard(g: RopeGame, nick: string): Promise<Board | null> {
  write(NICK, nick);
  const r = await fetch("/api/rank", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      key: g.custom, device: deviceId(), nick,
      films: g.chain.length, weird: g.result?.weird ?? 0, ms: g.result?.ms ?? 0, hints: g.hints,
    }),
  });
  if (r.status === 503) return null;
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** How many finished each rope; empty when rankings aren't available. */
export async function getCounts(keys: string[]): Promise<Record<string, number>> {
  if (!keys.length) return {};
  try {
    const r = await fetch(`/api/rank?keys=${keys.join(",")}`, { cache: "no-store" });
    return r.ok ? ((await r.json()) as { counts: Record<string, number> }).counts : {};
  } catch {
    return {};
  }
}
