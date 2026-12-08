"use client";
import { clock, shareText, type Game } from "@/lib/game";
import { useT } from "@/lib/i18n";
import { SITE_HOST } from "@/lib/site";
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

export default function Result({ game, eyebrow, title, lostLine, note, onShare, onAgain, againLabel }: Props) {
  const { lang, t } = useT();
  const r = game.result!;
  const win = game.state === "win";
  return (
    <div className="res">
      <small>{eyebrow}</small>
      <h2>{title}</h2>
      {win ? (
        <>
          <div className="big"><Stars n={r.stars} /></div>
          <p>{t.summary(game)} · <b>{r.points} {t.pts}</b>{r.ms !== undefined && <> · <span className="time">⏱ {clock(r.ms)}</span></>}</p>
        </>
      ) : (
        <p>{game.kind === "rope" && !game.path.length ? "" : lostLine}</p>
      )}
      {r.weird !== undefined && (
        <div className="weird" title={t.weirdHelp}>
          <div className="wl"><span>{t.weirdLabel}</span><b>{r.weird}<small>/100</small></b><i>{t.weirdTier(r.weird)}</i></div>
          <div className="wb" aria-hidden><em style={{ width: `${Math.max(3, r.weird)}%` }} /></div>
          <p>{t.weirdHelp}</p>
        </div>
      )}
      {game.kind === "rope" && game.custom && win && <p className="tb">{t.tiebreak}</p>}
      <div className="share">{shareText(game, lang, SITE_HOST)}</div>
      <div className="tools">
        <button className="btn" onClick={onShare}>{note || t.share}</button>
        <button className="btn g" onClick={onAgain}>{againLabel ?? t.playAgain}</button>
      </div>
      {game.daily && <p className="nx">{t.nextChallenge} <Countdown /></p>}
    </div>
  );
}
