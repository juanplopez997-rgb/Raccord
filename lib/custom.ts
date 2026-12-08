// Custom ropes: two actors picked by a player, shared as a link (?r=<from>-<to>, TMDB person ids;
// a trailing "-0" means no hints, for competitions). Nothing is stored on a server: the link is the puzzle.
import { addFilm, loadExtra, people, registerPerson, type LiveFilm, type Person } from "./catalog";

export const ropeKey = (a: number, b: number, noHints = false) => `${a}-${b}${noHints ? "-0" : ""}`;

export function parseRopeKey(s: string | null): [number, number, boolean] | null {
  const m = s?.match(/^(\d{1,9})-(\d{1,9})(-0)?$/);
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[2]);
  return a && b && a !== b ? [a, b, !!m[3]] : null;
}

/** A rope's optional name, as typed by its creator: one line, at most NAME_MAX characters. */
export const NAME_MAX = 40;
export const cleanName = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);

export const ropeLink = (origin: string, key: string, name?: string) =>
  `${origin}/?r=${key}${cleanName(name) ? `&n=${encodeURIComponent(cleanName(name))}` : ""}`;

/** Films per actor whose full cast is fetched: enough to tie local or little-known actors into the catalog. */
const AROUND = 12;
const loaded = new Map<number, Promise<void>>();

async function load(id: number) {
  const r = await fetch(`/api/person/${id}?v=2`);
  if (!r.ok) throw new Error(String(r.status));
  const j = (await r.json()) as { person: Person; films: number[] };
  registerPerson(j.person, j.films);
  // The catalog keeps ~8 names per film, so a path out of, say, Argentine cinema may be missing.
  // Full casts of the actor's best-known films fill that in.
  await Promise.all(
    j.films.slice(0, AROUND).map(async (f) => {
      try {
        const m = await fetch(`/api/movie/${f}?v=2`);
        if (m.ok) addFilm((await m.json()) as LiveFilm);
      } catch {
        /* one missing film only makes the path estimate a bit worse */
      }
    })
  );
}

/** Fetches an actor and the casts around them from TMDB, once per visit. */
export async function ensurePerson(id: number): Promise<Person | null> {
  let p = loaded.get(id);
  if (!p) {
    p = load(id).catch(() => {
      loaded.delete(id); // offline: catalog actors still work, try again next time
    });
    loaded.set(id, p);
  }
  await Promise.all([p, loadExtra()]);
  return people.get(id) ?? null;
}
