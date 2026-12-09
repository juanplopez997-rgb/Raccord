import { actressPool, argentineActresses, argentinePool, baseGraph, dailyDirectors, directedAll, filmographies, genderOf, liveGraph, movieById, moviesByActor, personName, ropePool, type Graph } from "./catalog";
import { ropeLink } from "./custom";

/* ---------- dates and seeds ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const yesterdayKey = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayKey(d);
};
const EPOCH = Date.UTC(2026, 11, 1);
export const dayNumber = () => {
  const d = new Date();
  return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 864e5) + 1;
};
/** The day a daily game belongs to, from its number, written as dayKey writes it. A daily started before
    midnight and finished after it still counts for its own day. */
export const dayKeyOf = (num: number) => {
  const d = new Date(EPOCH + (num - 1) * 864e5);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};
const daySeed = () => {
  const d = new Date();
  return d.getFullYear() * 1e4 + (d.getMonth() + 1) * 100 + d.getDate();
};
function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedFor = (daily: boolean, salt: number) => (daily ? daySeed() : (Math.random() * 1e9) | 0) + salt;

export const starsText = (n: number) => "★".repeat(n) + "☆".repeat(3 - n);
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const initials = (name: string) => name.split(/[\s-]+/).map((w) => w[0]).join(".") + ".";

/** ms: how long a won Rope took, from opening it to the last link (ties are broken by it). */
export type Result = { stars: number; points: number; bucket: number; summary: string; share: string; weird?: number; ms?: number; at?: number }; // at: when the game ended

/** 3:07, or 1:02:07 past an hour. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/* ---------- weirdness ----------
   How far off the beaten track a Rope went, 0 to 100, from TMDB vote counts on a log scale: a film with
   42,000+ votes (Interstellar) is 0, one with 50 or fewer is 100. Argentine films are measured against
   Argentine cinema, which TMDB's mostly foreign voters rate far less: 1,500+ votes (Relatos salvajes,
   El secreto de sus ojos) is 0, 3 or fewer is 100. Each film the player chose counts, and so does each
   actor they jumped to, rated by their best-known film. */
const SCALE = { world: [Math.log(42000), Math.log(50)], ar: [Math.log(1500), Math.log(4)] } as const;
function obscurity(m: { pop: number; ar?: boolean } | undefined): number {
  if (!m) return 1;
  const [top, bottom] = m.ar ? SCALE.ar : SCALE.world;
  return Math.min(1, Math.max(0, (top - Math.log(m.pop + 1)) / (top - bottom)));
}
const actorObscurity = (a: number) => Math.min(1, ...(moviesByActor.get(a) ?? []).map((id) => obscurity(movieById.get(id))));

export function weirdness(g: RopeGame): number | undefined {
  if (!g.chain.length) return undefined;
  const films = g.chain.map((s) => obscurity(movieById.get(s.movie)));
  const actors = g.chain.filter((s) => s.to !== g.target).map((s) => actorObscurity(s.to));
  const all = [...films, ...actors];
  return Math.round((100 * all.reduce((a, b) => a + b, 0)) / all.length);
}
/** A status line, kept language-neutral and worded at render time (lib/i18n). Old saves may hold plain text. */
export type Msg =
  | ""
  | string
  | { k: "dupFilm" | "noLead" | "noPath" }
  | { k: "notInCast"; actor: number; movie: number }
  | { k: "notInFilm"; actor: number; movie: number }
  | { k: "dupActor"; actor: number }
  | { k: "wrongGender"; actor: number; only: Only }
  | { k: "tried"; person: number }
  | { k: "notIt"; person: number; reveal: boolean };
type Base = { daily: boolean; num: number; lives: number; state: "play" | "win" | "lose"; msg: Msg; saved?: boolean; result?: Result };

