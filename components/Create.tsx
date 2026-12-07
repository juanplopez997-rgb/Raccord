"use client";
import { useEffect, useState } from "react";
import { loadExtra, people, searchActors, type Person } from "@/lib/catalog";
import { ensurePerson, ropeKey, ropeLink } from "@/lib/custom";
import { shortestPath } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { Avatar } from "./ui";

type Found = Person & { known?: string | null };

/** Search box for one end of the rope: catalog actors instantly, TMDB's merged in when they arrive. */
function ActorPicker({ label, value, onPick }: { label: string; value: Person | null; onPick: (p: Person | null) => void }) {
  const { t } = useT();
  const [query, setQuery] = useState("");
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

  if (value)
    return (
      <div className="pick">
        <small>{label}</small>
        <div className="who">
          <Avatar id={value.id} small />
          <b>{value.name}</b>
          <button className="btn g sm push" onClick={() => onPick(null)}>{t.change}</button>
        </div>
      </div>
    );

  const local: Found[] = searchActors(query);
  const seen = new Set(local.map((p) => p.id));
  const results = [...local, ...(live && live.q === query.trim() ? live.results.filter((p) => !seen.has(p.id)) : [])].slice(0, 8);

  return (
    <div className="pick">
      <small>{label}</small>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && results[0] && choose(results[0])}
        placeholder={t.searchActor}
        autoComplete="off"
        spellCheck={false}
        aria-label={`${label}: ${t.searchActor}`}
      />
      <div className="opts">
        {query.trim().length >= 2 && !results.length && <p className="empty-msg">{t.noActors}</p>}
        {results.map((p) => (
          <button key={p.id} className="opt" onClick={() => choose(p)}>
            <span className="l">
              <Face p={p} />
              {p.name}
            </span>
            {p.known && <em>{p.known}</em>}
          </button>
        ))}
      </div>
    </div>
  );

  function choose(p: Found) {
    if (!people.has(p.id)) people.set(p.id, { id: p.id, name: p.name, photo: p.photo });
    setQuery("");
    onPick(p);
  }
}

/** Avatar for someone who may not be in the catalog yet. */
function Face({ p }: { p: Person }) {
  if (!people.has(p.id)) people.set(p.id, { id: p.id, name: p.name, photo: p.photo });
  return <Avatar id={p.id} small />;
}

type Props = { onPlay: (a: number, b: number, noHints: boolean) => void };

export default function Create({ onPlay }: Props) {
  const { t } = useT();
  const [from, setFrom] = useState<Person | null>(null);
  const [to, setTo] = useState<Person | null>(null);
  const [best, setBest] = useState<number | null | undefined>(undefined); // undefined: checking, null: no path
  const [copied, setCopied] = useState(false);
  const [noHints, setNoHints] = useState(false);
  const [, setExtraReady] = useState(false);

  // Argentine cinema (full casts) loads in the background, so its actors show up in the search too.
  useEffect(() => {
    loadExtra().then(() => setExtraReady(true));
  }, []);

  useEffect(() => {
    setCopied(false);
    if (!from || !to) return;
    let stale = false;
    setBest(undefined);
    Promise.all([ensurePerson(from.id), ensurePerson(to.id)]).then(() => {
      if (!stale) setBest(shortestPath(from.id, to.id)?.length ?? null);
    });
    return () => {
      stale = true;
    };
  }, [from, to]);

  const ready = from && to && from.id !== to.id;
  const link = ready ? ropeLink(location.origin, ropeKey(from.id, to.id, noHints)) : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      prompt(t.copyLink, link);
    }
  };

  return (
    <div className="create">
      <div className="sec">
        <div className="h">{t.createTitle}</div>
        <p className="lead">{t.createHelp}</p>
        <ActorPicker label={t.fromActor} value={from} onPick={setFrom} />
        <ActorPicker label={t.toActor} value={to} onPick={setTo} />
        {from && to && (
          <button className="more" onClick={() => { setFrom(to); setTo(from); }}>{t.swap} ⇅</button>
        )}
      </div>
      {ready && (
        <div className="sec pt4">
          <p className="cap1">{best === undefined ? t.checkingPath : best === null ? t.noPathYet : t.shortestIs(best)}</p>
          {best === 1 && <p className="cap1 warn">{t.tooEasy}</p>}
          <label className="toggle">
            <input type="checkbox" checked={noHints} onChange={(e) => { setNoHints(e.target.checked); setCopied(false); }} />
            <span><b>{t.noHints}</b>{t.noHintsHelp}</span>
          </label>
          <input className="link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label={t.copyLink} />
          <div className="tools">
            <button className="btn" onClick={copy}>{copied ? `${t.linkCopied} ✓` : t.copyLink}</button>
            <button className="btn g" onClick={() => onPlay(from.id, to.id, noHints)}>{t.playIt}</button>
          </div>
        </div>
      )}
    </div>
  );
}
