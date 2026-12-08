// Builds public/data/ar.json: Argentine cinema with full casts, loaded by the app on demand
// (custom ropes, path finding) so the main bundle stays small.
// Usage: node --env-file=.env.local scripts/fetch-ar.mjs
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";

const TOKEN = process.env.TMDB_READ_TOKEN?.trim();
const KEY = process.env.TMDB_API_KEY?.trim();
if (!TOKEN && !KEY) {
  console.error("Missing TMDB credentials in .env.local.");
  process.exit(1);
}
const MIN_VOTES = Number(process.env.AR_MIN_VOTES || 1); // films nobody rated are usually shorts or stubs
const CONCURRENCY = 8;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function tmdb(path, params = {}) {
  const url = new URL("https://api.themoviedb.org/3" + path);
  url.searchParams.set("language", "es-AR");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  if (!TOKEN) url.searchParams.set("api_key", KEY);
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { headers: TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {} });
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) {
      await sleep((Number(res.headers.get("retry-after")) || 2) * 1000 * (attempt + 1));
      continue;
    }
    throw new Error(`TMDB ${res.status} on ${path}`);
  }
  throw new Error(`TMDB kept failing on ${path}`);
}
async function pool(items, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (i < items.length) {
      const n = i++;
      out[n] = await fn(items[n]).catch(() => null);
    }
  }));
  return out;
}

// Discover stops at 500 pages, so walk it by decade to be sure nothing is cut off.
const ids = new Set();
for (let from = 1890; from <= 2030; from += 10) {
  const params = {
    with_origin_country: "AR", "vote_count.gte": MIN_VOTES, sort_by: "vote_count.desc", include_adult: false,
    "primary_release_date.gte": `${from}-01-01`, "primary_release_date.lte": `${from + 9}-12-31`,
  };
  const first = await tmdb("/discover/movie", { ...params, page: 1 });
  first.results.forEach((m) => ids.add(m.id));
  for (let p = 2; p <= Math.min(first.total_pages, 500); p++)
    (await tmdb("/discover/movie", { ...params, page: p })).results.forEach((m) => ids.add(m.id));
  process.stdout.write(`\r${from}s done (${ids.size} films)   `);
}
console.log();

// Films already in the main catalog keep their place there; only their casts are completed.
const main = JSON.parse(readFileSync(new URL("../data/catalog.json", import.meta.url), "utf8"));
const list = [...ids];
let done = 0;
const details = await pool(list, async (id) => {
  const m = await tmdb(`/movie/${id}`, { append_to_response: "credits" });
  if (++done % 50 === 0 || done === list.length) process.stdout.write(`\rCredits: ${done}/${list.length}   `);
  return m;
});
console.log();

const people = new Map();
const add = (p) => {
  // 4th field: TMDB gender, 1 female / 2 male (for the actors-only and actresses-only modes)
  if (!people.has(p.id)) people.set(p.id, p.gender === 1 || p.gender === 2 ? [p.id, p.name, p.profile_path || null, p.gender] : [p.id, p.name, p.profile_path || null]);
  return p.id;
};
const films = details
  // documentaries' casts are people as themselves; archive footage isn't a role
  .filter((m) => m && m.release_date && m.credits && !m.genres?.some((g) => g.id === 99))
  .map((m) => ({
    id: m.id,
    title: m.title,
    year: Number(m.release_date.slice(0, 4)),
    poster: m.poster_path || null,
    pop: m.vote_count || 0,
    cast: [...new Set(m.credits.cast.filter((c) => !/archive|archival|archivo|stock footage/i.test(c.character ?? "")).map(add))],
    directors: m.credits.crew.filter((c) => c.job === "Director").map(add),
  }));

// An actor in a single film is a dead end for paths; they still work as a rope's end (fetched live).
const count = new Map();
for (const m of [...films, ...main.movies]) for (const a of m.cast) count.set(a, (count.get(a) || 0) + 1);
const mainPeople = new Set(main.people.map((p) => p.id));
const keep = new Set();
for (const f of films) {
  f.cast = f.cast.filter((a) => count.get(a) >= 2);
  f.cast.forEach((a) => keep.add(a));
  f.directors.forEach((d) => keep.add(d));
}

// Compact rows: films [id, title, year, poster, votes, cast, directors], people [id, name, photo, gender?].
const out = {
  generatedAt: new Date().toISOString(),
  films: films.map((f) => [f.id, f.title, f.year, f.poster, f.pop, f.cast, f.directors]),
  people: [...people.values()].filter(([id]) => keep.has(id) && !mainPeople.has(id)),
};
mkdirSync(new URL("../public/data/", import.meta.url), { recursive: true });
writeFileSync(new URL("../public/data/ar.json", import.meta.url), JSON.stringify(out));
console.log(`Saved ${out.films.length} Argentine films and ${out.people.length} new people to public/data/ar.json`);