/* ---------- Rope ---------- */
export type Step = { from: number; movie: number; to: number };
export type RopeGame = Base & {
  kind: "rope";
  start: number;
  target: number;
  cur: number;
  chain: Step[];
  movie: number | null;
  wrong: number;
  hints: number;
  /** The hint shown at actor `at`: a film to use, then who to jump to. `cast`: the film's cast is shown. */
  hint: { at: number; movie: number; actor?: number; cast?: boolean } | null;
  /** 0 when no path was found in the catalog (custom ropes between little-known actors). */
  best: number;
  path: Step[];
  /** Custom rope: "<from>-<to>" (plus "-0" without hints), the part of the link after ?r= */
  custom?: string;
  /** Competition rope: hints are off. */
  noHints?: boolean;
  /** When the rope was first opened (ms since epoch): the clock runs from here, across reloads. */
  startedAt?: number;
  /** Free play drawn from Argentine cinema. */
  ar?: boolean;
  /** Free play through actresses only (1) or actors only (2), ends included. */
  only?: Only;
  /** Custom rope: this device entered its ranking, and the place it had when last seen [place, players]. */
  ranked?: boolean;
  place?: [number, number];
  /** Custom rope: both actors' names, for the list of your ropes (they may not be in the catalog later). */
  names?: [string, string];
  /** Custom rope: the name its creator gave it, carried in the link (&n=). */
  name?: string;
  /** A rope of a match (lib/match): [its index, how many ropes the match has]. */
  match?: [number, number];
};

/** TMDB gender of a one-gender rope: 1 actresses only, 2 actors only. */
export type Only = 1 | 2;

/** The graph seen by a one-gender rope: only actresses (or only actors) link films. */
export function onlyGraph(graph: Graph, only?: Only): Graph {
  if (!only) return graph;
  const ok = (a: number) => genderOf(a) === only;
  return {
    films: { get: (a: number) => (ok(a) ? graph.films.get(a) : undefined), has: (a: number) => ok(a) && graph.films.has(a) },
    cast: { get: (m: number) => graph.cast.get(m)?.filter(ok) },
  };
}
const graphOf = (g: RopeGame) => onlyGraph(liveGraph, g.only);
/** Who can be a link in this rope. */
export const fits = (g: RopeGame, actor: number) => !g.only || genderOf(actor) === g.only;

/** Hints per rope: show the cast, which film to use, who to jump to. */
export const MAX_HINTS = 3;
/** The films a won custom rope counts in its ranking: each hint adds one, so asking never pays off there. */
export const rankedFilms = (g: RopeGame) => g.chain.length + g.hints;

/** Fewest films from actor a to actor b. Hints and custom ropes use everything known by now; new
    puzzles use only the shipped catalog (baseGraph) so the best possible is the same for everyone. */
export function shortestPath(a: number, b: number, exclude: Set<number> = new Set(), graph: Graph = liveGraph): Step[] | null {
  const prev = new Map<number, Step | null>([[a, null]]);
  const queue = [a];
  while (queue.length) {
    const x = queue.shift()!;
    if (x === b) break;
    for (const mid of graph.films.get(x) ?? [])
      if (!exclude.has(mid))
      for (const y of graph.cast.get(mid) ?? [])
        if (!prev.has(y) && graph.films.has(y)) {
          prev.set(y, { from: x, movie: mid, to: y });
          queue.push(y);
        }
  }
  if (!prev.has(b)) return null;
  const path: Step[] = [];
  for (let s = prev.get(b); s; s = prev.get(s.from)) path.unshift(s);
  return path;
}

/** A puzzle between two well-known actors. `ar`: free play drawn from Argentine cinema (needs loadExtra()).
    `only`: free play through actresses only (1) or actors only (2). */
export function newRope(daily: boolean, ar = false, only?: Only): RopeGame {
  const r = rng(seedFor(daily, 0));
  const all = ar ? argentinePool() : ropePool;
  if (!all.length) throw new Error("Could not load Argentine cinema.");
  // actresses have their own pools (the general ones are mostly men); actors use the general ones
  const pool = only === 1 ? (ar ? argentineActresses() : actressPool) : only === 2 ? all.filter((a) => genderOf(a) === 2) : all;
  const graph = onlyGraph(ar ? liveGraph : baseGraph, only);
  for (let i = 0; i < 4000 && pool.length > 1; i++) {
    const a = pool[(r() * pool.length) | 0];
    const b = pool[(r() * pool.length) | 0];
    if (a === b) continue;
    const path = shortestPath(a, b, undefined, graph);
    if (path && path.length >= 2 && path.length <= 3)
      return {
        kind: "rope", daily, num: dayNumber(), lives: 3, state: "play", msg: "",
        start: a, target: b, cur: a, chain: [], movie: null, wrong: 0, hints: 0, hint: null,
        best: path.length, path, startedAt: Date.now(), ...(ar && !daily ? { ar: true } : {}), ...(only && !daily ? { only } : {}),
      };
  }
  throw new Error("Could not build a Rope puzzle from this catalog.");
}

