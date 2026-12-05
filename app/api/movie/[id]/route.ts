import { NextResponse } from "next/server";
import { hasTmdb, tmdb, toMovie, toPerson, type TmdbMovie, type TmdbPerson } from "@/lib/tmdb-server";

const CAST = 200; // effectively the whole cast, so cameos and post-credit scenes count

// GET /api/movie/603 → the film with its cast and directors
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: "Bad film id" }, { status: 400 });
  if (!hasTmdb()) return NextResponse.json({ error: "TMDB key not configured" }, { status: 503 });
  try {
    const m = await tmdb<TmdbMovie & { credits: { cast: TmdbPerson[]; crew: TmdbPerson[] } }>(`/movie/${id}`, {
      append_to_response: "credits",
    });
    return NextResponse.json({
      movie: toMovie(m),
      cast: m.credits.cast.filter((c) => (c.order ?? 99) < CAST).map(toPerson),
      directors: m.credits.crew.filter((c) => c.job === "Director").map(toPerson),
    });
  } catch {
    return NextResponse.json({ error: "TMDB unavailable" }, { status: 502 });
  }
}
