import raw from "@/data/catalog.json";

export type Movie = {
  id: number;
  title: string;
  year: number;
  poster: string | null;
  pop: number;
  cast: number[];
  directors: number[];
};
export type Person = { id: number; name: string; photo: string | null };
type Catalog = { source: "sample" | "tmdb"; generatedAt: string; movies: Movie[]; people: Person[] };

const data = raw as Catalog;

export const SOURCE = data.source;
export const movies = data.movies;
export const movieById = new Map(movies.map((m) => [m.id, m]));
export const people = new Map(data.people.map((p) => [p.id, p]));
export const personName = (id: number) => people.get(id)?.name ?? "Unknown";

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

/** Well-known actors used as puzzle endpoints: in 3+ films, ranked by the popularity of their films. */
export const ropePool: number[] = [...moviesByActor.entries()]
  .filter(([, ms]) => ms.length >= 3)
  .map(([a, ms]) => [a, ms.reduce((s, id) => s + (movieById.get(id)?.pop ?? 0), 0)] as const)
  .sort((x, y) => y[1] - x[1])
  .slice(0, 200)
  .map(([a]) => a);

/* ---------- Director: filmographies ---------- */
export type Filmography = { director: number; films: Movie[] };
const byDirector = new Map<number, Movie[]>();
for (const m of movies)
  for (const d of m.directors) {
    const list = byDirector.get(d);
    if (list) list.push(m);
    else byDirector.set(d, [m]);
  }

/** Directors with 5+ films. Their 5 best-known films are shown least-known first, so the first clues are the hardest. */
export const filmographies: Filmography[] = [...byDirector.entries()]
  .filter(([, fs]) => fs.length >= 5)
  .map(([director, fs]) => ({
    director,
    films: [...fs].sort((a, b) => b.pop - a.pop).slice(0, 5).reverse(),
  }))
  .sort((a, b) => a.director - b.director);

/** Every director in the catalog, so the guess list doesn't give the answer away. */
export const directorChoices: Person[] = [...byDirector.keys()]
  .map((id) => people.get(id))
  .filter((p): p is Person => !!p)
  .sort((a, b) => a.name.localeCompare(b.name));

/* ---------- search ---------- */
export const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");

const movieIndex = movies.map((m) => ({ m, k: norm(m.title) }));
export function searchMovies(q: string, limit = 6): Movie[] {
  const n = norm(q);
  if (n.length < 2) return [];
  return movieIndex
    .filter((x) => x.k.includes(n))
    .sort(
      (a, b) =>
        Number(b.k === n) - Number(a.k === n) ||
        Number(b.k.startsWith(n)) - Number(a.k.startsWith(n)) ||
        b.m.pop - a.m.pop
    )
    .slice(0, limit)
    .map((x) => x.m);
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
  for (const p of [...d.cast, ...d.directors]) if (!people.has(p.id)) people.set(p.id, p);
  let m = movieById.get(d.movie.id);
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

/** Adds a film fetched from TMDB (or completes the cast of one already in the catalog). */
export function registerFilm(d: LiveFilm) {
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
