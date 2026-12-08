import { NextResponse } from "next/server";
import { CDN, hasTmdb, isArchive, isDocumentary, tmdb, toPerson, type TmdbPerson } from "@/lib/tmdb-server";

// GET /api/person/3084 → the actor and the ids of the films they acted in, best known first
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: "Bad person id" }, { status: 400 });
  if (!hasTmdb()) return NextResponse.json({ error: "TMDB key not configured" }, { status: 503 });
  try {
    const p = await tmdb<TmdbPerson & { movie_credits: { cast: { id: number; vote_count?: number; character?: string | null; genre_ids?: number[] }[] } }>(`/person/${id}`, {
      append_to_response: "movie_credits",
    });
    return NextResponse.json({ person: toPerson(p), films: [...new Map(p.movie_credits.cast.filter((m) => !isArchive(m) && !isDocumentary(m)).map((m) => [m.id, m.vote_count ?? 0])).entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([id]) => id),
    }, CDN);
  } catch {
    return NextResponse.json({ error: "TMDB unavailable" }, { status: 502 });
  }
}
