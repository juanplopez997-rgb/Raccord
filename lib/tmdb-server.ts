// Server-side TMDB access for the API routes. Never import this from a client component:
// it reads the credentials from the environment (.env.local locally, project settings on Vercel).

const IMG_NONE = null;

function credentials() {
  const token = process.env.TMDB_READ_TOKEN?.trim();
  const key = process.env.TMDB_API_KEY?.trim();
  return token || key ? { token, key } : null;
}

export const hasTmdb = () => credentials() !== null;

/** For successful answers: Vercel's edge keeps them a day, so a wave of players searching the same
    films (say, from a stream) is served from cache instead of running the function each time. */
export const CDN = { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } };

export async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const c = credentials();
  if (!c) throw new Error("TMDB credentials missing");
  const url = new URL("https://api.themoviedb.org/3" + path);
  url.searchParams.set("language", "en-US");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (!c.token && c.key) url.searchParams.set("api_key", c.key);
  const res = await fetch(url, {
    headers: c.token ? { Authorization: `Bearer ${c.token}` } : {},
    next: { revalidate: 60 * 60 * 24 }, // cast lists rarely change: cache each answer for a day
  });
  if (!res.ok) throw new Error(`TMDB ${res.status} on ${path}`);
  return res.json() as Promise<T>;
}

export type TmdbMovie = {
  id: number;
  title: string;
  release_date?: string;
  poster_path?: string | null;
  vote_count?: number;
  genre_ids?: number[];
  genres?: { id: number }[];
  origin_country?: string[];
  production_countries?: { iso_3166_1: string }[];
};
export type TmdbPerson = { id: number; name: string; profile_path?: string | null; order?: number; job?: string; character?: string | null; gender?: number };

/** TMDB genre id of documentaries: their "cast" is people appearing as themselves, so they're left out. */
export const DOCUMENTARY = 99;
export const isDocumentary = (m: { genre_ids?: number[]; genres?: { id: number }[] }) =>
  !!(m.genre_ids?.includes(DOCUMENTARY) || m.genres?.some((g) => g.id === DOCUMENTARY));

/** "Self (archive footage)": old footage of someone, not a role, so it doesn't link anyone. */
export const isArchive = (c: { character?: string | null }) => /archive|archival|archivo|stock footage/i.test(c.character ?? "");

/** An Argentine film by country of origin, as ar.json counts them (producing countries if origin is missing). */
export const isArgentine = (m: { origin_country?: string[]; production_countries?: { iso_3166_1: string }[] }) =>
  m.origin_country?.length ? m.origin_country.includes("AR") : !!m.production_countries?.some((c) => c.iso_3166_1 === "AR");

export const toMovie = (m: TmdbMovie) => ({
  id: m.id,
  title: m.title,
  year: Number(m.release_date?.slice(0, 4)) || 0,
  poster: m.poster_path || IMG_NONE,
  pop: m.vote_count || 0,
});
// g: 1 female / 2 male, for the actresses-only and actors-only ropes
export const toPerson = (p: TmdbPerson) => ({ id: p.id, name: p.name, photo: p.profile_path || IMG_NONE, ...(p.gender === 1 || p.gender === 2 ? { g: p.gender as 1 | 2 } : {}) });
