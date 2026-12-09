"use client";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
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
  /** After a daily: today's other game, while it's still to play. */
  onOther?: Other;
};
export type Other = { name: string; go: () => void };

const CLIMB_DELAY = 450; // the chain lights up first
/** How long the weirdness takes to climb to w: the rarer the rope, the longer the wait. */
const climbMs = (w: number) => 500 + w * 14;

/** Counts from 0 up to `to`, slowing down near the end; shows `to` at once when not running. */
function useClimb(to: number | undefined, run: boolean) {
  const [v, setV] = useState(run ? 0 : to);
  useEffect(() => {
    if (to === undefined || !run) {
      setV(to);
      return;
    }
    let raf = 0;
    const t0 = performance.now() + CLIMB_DELAY;
    const dur = climbMs(to);
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / dur));
      setV(Math.round(to * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, run]);
  return v;
}

/** The end of a game. A won rope leads with how obscure the way was (its rarity tier): that's what
    players show off. Everything else stays to one line; the rules live in the help screen.
    Right after a win the weirdness climbs from 0 through the tiers until it lands on this rope's;
    a game opened already finished just shows its result. */
export default function Result({ game, eyebrow, title, lostLine, note, onShare, onAgain, againLabel, onOther }: Props) {
  const { t } = useT();
  const r = game.result!;
  const win = game.state === "win";
  const weird = win && game.kind === "rope" ? r.weird : undefined;
  // With reduced motion on (as Windows does with "Animation effects" off) it still plays, fading only.
  const run = useMemo(() => r.at !== undefined && Date.now() - r.at < 3000, [r]);
  const shown = useClimb(weird, run) ?? weird;
  const landed = shown === weird;
  // when the rest of the result comes in: once the weirdness has landed
  const land = run && weird !== undefined ? CLIMB_DELAY + climbMs(weird) : 250;

  useEffect(() => {
    if (run && win && landed) navigator.vibrate?.(18);
  }, [run, win, landed]);

  const cls = ["res", run && "fresh", run && win && "won", run && landed && "landed"].filter(Boolean).join(" ");
  return (
    <div className={cls} style={{ "--land": `${land}ms` } as CSSProperties}>
      {weird !== undefined && shown !== undefined ? (
        <>
          <p className="yay">{title}</p>
          <h2 className="tier" aria-label={t.weirdTier(weird)}>
            <span key={t.weirdTier(shown)} aria-hidden>{t.weirdTier(shown)}</span>
          </h2>
          <div className="meter" aria-label={`${t.weirdLabel} ${weird}/100`}>
            <span>{t.weirdLabel}</span>
            <div className="wb" aria-hidden><em style={{ width: `${Math.max(3, shown)}%` }} /></div>
            <b aria-hidden>{shown}</b>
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
      {onOther && (
        <button className="other" onClick={onOther.go}>
          <span>{t.nowOther(onOther.name)}</span>
          <b aria-hidden>→</b>
        </button>
      )}
      {game.daily && <p className="nx">{t.nextChallenge} <Countdown /></p>}
    </div>
  );
}
