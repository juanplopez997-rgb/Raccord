"use client";
import { Fragment, useEffect, useState } from "react";
import { ensureSteps } from "@/lib/custom";
import { clock, type Step } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { Nudge } from "./Account";
import { enterBoard, getBoard, getPath, NameTaken, NICK_MAX, savedNick, type Board as Data, type Entry, type Score } from "@/lib/rank";
import { Steps } from "./ui";

const TOP = 10;

type Props = {
  /** The rope's or match's key. */
  rk: string;
  /** What this device would enter; null when it can't (a lost rope, a game from before rankings). */
  score: Score | null;
  /** This device already entered. */
  ranked: boolean;
  /** A lost rope: says why it isn't ranked. */
  lost?: boolean;
  tiebreak: string;
  onPlace: (rank: number, total: number) => void;
  /** Shown with the place, e.g. how a match's total came out. */
  place?: [number, number];
  /** A match's ropes, by their actors' names: heads each rope of a player's films. */
  pairs?: [string, string][];
};

/** A custom rope's or match's ranking: a finisher enters it under a nickname (required), everyone can see it. */
export default function Board({ rk, score, ranked, lost, tiebreak, onPlace, place, pairs }: Props) {
  const { t } = useT();
  const [b, setB] = useState<Data | null | undefined>(undefined); // undefined: loading, null: no rankings here
  const [nick, setNick] = useState(savedNick);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const [taken, setTaken] = useState(false); // the nickname is someone else's
  const canEnter = !!score && !ranked;
  // Once in the ranking, a player can open any row to see the films used (rope by rope in a match).
  // undefined: loading, null: none were kept, false: couldn't load.
  const [open, setOpen] = useState<string | null>(null);
  const [ways, setWays] = useState<Record<string, Step[][] | null | false | undefined>>({});
  const toggle = (e: string) => {
    if (open === e) return setOpen(null);
    setOpen(e);
    if (ways[e]) return;
    setWays((w) => ({ ...w, [e]: undefined }));
    getPath(rk, e)
      .then(async (w) => {
        if (w) await ensureSteps(w.flat());
        setWays((x) => ({ ...x, [e]: w }));
      })
      .catch(() => setWays((x) => ({ ...x, [e]: false })));
  };
  const targets = rk.split(".").filter((p) => p !== "0").map((p) => Number(p.split("-")[1]));

  const show = (x: Data | null) => {
    setB(x);
    if (x?.rank && (place?.[0] !== x.rank || place?.[1] !== x.total)) onPlace(x.rank, x.total);
  };
  const load = async () => {
    setErr(false);
    try {
      show(await getBoard(rk));
    } catch {
      setErr(true);
    }
  };
  const join = async (name: string) => {
    if (!score) return;
    setBusy(true);
    setErr(false);
    setTaken(false);
    try {
      show(await enterBoard(rk, score, name));
    } catch (e) {
      if (e instanceof NameTaken) {
        setTaken(true);
        load(); // the ranking still shows while another name is picked
      } else setErr(true);
    }
    setBusy(false);
  };

  useEffect(() => {
    // with a nickname from before, a finisher goes straight in
    if (canEnter && savedNick()) join(savedNick());
    else load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rk]);

  if (b === null) return null;
  const clean = nick.replace(/\s+/g, " ").trim();
  const canOpen = !!b?.mine;
  const way = (e: string) => {
    const w = ways[e];
    if (w === undefined) return <p className="wait">{t.loadingWay}</p>;
    if (!w) return <p className="wait">{w === false ? t.wayError : t.wayNone}</p>;
    if (!pairs) return <Steps list={w[0] ?? []} />;
    return w.map((c, i) => (
      <Fragment key={i}>
        <div className="lbl">
          {i + 1} · {pairs[i]?.[0]} → {pairs[i]?.[1]}
          {c[c.length - 1]?.to !== targets[i] && <span className="x"> ✕</span>}
        </div>
        {c.length ? <Steps list={c} /> : <p className="wait">{t.noFilmsUsed}</p>}
      </Fragment>
    ));
  };
  const row = (x: Entry, place: number) => {
    const opens = canOpen && !!x.p;
    const cells = (
      <>
        <span className="p">{place}</span>
        {/* films already count each hint; the tag says how many of them were hints */}
        <span className="nm">
          <b>{x.n}</b>
          {x.h > 0 && <i>{t.plusHints(x.h)}</i>}
          {opens && <svg className="chev" viewBox="0 0 24 24" aria-hidden><path d="M9 6l6 6-6 6" /></svg>}
        </span>
        <span>{x.f}</span>
        <span>{x.w}</span>
        <span>{clock(x.t)}</span>
      </>
    );
    if (!opens) return <li key={x.e} className={x.me ? "me" : ""}>{cells}</li>;
    const on = open === x.e;
    return (
      <li key={x.e} className={`has${x.me ? " me" : ""}${on ? " open" : ""}`}>
        <button className="r" onClick={() => toggle(x.e)} aria-expanded={on}>{cells}</button>
        {on && <div className="way">{way(x.e)}</div>}
      </li>
    );
  };

  return (
    <div className="sec board">
      <div className="h">{t.rankTitle}{b && <span>{t.players(b.total)}</span>}</div>
      {canEnter && !busy && (
        <form className="nick" onSubmit={(e) => { e.preventDefault(); if (clean) join(clean); }}>
          <label htmlFor="nick">{t.nickLabel}</label>
          <div>
            <input id="nick" value={nick} maxLength={NICK_MAX} onChange={(e) => { setNick(e.target.value); setTaken(false); }} placeholder={t.nickHint} autoComplete="nickname" />
            <button className="btn" disabled={!clean || taken}>{t.joinRanking}</button>
          </div>
          {taken && <p className="taken">{t.nameTaken}</p>}
        </form>
      )}
      {(b === undefined || busy) && <p className="cap1">{t.loadingRank}</p>}
      {b?.rank && <p className="place">{t.yourPlace(b.rank, b.total)}</p>}
      {b && lost && <p className="cap1">{t.lostNoRank}</p>}
      {b && (b.top.length ? (
        <ol className="lb">
          <li className="hd"><span className="p">#</span><b /><span>{t.colFilms}</span><span>{t.colWeird}</span><span>{t.colTime}</span></li>
          {b.top.map((x, i) => row(x, i + 1))}
          {b.mine && b.rank && b.rank > TOP && <>
            <li className="gap">…</li>
            {row({ ...b.mine, me: true }, b.rank)}
          </>}
        </ol>
      ) : <p className="empty-msg">{t.rankEmpty}</p>)}
      {b?.mine && open === null && [...b.top, b.mine].some((x) => x.p) && <p className="cap1 tap">{t.tapName}</p>}
      {b && b.total > 1 && <p className="cap1 tb">{tiebreak}</p>}
      {err && <p className="cap1 warn">{t.rankError}</p>}
      {b && <button className="more" onClick={load}>{t.refresh} ↻</button>}
      {b && (b.rank || canEnter) && <Nudge className="after">{t.nudgeResult}</Nudge>}
    </div>
  );
}
