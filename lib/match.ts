// A match ("partida"): several custom ropes behind one link (?p=<a>-<b>.<c>-<d>...[.0], ".0" meaning no
// hints, plus &n=<name>). Players go through them in order; the fewest films in total wins. Losing a rope
// adds a penalty, its shortest path + 3 films, and the match goes on. Each hint counts as one more film. Like custom ropes, nothing is stored
// on a server but the ranking: the link is the match.
import { personName } from "./catalog";
import { cleanName } from "./custom";
import { clock, newCustomRope, type RopeGame } from "./game";

export const MATCH_MIN = 2;
export const MATCH_MAX = 10;
/** Films added for a lost rope, on top of its shortest path. */
export const PENALTY = 3;

export type Match = {
  kind: "match";
  /** The part of the link after ?p= */
  key: string;
  name?: string;
  noHints: boolean;
  pairs: [number, number][];
  /** The ropes played so far, in order; the last one may still be in play. */
  ropes: RopeGame[];
  /** The player moved on from the last rope to the match's result. */
  done?: boolean;
  /** This device entered the match's ranking, and the place it had when last seen [place, players]. */
  ranked?: boolean;
  place?: [number, number];
  startedAt: number;
};

export const MATCH_RE = /^\d{1,9}-\d{1,9}(\.\d{1,9}-\d{1,9}){1,9}(\.0)?$/;

export const matchKey = (pairs: [number, number][], noHints = false) =>
  pairs.map(([a, b]) => `${a}-${b}`).join(".") + (noHints ? ".0" : "");

export function parseMatchKey(s: string | null): { pairs: [number, number][]; noHints: boolean } | null {
  if (!s || !MATCH_RE.test(s)) return null;
  const parts = s.split(".");
  const noHints = parts[parts.length - 1] === "0";
  const pairs = (noHints ? parts.slice(0, -1) : parts).map((p) => p.split("-").map(Number) as [number, number]);
  if (pairs.length < MATCH_MIN || pairs.length > MATCH_MAX || pairs.some(([a, b]) => !a || !b || a === b)) return null;
  return { pairs, noHints };
}

export const matchLink = (origin: string, key: string, name?: string) =>
  `${origin}/?p=${key}${cleanName(name) ? `&n=${encodeURIComponent(cleanName(name))}` : ""}`;

export function newMatch(key: string, name = ""): Match | null {
  const k = parseMatchKey(key);
  if (!k) return null;
  return { kind: "match", key, ...(cleanName(name) ? { name: cleanName(name) } : {}), noHints: k.noHints, pairs: k.pairs, ropes: [], startedAt: Date.now() };
}

/** Rope i of a match, ready to play (its actors must be loaded first: see ensurePerson). */
export function matchRope(m: Match, i: number): RopeGame {
  const [a, b] = m.pairs[i];
  const g = newCustomRope(a, b, m.noHints, m.name ?? "");
  delete g.custom;
  return { ...g, match: [i, m.pairs.length] };
}

/** What a rope adds to the match: its films if won, its shortest path + 3 if lost; each hint adds one more. */
export const ropeScore = (g: RopeGame) => (g.state === "win" ? g.chain.length : (g.best || PENALTY) + PENALTY) + g.hints;
/** How long a finished rope took. */
const ropeMs = (g: RopeGame) => g.result?.ms ?? Math.max(0, (g.result?.at ?? Date.now()) - (g.startedAt ?? Date.now()));

export const matchOver = (m: Match) => m.ropes.length === m.pairs.length && m.ropes.every((g) => g.state !== "play");

/** Totals the ranking compares: films, weirdness (average of the won ropes), time and hints. */
export function matchTotals(m: Match) {
  const done = m.ropes.filter((g) => g.state !== "play");
  const won = done.filter((g) => g.state === "win" && g.result?.weird !== undefined);
  return {
    films: done.reduce((s, g) => s + ropeScore(g), 0),
    weird: won.length ? Math.round(won.reduce((s, g) => s + g.result!.weird!, 0) / won.length) : 0,
    ms: done.reduce((s, g) => s + ropeMs(g), 0),
    hints: done.reduce((s, g) => s + g.hints, 0),
    lost: done.length - done.filter((g) => g.state === "win").length,
  };
}

/** The spoiler-free result for chats: the match, one group of squares per rope, the total, the link. */
export function matchShareText(m: Match, lang: "en" | "es", url: string): string {
  const es = lang === "es";
  const n = m.pairs.length;
  const ropes = es ? `${n} sogas` : `${n} ropes`;
  const head = m.name ? `Raccord · ${m.name} (${ropes})` : es ? `Raccord · Partida de ${ropes}` : `Raccord · Match of ${ropes}`;
  const squares = m.ropes
    .map((g) => (g.state === "win" ? g.chain.map((_, i) => (i < g.best ? "🟩" : "🟨")).join("") : "✕") + "💡".repeat(g.hints))
    .join(" ");
  const t = matchTotals(m);
  const films = `${t.films} ${es ? (t.films === 1 ? "película" : "películas") : t.films === 1 ? "film" : "films"}`;
  const place = m.place && m.place[1] > 1 ? (es ? `Voy ${m.place[0]}.º de ${m.place[1]}. ` : `I'm #${m.place[0]} of ${m.place[1]}. `) : "";
  return `${head}\n${squares}  ${films} · ${clock(t.ms)}\n${place}${es ? "¿Te animás?" : "Your turn:"} ${matchLink(url, m.key, m.name)}`;
}

/** Both actors' names of each rope: from the ropes played, else from the catalog. */
export const pairNames = (m: Match) =>
  m.pairs.map(([a, b], i) => m.ropes[i]?.names ?? [personName(a), personName(b)]) as [string, string][];
