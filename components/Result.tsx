"use client";
import { clock, type Game } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { Countdown, Stars } from "./ui";

type Props = {
  game: Game;
  eyebrow: string;
  title: string;
  lostLine: string;
  note: string;
  onShare: () => void;
  onAgain: () => void;
  againLabel?: string;
};

/** The end of a game. A won rope leads with how obscure the way was (its rarity tier): that's what
    players show off. Everything else stays to one line; the rules live in the help screen. */
export default function Result({ game, eyebrow, title, lostLine, note, onShare, onAgain, againLabel }: Props) {
  const { t } = useT();
  const r = game.result!;
  const win = game.state === "win";
  const weird = win && game.kind === "rope" ? r.weird : undefined;
  return (
    <div className="res">
      {weird !== undefined ? (
        <>
          <p className="yay">{title}</p>
          <h2 className="tier">{t.weirdTier(weird)}</h2>
          <div className="meter" aria-label={`${t.weirdLabel} ${weird}/100`}>
            <span>{t.weirdLabel}</span>
            <div className="wb" aria-hidden><em style={{ width: `${Math.max(3, weird)}%` }} /></div>
            <b>{weird}</b>
          </div>
        </>
      ) : (
        <>
          <small>{eyebrow}</small>
          <h2>{title}</h2>
        </>
      )}
      {win ? (
        <p className="line">
          <Stars n={r.stars} className="st" />
          <span>{t.summary(game)}</span>
          {r.ms !== undefined && <span className="time">{clock(r.ms)}</span>}
        </p>
      ) : (
        game.kind !== "rope" || game.path.length ? <p className="line">{lostLine}</p> : null
      )}
      <div className="tools">
        <button className="btn" onClick={onShare}>{note || t.share}</button>
        <button className="btn g" onClick={onAgain}>{againLabel ?? t.playAgain}</button>
      </div>
      {game.daily && <p className="nx">{t.nextChallenge} <Countdown /></p>}
    </div>
  );
}
