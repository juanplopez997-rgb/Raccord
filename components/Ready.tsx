"use client";
import { useEffect, useState } from "react";
import { personName } from "@/lib/catalog";
import { useT } from "@/lib/i18n";
import { getCounts } from "@/lib/rank";
import { Avatar } from "./ui";

const SHOWN = 4; // ropes listed before a match starts; the rest are counted

type Props = {
  /** The rope's or match's key, as in its link: its ranking says how many played it. */
  rk: string;
  name?: string;
  pairs: [number, number][];
  match: boolean;
  noHints: boolean;
  onStart: () => void;
  onRules: () => void;
};

/** What someone who opens a rope's or match's link sees first: what it is, how it's won and how many
    played it. The clock starts with "Start", not while they read. */
export default function Ready({ rk, name, pairs, match, noHints, onStart, onRules }: Props) {
  const { t } = useT();
  const [count, setCount] = useState<number | null>(null); // null: unknown (no rankings here)
  useEffect(() => {
    getCounts([rk]).then((c) => setCount(rk in c ? c[rk] : null));
  }, [rk]);
  const [a, b] = pairs[0];
  return (
    <div className="ready">
      <small>{[match ? t.matchOf(pairs.length) : t.customRope, noHints ? t.noHints : ""].filter(Boolean).join(" · ")}</small>
      <h2>{name || (match ? t.matchTitle : `${personName(a)} → ${personName(b)}`)}</h2>
      {match ? (
        <ul className="ropes">
          {pairs.slice(0, SHOWN).map(([x, y], i) => (
            <li key={i}>
              <span className="n">{i + 1}</span>
              <span className="duo2"><Avatar id={x} small /><Avatar id={y} small /></span>
              <span className="txt"><b>{personName(x)} → {personName(y)}</b></span>
            </li>
          ))}
          {pairs.length > SHOWN && <li className="rest">{t.readyMore(pairs.length - SHOWN)}</li>}
        </ul>
      ) : (
        <div className="duo">
          <div><Avatar id={a} /><span>{personName(a)}</span></div>
          <i aria-hidden>→</i>
          <div><Avatar id={b} /><span>{personName(b)}</span></div>
        </div>
      )}
      <p className="rule">{match ? t.readyMatch(pairs.length) : t.readyRope(personName(a), personName(b))}</p>
      {count !== null && <p className="cnt">{count ? t.readyPlayed(count) : t.readyFirst}</p>}
      <button className="btn wide" onClick={onStart}>{t.start}</button>
      <p className="clk">{t.readyClock}</p>
      <button className="more" onClick={onRules}>{t.howToPlay}</button>
    </div>
  );
}
