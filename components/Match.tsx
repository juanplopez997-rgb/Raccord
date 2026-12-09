"use client";
import { useState } from "react";
import { ensureSteps } from "@/lib/custom";
import { clock } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { PENALTY, matchTotals, pairNames, ropeScore, type Match } from "@/lib/match";
import { packPath } from "@/lib/rank";
import Board from "./Board";
import { Steps } from "./ui";

/** One bar per rope: green won, orange lost, white the one in play. */
export function Progress({ m }: { m: Match }) {
  return (
    <div className="prog" aria-hidden>
      {m.pairs.map((_, i) => {
        const g = m.ropes[i];
        return <span key={i} className={!g ? "" : g.state === "play" ? "cur" : g.state === "win" ? "done" : "lost"} />;
      })}
    </div>
  );
}

type Props = { m: Match; note: string; onShare: () => void; onAgain: () => void; onChange: (m: Match) => void };

/** The end of a match: the total, what each rope added, and the match's ranking. */
export function MatchResult({ m, note, onShare, onAgain, onChange }: Props) {
  const { t } = useT();
  const tot = matchTotals(m);
  const names = pairNames(m);
  // One rope open at a time, to see the films used; its films load first if this visit lacks them.
  const [open, setOpen] = useState<number | null>(null);
  const [ready, setReady] = useState<number | null>(null);
  const toggle = (i: number) => {
    if (open === i) return setOpen(null);
    setOpen(i);
    const g = m.ropes[i];
    ensureSteps([...g.chain, ...g.path]).then(() => setReady(i));
  };
  return (
    <>
      <div className="res">
        <p className="yay">{t.matchDone}</p>
        <h2 className="tier">{t.films(tot.films)}</h2>
        <p className="line">
          <span>{t.matchLine(m.pairs.length, tot.lost)}</span>
          <span className="time">{clock(tot.ms)}</span>
        </p>
        <ol className="sogas">
          {m.ropes.map((g, i) => (
            <li key={i} className={`${g.state === "win" ? "" : "lost"}${open === i ? " open" : ""}`}>
              <button className="row" onClick={() => toggle(i)} aria-expanded={open === i}>
                <span className="p">{i + 1}</span>
                <span>
                  <b>{names[i][0]} → {names[i][1]}</b>
                  {g.state !== "win" ? (
                    <small>{t.penaltyShort(g.best || PENALTY, g.hints)}</small>
                  ) : g.hints > 0 ? (
                    <small>{t.filmsHints(g.chain.length, g.hints)}</small>
                  ) : null}
                </span>
                <span className="f">{g.state === "win" ? "" : "✕ "}{ropeScore(g)}</span>
                <svg className="chev" viewBox="0 0 24 24" aria-hidden><path d="M9 6l6 6-6 6" /></svg>
              </button>
              {open === i && (
                <div className="way">
                  {ready !== i ? (
                    <p className="wait">{t.loadingRope}</p>
                  ) : (
                    <>
                      {g.chain.length > 0 && (
                        <>
                          <div className="lbl">{g.state === "win" ? t.yourWay : t.yourWayLost}</div>
                          <Steps list={g.chain} />
                        </>
                      )}
                      {g.path.length > 0 && (g.state !== "win" || g.chain.length > g.best) && (
                        <>
                          <div className="lbl">{t.shortestPath}</div>
                          <Steps list={g.path} />
                        </>
                      )}
                    </>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
        {open === null && <p className="tap">{t.tapRope}</p>}
        <div className="tools">
          <button className="btn" onClick={onShare}>{note || t.share}</button>
          <button className="btn g" onClick={onAgain}>{t.makeAnother}</button>
        </div>
      </div>
      <Board
        rk={m.key}
        score={{ films: tot.films, weird: tot.weird, ms: tot.ms, hints: tot.hints, path: packPath(m.pairs.map((_, i) => m.ropes[i]?.chain ?? [])) }}
        pairs={names}
        ranked={!!m.ranked}
        tiebreak={m.noHints ? t.matchTiebreak : `${t.matchTiebreak} ${t.hintRule}`}
        place={m.place}
        onPlace={(r, total) => onChange({ ...m, ranked: true, place: [r, total] })}
      />
    </>
  );
}
