import raw from "@/data/catalog.json";
import pool from "@/data/rope-pool.json";

export type Movie = {
  id: number;
  title: string;
  year: number;
  poster: string | null;
  pop: number;
  cast: number[];
  directors: number[];
  /** Argentine production: its weirdness is measured against Argentine cinema. */
  ar?: boolean;
};
/** g: TMDB gender, 1 female / 2 male (unknown otherwise): for the actresses-only and actors-only ropes. */
export type Person = { id: number; name: string; photo: string | null; g?: 1 | 2 };
type Catalog = { source: "sample" | "tmdb"; generatedAt: string; movies: Movie[]; people: Person[] };

const data = raw as Catalog;

export const SOURCE = data.source;
export const movies = data.movies;
export const movieById = new Map(movies.map((m) => [m.id, m]));
export const people = new Map(data.people.map((p) => [p.id, p]));
export const personName = (id: number) => people.get(id)?.name ?? "Unknown";
export const genderOf = (id: number) => people.get(id)?.g;

const IMG = "https://image.tmdb.org/t/p/";
export const posterUrl = (path: string | null, size = "w342") => (path ? IMG + size + path : null);
export const photoUrl = (path: string | null, size = "w185") => (path ? IMG + size + path : null);

/* ---------- Rope: actor graph ---------- */
export const moviesByActor = new Map<number, number[]>();
for (const m of movies)
  for (const a of m.cast) {
    if (!people.has(a)) continue;
    const list = moviesByActor.get(a);
    if (list) list.push(m.id);
    else moviesByActor.set(a, [m.id]);
  }

/** The catalog as shipped, before any film fetched live or loaded later is merged in.
    Puzzles are built on it, so everyone gets the same "best possible" for the same daily. */
export const baseGraph = {
  films: new Map([...moviesByActor].map(([a, ms]) => [a, [...ms]])),
  cast: new Map(movies.map((m) => [m.id, [...m.cast]])),
};
export const liveGraph = {
  films: moviesByActor,
  cast: { get: (id: number) => movieById.get(id)?.cast } as Pick<Map<number, number[]>, "get">,
};
export type Graph = { films: Pick<Map<number, number[]>, "get" | "has">; cast: Pick<Map<number, number[]>, "get"> };

/** Well-known actors used as puzzle endpoints: the 200 in 3+ films whose films are most voted.
    The list is frozen in data/rope-pool.json, so cleaning or growing the catalog never changes the
    dailies (an actor dropped from the catalog would just never form a puzzle). */
export const ropePool: number[] = pool;

/** Actresses-only free play: the frozen pool above is mostly men (39 women of 200), so actresses get
    their own: the 80 in 3+ films whose films are most voted. Free play only, so it may change freely. */
export const actressPool: number[] = (() => {
  const films = new Map<number, number>(), votes = new Map<number, number>();
  for (const m of data.movies)
    for (const a of m.cast) {
      films.set(a, (films.get(a) ?? 0) + 1);
      votes.set(a, (votes.get(a) ?? 0) + m.pop);
    }
  return [...films].filter(([a, n]) => n >= 3 && people.get(a)?.g === 1)
    .sort((x, y) => votes.get(y[0])! - votes.get(x[0])!)
    .slice(0, 80)
    .map(([a]) => a);
})();

/* ---------- Director: filmographies ---------- */
export type Filmography = { director: number; films: Movie[] };
const byDirector = new Map<number, Movie[]>();
for (const m of movies)
  for (const d of m.directors) {
    const list = byDirector.get(d);
    if (list) list.push(m);
    else byDirector.set(d, [m]);
  }

/** Directors with 5+ films. Their 5 best-known films are shown least-known first, so the first clues are the hardest.
    Saved games point into this list by position: don't reorder or filter it. */
export const filmographies: Filmography[] = [...byDirector.entries()]
  .filter(([, fs]) => fs.length >= 5)
  .map(([director, fs]) => ({
    director,
    films: [...fs].sort((a, b) => b.pop - a.pop).slice(0, 5).reverse(),
  }))
  .sort((a, b) => a.director - b.director);

/** Positions usable as dailies: the director's best-known film is widely seen (7,000+ TMDB votes), and
    duos who direct together (the Coens, the Russos...) count once, since both would make the same puzzle. */
const seenSets = new Set<string>();
export const dailyDirectors: number[] = filmographies.flatMap((f, i) => {
  const key = f.films.map((m) => m.id).sort().join(",");
  if (f.films[4].pop < 7000 || seenSets.has(key)) return [];
  seenSets.add(key);
  return [i];
});

