// Adds each actor's gender (from TMDB credits) to data/catalog.json and public/data/ar.json,
// for the actors-only / actresses-only rope modes. Changes nothing else in the catalogs.
// Usage: node --env-file=.env.local scripts/add-gender.mjs
import { readFileSync, writeFileSync } from "node:fs";

const TOKEN = process.env.TMDB_READ_TOKEN?.trim();
const KEY = process.env.TMDB_API_KEY?.trim();
if (!TOKEN && !KEY) {
  console.error("Missing TMDB credentials in .env.local.");
  process.exit(1);
}
const CONCURRENCY = 8;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function tmdb(path) {
  const url = new URL("https://api.themoviedb.org/3" + path);
  if (!TOKEN) url.searchParams.set("api_key", KEY);
  for (let attempt = 0; attempt < 5; attempt++) {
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
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (i < items.length) {
        await fn(items[i++]);
        if (++done % 500 === 0) console.log(`  ${done}/${items.length} films`);
      }
    })
  );
}

const mainUrl = new URL("../data/catalog.json", import.meta.url);
const arUrl = new URL("../public/data/ar.json", import.meta.url);
const main = JSON.parse(readFileSync(mainUrl, "utf8"));
const ar = JSON.parse(readFileSync(arUrl, "utf8"));

// TMDB gender: 1 female, 2 male (0 unknown, 3 non-binary: left out of the gendered modes)
const gender = new Map();
const filmIds = [...new Set([...main.movies.map((m) => m.id), ...ar.films.map((f) => f[0])])];
console.log(`Reading the credits of ${filmIds.length} films…`);
await pool(filmIds, async (id) => {
  const c = await tmdb(`/movie/${id}/credits`);
  for (const p of c?.cast ?? []) if (p.gender === 1 || p.gender === 2) gender.set(p.id, p.gender);
});

let tagged = 0;
for (const p of main.people) {
  delete p.g;
  const g = gender.get(p.id);
  if (g) (p.g = g), tagged++;
}
// Argentine people are compact rows [id, name, photo] → [id, name, photo, gender]
ar.people = ar.people.map(([id, name, photo]) => {
  const g = gender.get(id);
  if (g) tagged++;
  return g ? [id, name, photo, g] : [id, name, photo];
});

writeFileSync(mainUrl, JSON.stringify(main));
writeFileSync(arUrl, JSON.stringify(ar));
const all = main.people.length + ar.people.length;
console.log(`Gender known for ${tagged} of ${all} people.`);
