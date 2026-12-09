// Client side of the custom-rope and match rankings (see lib/rank-server.ts). A random id per device
// keeps one entry per rope or match (one per account when signed in: the server knows from the
// session cookie), and the last nickname used is remembered.
import { notifySaved } from "./storage";

export type Entry = { n: string; f: number; w: number; t: number; h: number; e: string; me?: boolean };
export type Board = { total: number; top: Entry[]; rank?: number; mine?: Entry };
/** What a finished rope or match sends: films, weirdness, ms, hints. */
export type Score = { films: number; weird: number; ms: number; hints: number };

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

export async function enterBoard(key: string, s: Score, nick: string): Promise<Board | null> {
  write(NICK, nick);
  notifySaved("nick", nick);
  const r = await fetch("/api/rank", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, device: deviceId(), nick, ...s }),
  });
  if (r.status === 503) return null;
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** How many finished each rope or match; empty when rankings aren't available. */
export async function getCounts(keys: string[]): Promise<Record<string, number>> {
  if (!keys.length) return {};
  try {
    const r = await fetch(`/api/rank?keys=${keys.join(",")}`, { cache: "no-store" });
    return r.ok ? ((await r.json()) as { counts: Record<string, number> }).counts : {};
  } catch {
    return {};
  }
}