/** Anyone who directed all five films is a right answer (either Russo brother, either Coen...). */
export const directedAll = (f: Filmography, person: number) => f.films.every((m) => m.directors.includes(person));

/** Every director in the catalog, so the guess list doesn't give the answer away. */
export const directorChoices: Person[] = [...byDirector.keys()]
  .map((id) => people.get(id))
  .filter((p): p is Person => !!p)
  .sort((a, b) => a.name.localeCompare(b.name));

/* ---------- search ---------- */
export const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");

/** Title key for "is this the film they typed": no accents, punctuation or leading article. */
const core = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/^(the|a|an|el|la|los|las|le|les|il)\s+/, "")
    .replace(/[^a-z0-9]/g, "");

function within(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...cur) > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

/** The typed text names this title exactly, or nearly (a leading "The", a typo or two). */
function nearExact(title: string, q: string) {
  const t = core(title), c = core(q);
  if (c.length < 2) return false;
  if (t === c) return true;
  return c.length >= 5 && within(t, c, c.length >= 10 ? 2 : 1);
}

/** A (nearly) exact title counts like ~100x the votes: typing "Paris" finds the small film called
    "Paris" before "Midnight in Paris", but "matrix" still lists The Matrix Reloaded above a 1998
    short also called "Matrix". */
const EXACT_BOOST = Math.log(100);

