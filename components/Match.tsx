"use client";
import { clock } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { PENALTY, matchTotals, pairNames, ropeScore, type Match } from "@/lib/match";
import Board from "./Board";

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
            <li key={i} className={g.state === "win" ? "" : "lost"}>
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
            </li>
          ))}
        </ol>
        <div className="tools">
          <button className="btn" onClick={onShare}>{note || t.share}</button>
          <button className="btn g" onClick={onAgain}>{t.makeAnother}</button>
        </div>
      </div>
      <Board
        rk={m.key}
        score={{ films: tot.films, weird: tot.weird, ms: tot.ms, hints: tot.hints }}
        ranked={!!m.ranked}
        tiebreak={m.noHints ? t.matchTiebreak : `${t.matchTiebreak} ${t.hintRule}`}
        place={m.place}
        onPlace={(r, total) => onChange({ ...m, ranked: true, place: [r, total] })}
      />
    </>
  );
}
