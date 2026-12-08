import { NextResponse } from "next/server";
import { CDN, hasTmdb, isArchive, isDocumentary, tmdb, toPerson, type TmdbPerson } from "@/lib/tmdb-server";

type Found = TmdbPerson & { known_for_department?: string; known_for?: { title?: string; name?: string }[] };

/** Someone TMDB files under another job (director, writer...) still counts if they acted in 2+ films. */
const MIN_FILMS = 2;
async function actsInFilms(id: number) {
  try {
    const c = await tmdb<{ cast: { id: number; character?: string | null; genre_ids?: number[] }[] }>(`/person/${id}/movie_credits`);
    return new Set(c.cast.filter((m) => !isArchive(m) && !isDocumentary(m)).map((m) => m.id)).size >= MIN_FILMS;
  } catch {
    return false;
  }
}

// GET /api/people?q=de+caro → actors from all of TMDB, for building a custom rope
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ results: [] });
  if (!hasTmdb()) return NextResponse.json({ error: "TMDB key not configured" }, { status: 503 });
  try {
    const r = await tmdb<{ results: Found[] }>("/search/person", { query: q, include_adult: "false" });
    const top = r.results.slice(0, 12);
    const ok = await Promise.all(top.map((p) => (p.known_for_department === "Acting" ? true : actsInFilms(p.id))));
    const results = top
      .filter((_, i) => ok[i])
      .slice(0, 8)
      .map((p) => ({ ...toPerson(p), known: p.known_for?.find((k) => k.title)?.title ?? null }));
    return NextResponse.json({ results }, CDN);
  } catch {
    return NextResponse.json({ error: "TMDB unavailable" }, { status: 502 });
  }
}