/** Most-voted films first, unless the typed text is (nearly) exactly another film's title. */
export function rankMovies<T extends { id: number; title: string; pop: number }>(list: T[], q: string, limit = 8): T[] {
  const seen = new Set<number>();
  return list
    .filter((m) => !seen.has(m.id) && seen.add(m.id))
    .map((m) => ({ m, score: Math.log(m.pop + 1) + (nearExact(m.title, q) ? EXACT_BOOST : 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.m);
}

const movieIndex = movies.map((m) => ({ m, k: norm(m.title) }));
export function searchMovies(q: string, limit = 8): Movie[] {
  const n = norm(q);
  if (n.length < 2) return [];
  return rankMovies(movieIndex.filter((x) => x.k.includes(n) || nearExact(x.m.title, q)).map((x) => x.m), q, limit);
}

const directorIndex = directorChoices.map((p) => ({ p, k: norm(p.name) }));
export function searchDirectors(q: string, limit = 6): Person[] {
  const n = norm(q);
  if (n.length < 2) return [];
  return directorIndex.filter((x) => x.k.includes(n)).slice(0, limit).map((x) => x.p);
}

/* ---------- live films (hybrid catalog) ----------
   Films the player picks are fetched from TMDB through /api/movie and merged in here,
   so any film can be played, not only the ones in data/catalog.json. They are kept in
   this browser so a game in progress still loads after a refresh. */
export type LiveFilm = {
  movie: Omit<Movie, "cast" | "directors">;
  cast: Person[];
  directors: Person[];
};

const LIVE_KEY = "dissolve:live";
const LIVE_MAX = 400;
let liveFilms: LiveFilm[] = [];

function merge(d: LiveFilm) {
  for (const p of [...d.cast, ...d.directors]) {
    const known = people.get(p.id);
    if (!known) people.set(p.id, p);
    else if (p.g && !known.g) known.g = p.g;
  }
  let m = movieById.get(d.movie.id);
  if (m && d.movie.ar !== undefined) m.ar = d.movie.ar;
  if (!m) {
    m = { ...d.movie, cast: [], directors: d.directors.map((p) => p.id) };
    movies.push(m);
    movieById.set(m.id, m);
  }
  for (const p of d.cast) {
    if (!m.cast.includes(p.id)) m.cast.push(p.id);
    const list = moviesByActor.get(p.id);
    if (!list) moviesByActor.set(p.id, [m.id]);
    else if (!list.includes(m.id)) list.push(m.id);
  }
}

/** Adds a film's full cast for this visit only (used to find paths for custom ropes). */
export const addFilm = (d: LiveFilm) => merge(d);

/** Adds a film fetched from TMDB (or completes the cast of one already in the catalog). */
export function registerFilm(d: LiveFilm) {
  // TMDB's answer is the whole cast: anyone we had that it no longer lists (an archive-footage
  // credit cached by an older version, say) is dropped from this film.
  const m = movieById.get(d.movie.id);
  if (m) {
    const now = new Set(d.cast.map((p) => p.id));
    for (const a of m.cast.filter((a) => !now.has(a))) {
      const list = moviesByActor.get(a)?.filter((id) => id !== m.id);
      if (list?.length) moviesByActor.set(a, list);
      else moviesByActor.delete(a);
    }
    m.cast = m.cast.filter((a) => now.has(a));
  }
  merge(d);
  liveFilms = [...liveFilms.filter((f) => f.movie.id !== d.movie.id), d].slice(-LIVE_MAX);
  try {
    localStorage.setItem(LIVE_KEY, JSON.stringify(liveFilms));
  } catch {
    /* storage full or blocked: the film still works for this session */
  }
}

if (typeof window !== "undefined") {
  try {
    liveFilms = JSON.parse(localStorage.getItem(LIVE_KEY) || "[]") as LiveFilm[];
    liveFilms.forEach(merge);
  } catch {
    liveFilms = [];
  }
}

/* ---------- Argentine cinema, loaded on demand ---------- */
type ExtraFile = { films: [number, string, number, string | null, number, number[], number[]][]; people: [number, string, string | null, (1 | 2)?][] };
let extra: Promise<void> | null = null;
let arPool: number[] = [];
let arActresses: number[] = [];
/** Best-known actors of Argentine cinema; empty until loadExtra() is done. Ranked by career, not by one hit:
    each film adds log(votes), so a bit part in a blockbuster counts less than a long filmography. */
export const argentinePool = () => arPool;
/** Actresses of Argentine cinema for actresses-only free play: the top 40 by career among those in 6+ films. */
export const argentineActresses = () => arActresses;
const AR_POOL = 100, AR_MIN_FILMS = 8, AR_ACTRESSES = 40, AR_ACTRESS_MIN_FILMS = 6;
/** Loads public/data/ar.json (Argentine films with full casts) into the rope graph, once. */
export function loadExtra(): Promise<void> {
  extra ??= fetch("/data/ar.json")
    .then((r) => (r.ok ? (r.json() as Promise<ExtraFile>) : null))
    .then((d) => {
      if (!d) return;
      for (const [id, name, photo, g] of d.people) if (!people.has(id)) people.set(id, { id, name, photo, ...(g ? { g } : {}) });
      for (const [id, title, year, poster, pop, cast, directors] of d.films)
        merge({
          movie: { id, title, year, poster, pop, ar: true },
          cast: cast.flatMap((a) => people.get(a) ?? []),
          directors: directors.flatMap((p) => people.get(p) ?? []),
        });
      const films = new Map<number, number>(), votes = new Map<number, number>();
      for (const [, , , , pop, cast] of d.films)
        for (const a of cast) {
          films.set(a, (films.get(a) ?? 0) + 1);
          votes.set(a, (votes.get(a) ?? 0) + Math.log1p(pop));
        }
      const ranked = [...films].filter(([a]) => people.has(a)).sort((x, y) => votes.get(y[0])! - votes.get(x[0])!);
      arPool = ranked.filter(([, n]) => n >= AR_MIN_FILMS).slice(0, AR_POOL).map(([a]) => a);
      arActresses = ranked.filter(([a, n]) => n >= AR_ACTRESS_MIN_FILMS && people.get(a)?.g === 1).slice(0, AR_ACTRESSES).map(([a]) => a);
      actorIndex = null;
    })
    .catch(() => {
      extra = null; // offline: try again next time
    });
  return extra;
}

/* ---------- custom ropes: any actor ---------- */
/** Adds an actor fetched from TMDB and ties them to the catalog films they acted in,
    so the shortest path can go through them even if the catalog's cast list was cut short. */
export function registerPerson(p: Person, films: number[]) {
  const known = people.get(p.id);
  if (!known) people.set(p.id, p);
  else if (p.g && !known.g) known.g = p.g;
  for (const id of films) {
    const m = movieById.get(id);
    if (!m) continue;
    if (!m.cast.includes(p.id)) m.cast.push(p.id);
    const list = moviesByActor.get(p.id);
    if (!list) moviesByActor.set(p.id, [id]);
    else if (!list.includes(id)) list.push(id);
  }
}

let actorIndex: { p: Person; k: string; score: number }[] | null = null;
/** Catalog actors by name, best known first. TMDB's answer is merged in by the caller. */
export function searchActors(q: string, limit = 6): Person[] {
  const n = norm(q);
  if (n.length < 2) return [];
  actorIndex ??= [...moviesByActor.entries()].flatMap(([id, ms]) => {
    const p = people.get(id);
    return p ? [{ p, k: norm(p.name), score: ms.reduce((s, m) => s + (movieById.get(m)?.pop ?? 0), 0) }] : [];
  });
  return actorIndex.filter((x) => x.k.includes(n)).sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.p);
}
