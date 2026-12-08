"use client";
import { useEffect, useState } from "react";
import { clock, type RopeGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { enterBoard, getBoard, NICK_MAX, savedNick, type Board as Data, type Entry } from "@/lib/rank";

const TOP = 10;

/** A custom rope's ranking: a winner enters it under a nickname (required), everyone can see it. */
export default function Board({ g, onChange }: { g: RopeGame; onChange: (g: RopeGame) => void }) {
  const { t } = useT();
  const [b, setB] = useState<Data | null | undefined>(undefined); // undefined: loading, null: no rankings here
  const [nick, setNick] = useState(savedNick);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  // games finished before rankings existed have no time, so they can't be ranked fairly
  const canEnter = g.state === "win" && g.result?.ms !== undefined && !g.ranked;

  const show = (x: Data | null) => {
    setB(x);
    if (x?.rank && (g.place?.[0] !== x.rank || g.place?.[1] !== x.total)) onChange({ ...g, ranked: true, place: [x.rank, x.total] });
  };
  const load = async () => {
    setErr(false);
    try {
      show(await getBoard(g.custom!));
    } catch {
      setErr(true);
    }
  };
  const join = async (name: string) => {
    setBusy(true);
    setErr(false);
    try {
      show(await enterBoard(g, name));
    } catch {
      setErr(true);
    }
    setBusy(false);
  };

  useEffect(() => {
    // with a nickname from before, a winner goes straight in
    if (canEnter && savedNick()) join(savedNick());
    else load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.custom]);

  if (b === null) return null;
  const clean = nick.replace(/\s+/g, " ").trim();
  const row = (x: Entry, place: number) => (
    <li key={x.e} className={x.me ? "me" : ""}>
      <span className="p">{place}</span>
      <b>{x.n}</b>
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
      {b && g.state !== "win" && <p className="cap1">{t.lostNoRank}</p>}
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
      {b && b.total > 1 && <p className="cap1 tb">{t.tiebreakShort}</p>}
      {err && <p className="cap1 warn">{t.rankError}</p>}
      {b && <button className="more" onClick={load}>{t.refresh} ↻</button>}
    </div>
  );
}
