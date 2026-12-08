"use client";
import { useEffect, useState } from "react";
import { loadExtra, personName, type Person } from "@/lib/catalog";
import { NAME_MAX, cleanName, ensurePerson, ropeKey, ropeLink } from "@/lib/custom";
import { getCounts } from "@/lib/rank";
import { addMade, loadMade, playedCustom } from "@/lib/storage";
import { shortestPath, type RopeGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { Face, know, useActorSearch, type Found } from "./ActorSearch";
import { Avatar } from "./ui";

/** Search box for one end of the rope: catalog actors instantly, TMDB's merged in when they arrive. */
function ActorPicker({ label, value, onPick }: { label: string; value: Person | null; onPick: (p: Person | null) => void }) {
  const { t } = useT();
  const [query, setQuery] = useState("");
  const results = useActorSearch(query);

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
    know(p);
    setQuery("");
    onPick(p);
  }
}

/** The ropes this device created or played, newest first, with how many finished each one. */
function MyRopes({ onOpen }: { onOpen: (key: string, name: string) => void }) {
  const { t } = useT();
  const [list] = useState(() => {
    const played = playedCustom();
    const seen = new Set(played.map((g) => g.custom!));
    return [
      ...played.map((g) => ({ k: g.custom!, n: g.name, a: g.names ?? [personName(g.start), personName(g.target)], at: g.startedAt ?? 0, g })),
      ...loadMade().filter((m) => !seen.has(m.k)).map((m) => ({ ...m, g: undefined as RopeGame | undefined })),
    ].sort((x, y) => y.at - x.at).slice(0, 15);
  });
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [copied, setCopied] = useState("");
  useEffect(() => {
    getCounts(list.map((r) => r.k)).then(setCounts);
  }, [list]);
  if (!list.length) return null;
  const copy = async (k: string, n?: string) => {
    const link = ropeLink(location.origin, k, n);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(k);
    } catch {
      prompt(t.copyLink, link);
    }
  };
  return (
    <div className="sec mine">
      <div className="h">{t.myRopes}</div>
      {list.map(({ k, n, a, g }) => {
        const status = !g ? t.notStarted : g.state === "play" ? t.inProgress : g.state === "win" ? t.films(g.chain.length) : "✕";
        const place = g?.place ? t.placeShort(g.place[0], g.place[1]) : counts[k] ? t.players(counts[k]) : "";
        return (
          <div key={k} className="row">
            <button className="opt" onClick={() => onOpen(k, n ?? "")}>
              <span className="l">
                <span>
                  <b>{n || `${a[0]} → ${a[1]}`}</b>
                  <small>{n ? `${a[0]} → ${a[1]} · ` : ""}{status}{place ? ` · ${place}` : ""}</small>
                </span>
              </span>
            </button>
            <button className="btn g sm" onClick={() => copy(k, n)}>{copied === k ? "✓" : t.copyShort}</button>
          </div>
        );
      })}
    </div>
  );
}

type Props = {
  onPlay: (a: number, b: number, noHints: boolean, name: string) => void;
  onOpen: (key: string, name: string) => void;
  initialName?: string;
};

export default function Create({ onPlay, onOpen, initialName = "" }: Props) {
  const { t } = useT();
  const [from, setFrom] = useState<Person | null>(null);
  const [to, setTo] = useState<Person | null>(null);
  const [best, setBest] = useState<number | null | undefined>(undefined); // undefined: checking, null: no path
  const [copied, setCopied] = useState(false);
  const [noHints, setNoHints] = useState(false);
  const [name, setName] = useState(initialName);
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
  const link = ready ? ropeLink(location.origin, ropeKey(from.id, to.id, noHints), name) : "";

  const remember = () => from && to && addMade({ k: ropeKey(from.id, to.id, noHints), n: cleanName(name) || undefined, a: [from.name, to.name], at: Date.now() });
  const copy = async () => {
    remember();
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
        <p className="lead">{t.createHelp} {t.tiebreak}</p>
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
          <label className="pick">
            <small>{t.ropeName}</small>
            <input
              value={name}
              maxLength={NAME_MAX}
              onChange={(e) => { setName(e.target.value); setCopied(false); }}
              placeholder={t.ropeNameHint}
              autoComplete="off"
            />
          </label>
          <label className="toggle">
            <input type="checkbox" checked={noHints} onChange={(e) => { setNoHints(e.target.checked); setCopied(false); }} />
            <span><b>{t.noHints}</b>{t.noHintsHelp}</span>
          </label>
          <input className="link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label={t.copyLink} />
          <div className="tools">
            <button className="btn" onClick={copy}>{copied ? `${t.linkCopied} ✓` : t.copyLink}</button>
            <button className="btn g" onClick={() => { remember(); onPlay(from.id, to.id, noHints, name); }}>{t.playIt}</button>
          </div>
        </div>
      )}
      <MyRopes onOpen={onOpen} />
    </div>
  );
}
