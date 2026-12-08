"use client";
import { useEffect, useState } from "react";
import { people, searchActors, type Person } from "@/lib/catalog";
import { Avatar } from "./ui";

export type Found = Person & { known?: string | null };

/** Actors whose name matches: catalog ones instantly, TMDB's merged in when they arrive (~200ms). */
export function useActorSearch(query: string, skip: Set<number> = new Set(), limit = 8): Found[] {
  const [live, setLive] = useState<{ q: string; results: Found[] } | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return setLive(null);
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(`/api/people?q=${encodeURIComponent(q)}`, { signal: ctl.signal });
        if (!r.ok) throw new Error(String(r.status));
        setLive({ q, ...((await r.json()) as { results: Found[] }) });
      } catch {
        if (!ctl.signal.aborted) setLive(null);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [query]);

  const local: Found[] = searchActors(query, limit);
  const seen = new Set(local.map((p) => p.id));
  const fromTmdb = live && live.q === query.trim() ? live.results.filter((p) => !seen.has(p.id)) : [];
  return [...local, ...fromTmdb].filter((p) => !skip.has(p.id)).slice(0, limit);
}

/** Makes sure someone found on TMDB has a name and photo in the catalog. */
export function know(p: Person) {
  if (!people.has(p.id)) people.set(p.id, { id: p.id, name: p.name, photo: p.photo });
}

/** Avatar for someone who may not be in the catalog yet. */
export function Face({ p }: { p: Person }) {
  know(p);
  return <Avatar id={p.id} small />;
}
