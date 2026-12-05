import { NextResponse } from "next/server";
import { hasTmdb, tmdb, toMovie, type TmdbMovie } from "@/lib/tmdb-server";

// GET /api/search?q=the+cobbler → up to 8 films from all of TMDB
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ results: [] });
  if (!hasTmdb()) return NextResponse.json({ error: "TMDB key not configured" }, { status: 503 });
  try {
    const r = await tmdb<{ results: TmdbMovie[] }>("/search/movie", { query: q, include_adult: "false" });
    const lower = q.toLowerCase();
    const results = r.results
      .filter((m) => m.release_date)
      .map(toMovie)
      // keep TMDB's relevance order, but an exact title match always comes first
      .sort((a, b) => Number(b.title.toLowerCase() === lower) - Number(a.title.toLowerCase() === lower))
      .slice(0, 8);
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ error: "TMDB unavailable" }, { status: 502 });
  }
}
