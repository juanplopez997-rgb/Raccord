import { NextResponse } from "next/server";
import { CDN, hasTmdb, isDocumentary, tmdb, toMovie, type TmdbMovie } from "@/lib/tmdb-server";

// GET /api/search?q=the+cobbler → up to 8 films from all of TMDB
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ results: [] });
  if (!hasTmdb()) return NextResponse.json({ error: "TMDB key not configured" }, { status: 503 });
  try {
    const r = await tmdb<{ results: TmdbMovie[] }>("/search/movie", { query: q, include_adult: "false" });
    // the client ranks these together with its own catalog matches (see rankMovies)
    const results = r.results.filter((m) => m.release_date && !isDocumentary(m)).map(toMovie).slice(0, 20);
    return NextResponse.json({ results }, CDN);
  } catch {
    return NextResponse.json({ error: "TMDB unavailable" }, { status: 502 });
  }
}
