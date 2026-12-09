"use client";
import { useEffect, useState } from "react";
import { clock } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { Nudge } from "./Account";
import { enterBoard, getBoard, NICK_MAX, savedNick, type Board as Data, type Entry, type Score } from "@/lib/rank";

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
};

/** A custom rope's or match's ranking: a finisher enters it under a nickname (required), everyone can see it. */
export default function Board({ rk, score, ranked, lost, tiebreak, onPlace, place }: Props) {
  const { t } = useT();
  const [b, setB] = useState<Data | null | undefined>(undefined); // undefined: loading, null: no rankings here
  const [nick, setNick] = useState(savedNick);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const canEnter = !!score && !ranked;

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
    try {
      show(await enterBoard(rk, score, name));
    } catch {
      setErr(true);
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
  const row = (x: Entry, place: number) => (
    <li key={x.e} className={x.me ? "me" : ""}>
      <span className="p">{place}</span>
      {/* films already count each hint; the tag says how many of them were hints */}
      <span className="nm"><b>{x.n}</b>{x.h > 0 && <i>{t.plusHints(x.h)}</i>}</span>
      <span>{x.f}</span>
      <span>{x.w}</span>
      <span>{clock(x.t)}</span>
    </li>
  );

  return (
    <div className="sec board">
      <div className="h">{t.rankTitle}{b && <span>{t.players(b.total)}</span>}</div>
      {canEnter && !busy && (
        <form className="nick" onSubmit={(e) => { e.preventDefault(); if (clean) join(clean); }}>
          <label htmlFor="nick">{t.nickLabel}</label>
          <div>
            <input id="nick" value={nick} maxLength={NICK_MAX} onChange={(e) => setNick(e.target.value)} placeholder={t.nickHint} autoComplete="nickname" />
            <button className="btn" disabled={!clean}>{t.joinRanking}</button>
          </div>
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
      {b && b.total > 1 && <p className="cap1 tb">{tiebreak}</p>}
      {err && <p className="cap1 warn">{t.rankError}</p>}
      {b && <button className="more" onClick={load}>{t.refresh} ↻</button>}
      {b && (b.rank || canEnter) && <Nudge className="after">{t.nudgeResult}</Nudge>}
    </div>
  );
}