/** A rope between two actors someone picked. Unlike free play it can't be shuffled, only finished or given up. */
export function newCustomRope(a: number, b: number, noHints = false, name = ""): RopeGame {
  const path = shortestPath(a, b) ?? [];
  return {
    kind: "rope", daily: false, num: 0, lives: 3, state: "play", msg: "",
    start: a, target: b, cur: a, chain: [], movie: null, wrong: 0, hints: 0, hint: null,
    best: path.length, path, startedAt: Date.now(), custom: `${a}-${b}${noHints ? "-0" : ""}`, noHints, ...(name ? { name } : {}),
    names: [personName(a), personName(b)],
  };
}

function finishRope(g: RopeGame, win: boolean): RopeGame {
  const n = g.chain.length;
  // No known path: whatever the player found is the best we know of.
  if (win && (!g.best || n < g.best)) g = { ...g, best: n, path: g.chain };
  const tag = g.daily ? ` No. ${g.num}` : " · free play";
  const squares = g.chain.map((_, i) => (i < g.best ? "🟩" : "🟨")).join("") + "💡".repeat(g.hints) + "🟥".repeat(g.wrong);
  const weird = weirdness(g);
  if (!win) return { ...g, state: "lose", result: { stars: 0, points: 0, bucket: 4, summary: "", share: `Raccord · Rope${tag}\n✕ ${squares}`, weird, at: Date.now() } };
  const stars = n === g.best && !g.hints ? 3 : n <= g.best + 1 ? 2 : 1;
  const points = Math.max(50, 1000 - 150 * (n - g.best) - 100 * g.wrong - 120 * g.hints);
  return {
    ...g, state: "win",
    result: {
      stars, points, bucket: Math.min(n - g.best, 3),
      summary: `${plural(n, "film", "films")} (best ${g.best})`,
      share: `Raccord · Rope${tag}\n${starsText(stars)}  ${points} pts\n${squares}`,
      weird,
      at: Date.now(),
      ...(g.startedAt ? { ms: Date.now() - g.startedAt } : {}),
    },
  };
}

export function ropePickMovie(g: RopeGame, movieId: number): RopeGame {
  if (g.state !== "play") return g;
  const m = movieById.get(movieId);
  if (!m) return g;
  if (g.chain.some((s) => s.movie === movieId)) return { ...g, msg: { k: "dupFilm" } };
  if (!m.cast.includes(g.cur)) {
    const next: RopeGame = { ...g, lives: g.lives - 1, wrong: g.wrong + 1, msg: { k: "notInCast", actor: g.cur, movie: movieId } };
    return next.lives < 1 ? finishRope(next, false) : next;
  }
  if (m.cast.includes(g.target))
    return finishRope({ ...g, msg: "", chain: [...g.chain, { from: g.cur, movie: movieId, to: g.target }], cur: g.target }, true);
  return { ...g, msg: "", movie: movieId };
}

/** The player names who they jump to; someone who isn't in the film costs a life. */
export function ropePickActor(g: RopeGame, actorId: number): RopeGame {
  if (g.state !== "play" || g.movie === null) return g;
  if (actorId === g.start || g.chain.some((s) => s.to === actorId)) return { ...g, msg: { k: "dupActor", actor: actorId } };
  // a one-gender rope: naming someone else is a rules slip, not a wrong answer, so no life is lost
  if (g.only && !fits(g, actorId)) return { ...g, msg: { k: "wrongGender", actor: actorId, only: g.only } };
  if (!movieById.get(g.movie)?.cast.includes(actorId)) {
    const next: RopeGame = { ...g, lives: g.lives - 1, wrong: g.wrong + 1, msg: { k: "notInFilm", actor: actorId, movie: g.movie } };
    return next.lives < 1 ? finishRope(next, false) : next;
  }
  return { ...g, chain: [...g.chain, { from: g.cur, movie: g.movie, to: actorId }], cur: actorId, movie: null, msg: "" };
}

export function ropeUndo(g: RopeGame): RopeGame {
  if (g.state !== "play") return g;
  if (g.movie !== null) return { ...g, movie: null, msg: "" };
  if (!g.chain.length) return g;
  const chain = g.chain.slice(0, -1);
  return { ...g, chain, cur: chain.length ? chain[chain.length - 1].to : g.start, msg: "" };
}

