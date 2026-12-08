// Builds data/catalog.json from TMDB.
// Usage: npm run data   (needs TMDB_READ_TOKEN or TMDB_API_KEY in .env.local, Node 20.6+)
import { writeFileSync } from "node:fs";

const TOKEN = process.env.TMDB_READ_TOKEN?.trim();
const KEY = process.env.TMDB_API_KEY?.trim();
if (!TOKEN && !KEY) {
  console.error("Missing TMDB credentials. Copy .env.example to .env.local and paste your token.");
  process.exit(1);
}
const PAGES_POPULAR = Number(process.env.TMDB_PAGES_POPULAR || 130); // most-voted films, 20 per page
const PAGES_TOP = Number(process.env.TMDB_PAGES_TOP_RATED || 20); // highest rated, for classics and world cinema
const CAST_PER_MOVIE = 12;
const CONCURRENCY = 6;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function tmdb(path, params = {}) {
  const url = new URL("https://api.themoviedb.org/3" + path);
  url.searchParams.set("language", "en-US");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  if (!TOKEN) url.searchParams.set("api_key", KEY);
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(url, { headers: TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {} });
    if (res.ok) return res.json();
    if (res.status === 401) throw new Error("TMDB rejected the credentials (401). Check .env.local.");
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
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (i < items.length) {
        const n = i++;
        out[n] = await fn(items[n], n);
      }
    })
  );
  return out;
}

const ids = new Set();
async function collect(path, params, pages, label) {
  for (let p = 1; p <= pages; p++) {
    const r = await tmdb(path, { ...params, page: p });
    r.results.forEach((m) => ids.add(m.id));
    process.stdout.write(`\r${label}: page ${p}/${pages}  (${ids.size} films)   `);
  }
  console.log();
}

await collect("/discover/movie", { sort_by: "vote_count.desc", include_adult: false }, PAGES_POPULAR, "Most voted");
await collect("/movie/top_rated", {}, PAGES_TOP, "Top rated ");

const list = [...ids];
let done = 0;
const details = await pool(list, async (id) => {
  const m = await tmdb(`/movie/${id}`, { append_to_response: "credits" });
  done++;
  if (done % 25 === 0 || done === list.length) process.stdout.write(`\rCredits: ${done}/${list.length}   `);
  return m;
});
console.log();

const people = new Map();
const addPerson = (p) => {
  // g: TMDB gender, 1 female / 2 male (for the actors-only and actresses-only modes)
  if (!people.has(p.id)) people.set(p.id, { id: p.id, name: p.name, photo: p.profile_path || null, ...(p.gender === 1 || p.gender === 2 ? { g: p.gender } : {}) });
  return p.id;
};

const movies = details
  // documentaries' casts are people as themselves; archive footage isn't a role
  .filter((m) => m && m.release_date && m.credits && !m.genres?.some((g) => g.id === 99))
  .map((m) => ({
    id: m.id,
    title: m.title,
    year: Number(m.release_date.slice(0, 4)),
    poster: m.poster_path || null,
    pop: m.vote_count || 0,
    cast: m.credits.cast
      .filter((c) => c.order < CAST_PER_MOVIE && c.known_for_department === "Acting" && !/archive|archival|archivo|stock footage/i.test(c.character ?? ""))
      .map(addPerson),
    directors: m.credits.crew.filter((c) => c.job === "Director").map(addPerson),
  }));

// Keep only people who can actually be used in a game:
// actors that appear in 2+ films (so they connect) and every director.
const appearances = new Map();
movies.forEach((m) => m.cast.forEach((a) => appearances.set(a, (appearances.get(a) || 0) + 1)));
const keep = new Set();
movies.forEach((m) => {
  m.cast = m.cast.filter((a) => appearances.get(a) >= 2);
  m.cast.forEach((a) => keep.add(a));
  m.directors.forEach((d) => keep.add(d));
});

const catalog = {
  source: "tmdb",
  generatedAt: new Date().toISOString(),
  movies,
  people: [...people.values()].filter((p) => keep.has(p.id)),
};
writeFileSync(new URL("../data/catalog.json", import.meta.url), JSON.stringify(catalog));
console.log(`Saved ${catalog.movies.length} films and ${catalog.people.length} people to data/catalog.json`);
