import { NextResponse } from "next/server";
import { hasTmdb, tmdb, toPerson, type TmdbPerson } from "@/lib/tmdb-server";

type Found = TmdbPerson & { known_for_department?: string; popularity?: number; known_for?: { title?: string; name?: string }[] };

// GET /api/people?q=darin → actors from all of TMDB, for building a custom rope
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ results: [] });
  if (!hasTmdb()) return NextResponse.json({ error: "TMDB key not configured" }, { status: 503 });
  try {
    const r = await tmdb<{ results: Found[] }>("/search/person", { query: q, include_adult: "false" });
    const results = r.results
      .filter((p) => p.known_for_department === "Acting")
      .slice(0, 8)
      .map((p) => ({ ...toPerson(p), known: p.known_for?.find((k) => k.title)?.title ?? null }));
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ error: "TMDB unavailable" }, { status: 502 });
  }
}