/** The actor in a film with the shortest remaining path to the target (the target itself if present). */
function bestActorIn(g: RopeGame, movieId: number): number | null {
  const used = new Set([...g.chain.map((s) => s.movie), movieId]);
  const seen = new Set([g.start, ...g.chain.map((s) => s.to)]);
  let best: number | null = null;
  let len = Infinity;
  for (const a of movieById.get(movieId)?.cast ?? []) {
    if (seen.has(a) || !moviesByActor.has(a) || !fits(g, a)) continue;
    const p = shortestPath(a, g.target, used, graphOf(g));
    if (p && p.length < len) {
      len = p.length;
      best = a;
    }
  }
  return best;
}

/** Picking a film, hints say which film to use, then who to jump to in it. With a film picked,
    the first hint shows its cast and the next one points at the right actor. */
export function ropeHint(g: RopeGame): RopeGame {
  if (g.state !== "play" || g.hints >= MAX_HINTS || g.noHints) return g;
  const here = g.hint && g.hint.at === g.cur ? g.hint : null;
  if (g.movie !== null) {
    const forFilm = here?.movie === g.movie ? here : null;
    if (forFilm?.actor !== undefined) return g;
    if (!forFilm?.cast) return { ...g, msg: "", hints: g.hints + 1, hint: { at: g.cur, movie: g.movie, cast: true } };
    const a = bestActorIn(g, g.movie);
    if (a === null) return { ...g, msg: { k: "noLead" } };
    return { ...g, msg: "", hints: g.hints + 1, hint: { ...forFilm, actor: a } };
  }
  if (here?.actor !== undefined) return g; // both levels already shown for this step
  if (here) {
    const a = bestActorIn(g, here.movie);
    if (a !== null) return { ...g, msg: "", hints: g.hints + 1, hint: { ...here, actor: a } };
  }
  const p = shortestPath(g.cur, g.target, new Set(g.chain.map((s) => s.movie)), graphOf(g));
  if (!p) return { ...g, msg: { k: "noPath" } };
  return { ...g, msg: "", hints: g.hints + 1, hint: { at: g.cur, movie: p[0].movie } };
}

/** Daily and custom ropes: end the game as a loss and show the way through. */
export const ropeGiveUp = (g: RopeGame): RopeGame => (g.state === "play" ? finishRope({ ...g, msg: "" }, false) : g);

/* ---------- Director ---------- */
export type DirectorGame = Base & {
  kind: "director";
  index: number;
  shown: number;
  wrong: number;
  hints: number;
  initials: boolean;
  guessed: number[];
};

