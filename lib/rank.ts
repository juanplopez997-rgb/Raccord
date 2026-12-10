// Client side of the custom-rope and match rankings (see lib/rank-server.ts). A random id per device
// keeps one entry per rope or match (one per account when signed in: the server knows from the
// session cookie), and the last nickname used is remembered.
import type { Step } from "./game";
import { notifySaved } from "./storage";

/** p: the films this entry used can be seen (entries from before that was kept have none). */
export type Entry = { n: string; f: number; w: number; t: number; h: number; e: string; p?: 1; me?: boolean };
export type Board = { total: number; top: Entry[]; rank?: number; mine?: Entry };
/** What a finished rope or match sends: films, weirdness, ms, hints, and the films used (see packPath). */
export type Score = { films: number; weird: number; ms: number; hints: number; path?: string };

/** The films used in each rope, as the ranking keeps them: "|" between ropes, "," between steps. */
export const packPath = (ropes: Step[][]) => ropes.map((c) => c.map((s) => `${s.from}.${s.movie}.${s.to}`).join(",")).join("|");
const stepsOf = (path: string): Step[][] =>
  path.split("|").map((r) => (r ? r.split(",").map((s) => {
    const [from, movie, to] = s.split(".").map(Number);
    return { from, movie, to };
  }) : []));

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

// The nickname is also the account's username. "ok" here: this device's one is the account's, so
// a full sync doesn't send it (an old phone would otherwise undo a change made on the computer)
// and takes the account's instead. Anything else (a change made here, or a device from before
// accounts) is sent as the new one.
const NICK_SYNC = "dissolve:nickSync";
export const nickIsNew = () => read(NICK_SYNC) !== "ok";
export const markNickSynced = () => write(NICK_SYNC, "ok");
export const markNickNew = () => {
  try {
    localStorage.removeItem(NICK_SYNC);
  } catch {
    /* blocked storage */
  }
};

/** A nickname chosen here: kept, and sent to the account as the new one when it changed. */
export function saveNick(nick: string) {
  if (nick === savedNick()) return;
  write(NICK, nick);
  markNickNew();
  notifySaved("nick", nick);
}

/** null: rankings aren't set up on this server (no database), so the UI stays out of the way. */
export async function getBoard(key: string): Promise<Board | null> {
  const r = await fetch(`/api/rank?key=${key}&device=${deviceId()}`, { cache: "no-store" });
  if (r.status === 503) return null;
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** Thrown when the nickname belongs to someone else (usernames are unique). */
export class NameTaken extends Error {}

export async function enterBoard(key: string, s: Score, nick: string): Promise<Board | null> {
  const r = await fetch("/api/rank", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, device: deviceId(), nick, ...s }),
  });
  if (r.status === 409) throw new NameTaken();
  if (r.status === 503) return null;
  if (!r.ok) throw new Error(String(r.status));
  saveNick(nick);
  return r.json();
}

/** Takes a username for this player and keeps it here. Throws NameTaken if someone else has it. */
export async function claimName(nick: string) {
  const r = await fetch("/api/nick", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nick, device: deviceId() }),
  });
  if (r.status === 409) throw new NameTaken();
  if (!r.ok && r.status !== 503) throw new Error(String(r.status)); // 503: no database, names stay local
  saveNick(nick);
}

/** The films another player used, rope by rope: only for players in that ranking themselves.
    null: none were kept for that entry. */
export async function getPath(key: string, entry: string): Promise<Step[][] | null> {
  const r = await fetch(`/api/rank?key=${key}&device=${deviceId()}&path=${entry}`, { cache: "no-store" });
  if (!r.ok) throw new Error(String(r.status));
  const { path } = (await r.json()) as { path: string };
  return path ? stepsOf(path) : null;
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
