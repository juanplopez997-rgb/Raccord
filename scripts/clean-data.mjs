// Removes documentaries and archive-footage credits from data/catalog.json and public/data/ar.json,
// checking each film against TMDB. Nothing else changes, so the daily puzzles stay put.
// Usage: node --env-file=.env.local scripts/clean-data.mjs
import { readFileSync, writeFileSync } from "node:fs";

const TOKEN = process.env.TMDB_READ_TOKEN?.trim();
const KEY = process.env.TMDB_API_KEY?.trim();
if (!TOKEN && !KEY) {
  console.error("Missing TMDB credentials in .env.local.");
  process.exit(1);
}
const CONCURRENCY = 8;
const DOCUMENTARY = 99;
const isArchive = (c) => /archive|archival|archivo|stock footage/i.test(c.character ?? "");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function tmdb(path, params = {}) {
  const url = new URL("https://api.themoviedb.org/3" + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  if (!TOKEN) url.searchParams.set("api_key", KEY);
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { headers: TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {} });
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    if (res.status === 429 || res.status >= 500) {
      await sleep((Number(res.headers.get("retry-after")) || 2) * 1000 * (attempt + 1));
      continue;
    }
    throw new Error(`TMDB ${res.status} on ${path}`);
  }
  throw new Error(`TMDB kept failing on ${path}`);
}
async function pool(items, fn) {
  let i = 0, done = 0;
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (i < items.length) {
      const n = i++;
      await fn(items[n]);
      if (++done % 100 === 0 || done === items.length) process.stdout.write(`\r  ${done}/${items.length}   `);
    }
  }));
  console.log();
}

/** For each film id: is it a documentary, and who in its cast is only archive footage. */
async function check(ids) {
  const out = new Map();
  await pool(ids, async (id) => {
    const m = await tmdb(`/movie/${id}`, { append_to_response: "credits" });
    if (!m) return;
    const archive = new Set(m.credits.cast.filter(isArchive).map((c) => c.id));
    // someone credited both for a role and for archive footage keeps the role
    for (const c of m.credits.cast) if (!isArchive(c)) archive.delete(c.id);
    out.set(id, { doc: m.genres?.some((g) => g.id === DOCUMENTARY), archive });
  });
  return out;
}

const log = [];

// Main catalog: { movies: [{id, title, cast, ...}], people }
const mainUrl = new URL("../data/catalog.json", import.meta.url);
const main = JSON.parse(readFileSync(mainUrl, "utf8"));
console.log(`Main catalog: ${main.movies.length} films`);
const mainInfo = await check(main.movies.map((m) => m.id));
main.movies = main.movies.filter((m) => {
  const info = mainInfo.get(m.id);
  if (info?.doc) return log.push(`doc   ${m.title} (${m.year})`), false;
  if (info?.archive.size) {
    const gone = m.cast.filter((a) => info.archive.has(a));
    if (gone.length) log.push(`arch  ${m.title}: ${gone.map((a) => main.people.find((p) => p.id === a)?.name ?? a).join(", ")}`);
    m.cast = m.cast.filter((a) => !info.archive.has(a));
  }
  return true;
});
writeFileSync(mainUrl, JSON.stringify(main));

// Argentine cinema: films [id, title, year, poster, votes, cast, directors], people [id, name, photo]
const arUrl = new URL("../public/data/ar.json", import.meta.url);
const ar = JSON.parse(readFileSync(arUrl, "utf8"));
console.log(`Argentine cinema: ${ar.films.length} films`);
const arInfo = await check(ar.films.map((f) => f[0]));
const arNames = new Map([...ar.people, ...main.people.map((p) => [p.id, p.name])].map((p) => [p[0], p[1]]));
ar.films = ar.films.filter((f) => {
  const info = arInfo.get(f[0]);
  if (info?.doc) return log.push(`doc   ${f[1]} (${f[2]}) [ar]`), false;
  if (info?.archive.size) {
    const gone = f[5].filter((a) => info.archive.has(a));
    if (gone.length) log.push(`arch  ${f[1]} [ar]: ${gone.map((a) => arNames.get(a) ?? a).join(", ")}`);
    f[5] = f[5].filter((a) => !info.archive.has(a));
  }
  return true;
});
const used = new Set(ar.films.flatMap((f) => [...f[5], ...f[6]]));
ar.people = ar.people.filter((p) => used.has(p[0]));
writeFileSync(arUrl, JSON.stringify(ar));

writeFileSync(new URL("../scripts/clean-data.log", import.meta.url), log.join("\n"));
console.log(`Removed ${log.filter((l) => l.startsWith("doc")).length} documentaries; fixed ${log.filter((l) => l.startsWith("arch")).length} casts. Details in scripts/clean-data.log`);
