"use client";
import { useEffect, useMemo, useState } from "react";
import { loadExtra, people, personName, type Person } from "@/lib/catalog";
import { NAME_MAX, cleanName, ensurePerson, ropeKey, ropeLink } from "@/lib/custom";
import { MATCH_MAX, MATCH_MIN, matchKey, matchLink, matchOver, matchTotals, type Match } from "@/lib/match";
import { getBoard, getCounts, type Board } from "@/lib/rank";
import { addMade, loadMade, playedCustom, playedMatches } from "@/lib/storage";
import { clock, newRope, shortestPath, type RopeGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { Face, know, useActorSearch, type Found } from "./ActorSearch";
import { Nudge, useAccount } from "./Account";
import { Avatar } from "./ui";

/** A match's key has a dot between ropes; a rope's never does. */
const isMatchKey = (k: string) => k.includes(".");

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

/** One of your ropes' or matches' ranking, opened in the list: the top three and how many more. */
function MiniBoard({ k }: { k: string }) {
  const { t } = useT();
  const [b, setB] = useState<Board | null | undefined>(undefined);
  useEffect(() => {
    getBoard(k).then(setB, () => setB(null));
  }, [k]);
  if (b === undefined) return <p className="empty-msg">{t.loadingRank}</p>;
  if (!b || !b.top.length) return <p className="empty-msg">{t.rankEmpty}</p>;
  const top = b.top.slice(0, 3);
  return (
    <ol className="lb mini">
      {top.map((x, i) => (
        <li key={x.e} className={x.me ? "me" : ""}>
          <span className="p">{i + 1}</span>
          <span className="nm"><b>{x.n}</b>{x.h > 0 && <i>{t.plusHints(x.h)}</i>}</span>
          <span>{x.f}</span>
          <span>{x.w}</span>
          <span>{clock(x.t)}</span>
        </li>
      ))}
      {b.total > top.length && <li className="gap">{t.moreRows(b.total - top.length)}</li>}
    </ol>
  );
}

/** The ropes and matches you created or played (on this device, or on any with an account), newest
    first: your result and place in each, and for the ones you made, how many played and their ranking. */
export function MyRopes({ onOpen, signinBack }: { onOpen: (key: string, name: string) => void; signinBack?: string }) {
  const { t } = useT();
  const { version, user } = useAccount();
  type Item = { k: string; n?: string; a: [string, string]; at: number; ropes?: number; g?: RopeGame; m?: Match; made?: boolean };
  const list = useMemo(() => {
    const made = loadMade();
    const madeKeys = new Set(made.map((x) => x.k));
    const played: Item[] = playedCustom().map((g) => ({ k: g.custom!, n: g.name, a: g.names ?? [personName(g.start), personName(g.target)], at: g.startedAt ?? 0, g }));
    const matches: Item[] = playedMatches().map((m) => ({ k: m.key, n: m.name, a: [personName(m.pairs[0][0]), personName(m.pairs[0][1])], at: m.startedAt, ropes: m.pairs.length, m }));
    const seen = new Set([...played, ...matches].map((x) => x.k));
    return [...played, ...matches, ...made.filter((x) => !seen.has(x.k)).map(({ m, ...x }): Item => ({ ...x, ropes: m }))]
      .map((x) => ({ ...x, made: madeKeys.has(x.k) }))
      .sort((x, y) => y.at - x.at);
    // version: the account brought data from other devices
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);
  const [all, setAll] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [copied, setCopied] = useState("");
  const [open, setOpen] = useState("");
  const shown = all ? list : list.slice(0, 15);
  useEffect(() => {
    getCounts(shown.map((r) => r.k)).then(setCounts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, all]);
  if (!list.length) return null;
  const copy = async (k: string, n?: string) => {
    const link = isMatchKey(k) ? matchLink(location.origin, k, n) : ropeLink(location.origin, k, n);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(k);
    } catch {
      prompt(t.copyLink, link);
    }
  };
  return (
    <div className="sec mine">
      <div className="h">{t.myRopes}{user && <span>{t.syncedMany}</span>}</div>
      <Nudge back={signinBack}>{t.nudgeMine}</Nudge>
      {shown.map(({ k, n, a, ropes, g, m, made }) => {
        const status = ropes
          ? !m ? t.notStarted : !matchOver(m) ? t.inProgress : t.films(matchTotals(m).films)
          : !g ? t.notStarted : g.state === "play" ? t.inProgress : g.state === "win" ? t.films(g.chain.length) : "✕";
        const at = g?.place ?? m?.place;
        const place = at ? t.placeShort(at[0], at[1]) : made && counts[k] ? t.playedBy(counts[k]) : counts[k] ? t.players(counts[k]) : "";
        const what = ropes ? t.matchOf(ropes) : `${a[0]} → ${a[1]}`;
        return (
          <div key={k}>
            <div className="row">
              <button className="opt" onClick={() => onOpen(k, n ?? "")}>
                <span className="l">
                  <span>
                    <b>{n || what}{made && <i className="tag">{t.madeByYou}</i>}</b>
                    <small>{n ? `${what} · ` : ""}{status}{place ? ` · ${place}` : ""}</small>
                  </span>
                </span>
              </button>
              {made && (
                <button className="btn g sm" aria-expanded={open === k} onClick={() => setOpen(open === k ? "" : k)}>
                  {t.rankingShort}{open === k ? " ▴" : ""}
                </button>
              )}
              <button className="btn g sm" onClick={() => copy(k, n)}>{copied === k ? "✓" : t.copyShort}</button>
            </div>
            {open === k && <MiniBoard k={k} />}
          </div>
        );
      })}
      {!all && list.length > shown.length && <button className="more" onClick={() => setAll(true)}>{t.showAll} ({list.length})</button>}
    </div>
  );
}

/** A rope of the match being made. best: shortest path in films (undefined while checking, null if none known). */
type Pair = { a: Person; b: Person; best?: number | null };
const same = (p: Pair, q: Pair) => p.a.id === q.a.id && p.b.id === q.b.id;

type Props = {
  onPlay: (a: number, b: number, noHints: boolean, name: string) => void;
  onPlayMatch: (key: string, name: string) => void;
  onOpen: (key: string, name: string) => void;
  initialName?: string;
  initialKind?: "one" | "match";
};

export default function Create({ onPlay, onPlayMatch, onOpen, initialName = "", initialKind = "one" }: Props) {
  const { t } = useT();
  const [kind, setKind] = useState(initialKind);
  const [from, setFrom] = useState<Person | null>(null);
  const [to, setTo] = useState<Person | null>(null);
  const [best, setBest] = useState<number | null | undefined>(undefined); // undefined: checking, null: no path
  const [copied, setCopied] = useState(false);
  const [noHints, setNoHints] = useState(false);
  const [name, setName] = useState(initialName);
  const [, setExtraReady] = useState(false);
  // a match: its ropes, and whether the two pickers for the next one are open
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [adding, setAdding] = useState(false);
  const [dup, setDup] = useState(false);

  // Argentine cinema (full casts) loads in the background, so its actors show up in the search too.
  useEffect(() => {
    loadExtra().then(() => setExtraReady(true));
  }, []);

  useEffect(() => {
    setCopied(false);
    if (kind !== "one" || !from || !to) return;
    let stale = false;
    setBest(undefined);
    Promise.all([ensurePerson(from.id), ensurePerson(to.id)]).then(() => {
      if (!stale) setBest(shortestPath(from.id, to.id)?.length ?? null);
    });
    return () => {
      stale = true;
    };
  }, [from, to, kind]);

  // In a match, picking both ends adds the rope to the list and closes the pickers.
  useEffect(() => {
    if (kind !== "match" || !from || !to) return;
    if (from.id !== to.id) addPair({ a: from, b: to });
    setFrom(null);
    setTo(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, kind]);

  // Each rope added by hand gets its shortest path, once both actors' films are loaded.
  useEffect(() => {
    let stale = false;
    for (const p of pairs)
      if (p.best === undefined)
        Promise.all([ensurePerson(p.a.id), ensurePerson(p.b.id)]).then(() => {
          if (stale) return;
          const best = shortestPath(p.a.id, p.b.id)?.length ?? null;
          setPairs((prev) => prev.map((q) => (same(q, p) ? { ...q, best } : q)));
        });
    return () => {
      stale = true;
    };
  }, [pairs]);

  const addPair = (p: Pair) => {
    setCopied(false);
    setAdding(false);
    if (pairs.some((q) => same(q, p))) return setDup(true);
    setDup(false);
    setPairs((prev) => (prev.length < MATCH_MAX ? [...prev, p] : prev));
  };
  /** A random rope between two well-known actors, two or three films apart (like free play). */
  const draw = () => {
    for (let k = 0; k < 30; k++) {
      const g = newRope(false);
      const a = people.get(g.start), b = people.get(g.target);
      if (a && b && !pairs.some((q) => q.a.id === a.id && q.b.id === b.id)) return addPair({ a, b, best: g.best });
    }
  };

  const ready = kind === "one" ? from && to && from.id !== to.id : pairs.length >= MATCH_MIN;
  const mk = kind === "match" && ready ? matchKey(pairs.map((p) => [p.a.id, p.b.id]), noHints) : "";
  const link = !ready ? "" : kind === "match" ? matchLink(location.origin, mk, name) : ropeLink(location.origin, ropeKey(from!.id, to!.id, noHints), name);

  const remember = () => {
    if (kind === "match") {
      if (ready) addMade({ k: mk, n: cleanName(name) || undefined, a: [pairs[0].a.name, pairs[0].b.name], at: Date.now(), m: pairs.length });
    } else if (from && to) addMade({ k: ropeKey(from.id, to.id, noHints), n: cleanName(name) || undefined, a: [from.name, to.name], at: Date.now() });
  };
  const copy = async () => {
    remember();
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      prompt(t.copyLink, link);
    }
  };
  const play = () => {
    remember();
    if (kind === "match") onPlayMatch(mk, name);
    else if (from && to) onPlay(from.id, to.id, noHints, name);
  };
  const pick = (k: "one" | "match") => {
    setKind(k);
    setFrom(null);
    setTo(null);
    setCopied(false);
  };

  return (
    <div className="create">
      <div className="sec">
        <div className="h">{t.createTitle}</div>
        <div className="kind" role="group">
          <button className={kind === "one" ? "on" : ""} aria-pressed={kind === "one"} onClick={() => pick("one")}>{t.oneRope}</button>
          <button className={kind === "match" ? "on" : ""} aria-pressed={kind === "match"} onClick={() => pick("match")}>{t.matchTab}</button>
        </div>
        {kind === "one" ? (
          <>
            <p className="lead">{t.createHelp} {t.tiebreak}</p>
            <ActorPicker label={t.fromActor} value={from} onPick={setFrom} />
            <ActorPicker label={t.toActor} value={to} onPick={setTo} />
            {from && to && (
              <button className="more" onClick={() => { setFrom(to); setTo(from); }}>{t.swap} ⇅</button>
            )}
          </>
        ) : (
          <>
            <p className="lead">{t.matchHelp}</p>
            {pairs.length > 0 && (
              <ul className="ropes">
                {pairs.map((p, i) => (
                  <li key={`${p.a.id}-${p.b.id}`}>
                    <span className="n">{i + 1}</span>
                    <span className="duo2"><Avatar id={p.a.id} small /><Avatar id={p.b.id} small /></span>
                    <span className="txt">
                      <b>{p.a.name} → {p.b.name}</b>
                      <small>{p.best === undefined ? t.checkingPath : p.best === null ? t.bestUnknown : t.shortestIs(p.best)}</small>
                    </span>
                    <button className="x" aria-label={`${t.removeRope}: ${p.a.name} → ${p.b.name}`} onClick={() => { setPairs((prev) => prev.filter((q) => !same(q, p))); setCopied(false); setDup(false); }}>✕</button>
                  </li>
                ))}
              </ul>
            )}
            {adding ? (
              <div className="adding">
                <ActorPicker label={t.fromActor} value={from} onPick={setFrom} />
                <ActorPicker label={t.toActor} value={to} onPick={setTo} />
                <button className="more" onClick={() => { setAdding(false); setFrom(null); setTo(null); }}>{t.cancel}</button>
              </div>
            ) : pairs.length < MATCH_MAX && (
              <div className="adders">
                <button className="btn g sm" onClick={() => { setAdding(true); setDup(false); }}>{t.addRope}</button>
                <button className="btn g sm" onClick={draw}>{t.drawPair} ⟳</button>
              </div>
            )}
            {dup && <p className="cap1 warn">{t.dupPair}</p>}
            <p className="count">{t.matchCount(pairs.length)}</p>
          </>
        )}
      </div>
      {ready && (
        <div className="sec pt4">
          {kind === "one" && <p className="cap1">{best === undefined ? t.checkingPath : best === null ? t.noPathYet : t.shortestIs(best)}</p>}
          {kind === "one" && best === 1 && <p className="cap1 warn">{t.tooEasy}</p>}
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
            <button className="btn g" onClick={play}>{t.playIt}</button>
          </div>
        </div>
      )}
      <MyRopes onOpen={onOpen} signinBack="create" />
    </div>
  );
}