/** From day 6 on, dailies walk a fixed shuffle of the daily pool, so no director repeats until all have come up. */
const SHUFFLE_FROM = 6;
const directorOrder = (() => {
  const order = [...dailyDirectors];
  const r = rng(20261206);
  for (let i = order.length - 1; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
})();

export function newDirector(daily: boolean, avoid?: number): DirectorGame {
  if (!filmographies.length) throw new Error("No director in this catalog has 5 films.");
  const day = dayNumber();
  let index =
    daily && day >= SHUFFLE_FROM && directorOrder.length
      ? directorOrder[(day - SHUFFLE_FROM) % directorOrder.length]
      : (rng(seedFor(daily, 7))() * filmographies.length) | 0;
  if (!daily && avoid === index) index = (index + 1) % filmographies.length;
  return { kind: "director", daily, num: dayNumber(), lives: 3, state: "play", msg: "", index, shown: 3, wrong: 0, hints: 0, initials: false, guessed: [] };
}

function finishDirector(g: DirectorGame, win: boolean): DirectorGame {
  const clues = g.wrong + g.hints;
  const tag = g.daily ? ` No. ${g.num}` : " · free play";
  const squares = "🟥".repeat(g.wrong) + "💡".repeat(g.hints);
  if (!win) return { ...g, state: "lose", msg: "", result: { stars: 0, points: 0, bucket: 4, summary: "", share: `Raccord · Director${tag}\n✕ ${squares}`, at: Date.now() } };
  const stars = clues === 0 ? 3 : clues <= 2 ? 2 : 1;
  const points = Math.max(100, 1000 - 200 * clues);
  return {
    ...g, state: "win", msg: "",
    result: {
      stars, points, bucket: Math.min(clues, 3),
      summary: clues ? plural(clues, "clue", "clues") : "No clues",
      share: `Raccord · Director${tag}\n${starsText(stars)}  ${points} pts\n${squares}🟩`,
      at: Date.now(),
    },
  };
}

export function directorGuess(g: DirectorGame, personId: number): DirectorGame {
  if (g.state !== "play") return g;
  if (g.guessed.includes(personId)) return { ...g, msg: { k: "tried", person: personId } };
  const f = filmographies[g.index];
  if (personId === f.director || directedAll(f, personId)) return finishDirector(g, true);
  const reveal = g.shown < 5;
  const next: DirectorGame = { ...g, guessed: [...g.guessed, personId], lives: g.lives - 1, wrong: g.wrong + 1, shown: reveal ? g.shown + 1 : g.shown, msg: { k: "notIt", person: personId, reveal } };
  return next.lives < 1 ? finishDirector(next, false) : next;
}

export function directorHint(g: DirectorGame): DirectorGame {
  if (g.state !== "play" || g.initials) return g;
  return g.shown < 5 ? { ...g, shown: g.shown + 1, hints: g.hints + 1, msg: "" } : { ...g, initials: true, hints: g.hints + 1, msg: "" };
}

export const directorGiveUp = (g: DirectorGame): DirectorGame => (g.state === "play" ? finishDirector(g, false) : g);

export type Game = RopeGame | DirectorGame;
export type GameId = Game["kind"];

/** Rarity tiers, from the multiplex to the cinematheque: the headline of a won rope. */
export const WEIRD_TIERS = {
  en: ["Blockbuster", "Late-night cable", "Cult", "Festival circuit", "Criterion-core"],
  es: ["Taquillero", "De cable", "De culto", "De Bafici", "De Sala Lugones"],
};
export const weirdTier = (w: number, lang: "en" | "es") => WEIRD_TIERS[lang][w < 15 ? 0 : w < 30 ? 1 : w < 45 ? 2 : w < 60 ? 3 : 4];

/** The spoiler-free result people paste in chats, in the player's language: three lines, what was
    played, how it went, and the link to play (a challenge, for a custom rope). The link's preview
    card already shows a custom rope's name and faces, so the text doesn't repeat them. */
export function shareText(g: Game, lang: "en" | "es", url: string): string {
  const r = g.result;
  if (!r) return "";
  const es = lang === "es";
  const win = g.state === "win";
  const custom = g.kind === "rope" && g.custom ? g : null;
  const head = custom
    ? `Raccord · ${personName(custom.start)} → ${personName(custom.target)}`
    : `Raccord · ${g.kind === "rope" ? "Rope" : "Director"}${g.daily ? (es ? ` N.º ${g.num}` : ` No. ${g.num}`) : es ? " · juego libre" : " · free play"}`;
  // The squares tell the story: green on the best path, yellow past it, a bulb per hint, red per miss.
  const squares =
    g.kind === "rope"
      ? g.chain.map((_, i) => (i < g.best ? "🟩" : "🟨")).join("") + "💡".repeat(g.hints) + "🟥".repeat(g.wrong)
      : "🟥".repeat(g.wrong) + "💡".repeat(g.hints) + (win ? "🟩" : "");
  // After them, a won rope's tier; a custom rope first adds films and time, which its ranking compares.
  const n = custom ? rankedFilms(custom) : 0;
  const extra = win
    ? [
        custom ? `${n} ${es ? (n === 1 ? "película" : "películas") : n === 1 ? "film" : "films"}` : "",
        custom && r.ms !== undefined ? clock(r.ms) : "",
        r.weird !== undefined ? weirdTier(r.weird, lang) : "",
      ].filter(Boolean).join(" · ")
    : "";
  const line = win ? squares + (extra ? `  ${extra}` : "") : `✕ ${squares}`;
  if (!custom) return `${head}\n${line}\n${url}`;
  // A custom rope's link is a challenge to whoever reads it, with the sender's place in its
  // ranking once someone else has played it.
  const place = custom.place && custom.place[1] > 1
    ? es ? `Voy ${custom.place[0]}.º de ${custom.place[1]}. ` : `I'm #${custom.place[0]} of ${custom.place[1]}. `
    : "";
  return `${head}\n${line}\n${place}${es ? "¿Te animás?" : "Your turn:"} ${ropeLink(url, custom.custom!, custom.name)}`;
}
