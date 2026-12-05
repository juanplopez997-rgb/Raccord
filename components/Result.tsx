"use client";
import type { Game } from "@/lib/game";
import { Countdown, Stars } from "./ui";

type Props = {
  game: Game;
  eyebrow: string;
  title: string;
  lostLine: string;
  note: string;
  onShare: () => void;
  onAgain: () => void;
};

export default function Result({ game, eyebrow, title, lostLine, note, onShare, onAgain }: Props) {
  const r = game.result!;
  const win = game.state === "win";
  return (
    <div className="res">
      <small>{eyebrow}</small>
      <h2>{title}</h2>
      {win ? (
        <>
          <div className="big"><Stars n={r.stars} /></div>
          <p>{r.summary} · <b>{r.points} pts</b></p>
        </>
      ) : (
        <p>{lostLine}</p>
      )}
      <div className="share">{r.share}</div>
      <div className="tools">
        <button className="btn" onClick={onShare}>{note || "Share"}</button>
        <button className="btn g" onClick={onAgain}>Play again</button>
      </div>
      {game.daily && <p className="nx">Next challenge in <Countdown /></p>}
    </div>
  );
}
