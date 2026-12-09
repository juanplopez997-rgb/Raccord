import { dayKey, dayKeyOf, yesterdayKey, type Game, type GameId, type RopeGame } from "./game";
import type { Match } from "./match";

// Everything lives in this browser. With an account (optional), what's worth keeping is also copied to
// it, and from it to the player's other devices (see lib/sync).
export const PREFIX = "dissolve:";
/** Called after each save, so a signed-in player's account gets the change. */
let saved: ((key: string, value: unknown) => void) | null = null;
export const onSaved = (fn: typeof saved) => {
  saved = fn;
};
export const notifySaved = (key: string, value: unknown) => saved?.(key, value);
function get<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(PREFIX + key);
    return v == null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}
function set(key: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable: the game still works, it just doesn't remember */
  }
  notifySaved(key, value);
}

export type Stats = { played: number; won: number; streak: number; best: number; last: string | null; dist: number[] };
const EMPTY: Stats = { played: 0, won: 0, streak: 0, best: 0, last: null, dist: [0, 0, 0, 0, 0] };

export const getStats = (id: GameId) => get<Stats>("stats:" + id, EMPTY);
export const currentStreak = (s: Stats) => (s.last === dayKey() || s.last === yesterdayKey() ? s.streak : 0);

type Saved = { day: string; game: Game };
/** Today's daily game: finished or in progress. */
export function loadDaily(id: GameId): Game | null {
  const done = get<Saved | null>("day:" + id, null);
  if (done && done.day === dayKey()) return done.game;
  const cur = get<Saved | null>("cur:" + id, null);
  return cur && cur.day === dayKey() ? cur.game : null;
}
export const todaysResult = (id: GameId): Game | null => {
  const done = get<Saved | null>("day:" + id, null);
  return done && done.day === dayKey() ? done.game : null;
};
/** The day a daily belongs to: the one it was dealt on, even if it's played past midnight. */
const dayOf = (g: Game) => (g.num ? dayKeyOf(g.num) : dayKey());
export const saveProgress = (g: Game) => set("cur:" + g.kind, { day: dayOf(g), game: g });

/** Records a finished daily game once, for the day it belongs to. Returns the game marked as saved. */
export function recordDaily(g: Game): Game {
  if (!g.daily || g.saved || g.state === "play" || !g.result) return g;
  const day = dayOf(g);
  const s = { ...getStats(g.kind) };
  s.dist = [...s.dist];
  s.played++;
  // the streak moves only forward in time (a daily can't be recorded after a later one, but be safe)
  const latest = !s.last || day > s.last;
  if (g.state === "win") {
    s.won++;
    if (latest) s.streak = s.last === (g.num ? dayKeyOf(g.num - 1) : yesterdayKey()) ? s.streak + 1 : 1;
    s.best = Math.max(s.best, s.streak);
    s.dist[g.result.bucket]++;
  } else {
    if (latest) s.streak = 0;
    s.dist[4]++;
  }
  if (latest) s.last = day;
  const saved = { ...g, saved: true };
  set("stats:" + g.kind, s);
  set("day:" + g.kind, { day, game: saved });
  set("cur:" + g.kind, null);
  return saved;
}

/** Custom ropes are kept per link, finished or not, so a link can't be replayed for a better score. */
export const loadCustom = (key: string) => get<Game | null>("custom:" + key, null);
export const saveCustom = (g: Game) => g.kind === "rope" && g.custom && set("custom:" + g.custom, g);

/** Ropes this device created (copied or played from the creator): k key, n name, a both actors' names
    (of the first rope, for a match), m how many ropes when it's a match. */
export type Made = { k: string; n?: string; a: [string, string]; at: number; m?: number };
export const loadMade = () => get<Made[]>("made", []);
export const addMade = (m: Made) => set("made", [m, ...loadMade().filter((x) => x.k !== m.k)].slice(0, 30));

/** Custom ropes played on this device, most recent first. */
export function playedCustom(): RopeGame[] {
  const out: RopeGame[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k?.startsWith(PREFIX + "custom:")) continue;
      const g = get<Game | null>(k.slice(PREFIX.length), null);
      if (g?.kind === "rope" && g.custom) out.push(g);
    }
  } catch {
    /* storage blocked */
  }
  return out.sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
}

/** Matches are kept per link too, finished or not: a match can't be replayed for a better total. */
export const loadMatch = (key: string) => get<Match | null>("match:" + key, null);
export const saveMatch = (m: Match) => set("match:" + m.key, m);

/** Matches played on this device, most recent first. */
export function playedMatches(): Match[] {
  const out: Match[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k?.startsWith(PREFIX + "match:")) continue;
      const m = get<Match | null>(k.slice(PREFIX.length), null);
      if (m?.kind === "match") out.push(m);
    }
  } catch {
    /* storage blocked */
  }
  return out.sort((a, b) => b.startedAt - a.startedAt);
}

/** How the player does in challenges (custom ropes and every rope of a match), worked out from the games
    kept per link, so it counts everything already played. Free play stays out: a rope you can't solve
    can be shuffled away, which would make the numbers look better than they are. */
export type ChallengeStats = { played: number; won: number; dist: number[]; weird: number | null; place: number | null };
export function challengeStats(): ChallengeStats {
  const done = (g: RopeGame) => g.state !== "play" && !!g.result;
  const customs = playedCustom().filter(done);
  const matches = playedMatches();
  const ropes = [...customs, ...matches.flatMap((m) => m.ropes.filter(done))];
  const dist = [0, 0, 0, 0, 0];
  for (const g of ropes) dist[g.state === "win" ? Math.min(g.result!.bucket, 3) : 4]++;
  const weirds = ropes.flatMap((g) => (g.state === "win" && g.result!.weird !== undefined ? [g.result!.weird] : []));
  const places = [...customs.map((g) => g.place?.[0]), ...matches.map((m) => m.place?.[0])].filter((p): p is number => !!p);
  return {
    played: ropes.length,
    won: ropes.filter((g) => g.state === "win").length,
    dist,
    weird: weirds.length ? Math.round(weirds.reduce((a, b) => a + b, 0) / weirds.length) : null,
    place: places.length ? Math.min(...places) : null,
  };
}

export const seenHelp = () => get("seenHelp", false);
export const markHelpSeen = () => set("seenHelp", true);
