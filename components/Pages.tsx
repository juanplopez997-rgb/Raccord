"use client";
import { SOURCE, filmographies, movieById, personName } from "@/lib/catalog";
import { dayNumber, newRope, type GameId } from "@/lib/game";
import { LangToggle, useT } from "@/lib/i18n";
import { CONTACT_EMAIL, SOCIALS, feedbackHref } from "@/lib/site";
import { useMemo, useState } from "react";
import { currentStreak, getStats, loadDaily, todaysResult } from "@/lib/storage";
import { Avatar, Countdown, Poster, Seg, Stars } from "./ui";

export const GAMES: Record<GameId, { name: string; cover: string }> = {
  rope: { name: "Rope", cover: "/covers/rope.jpg" },
  director: { name: "Director", cover: "/covers/director.jpg" },
};
const IDS: GameId[] = ["rope", "director"];

function Status({ id }: { id: GameId }) {
  const { t } = useT();
  const g = todaysResult(id);
  if (!g) return <span className="st no">{t.notPlayed}</span>;
  return g.state === "win" ? <Stars n={g.result!.stars} className="st" /> : <span className="st lost">{t.missed}</span>;
}

/** Today's Rope pair (the same one the daily deals) and, once Director is done, its answer. */
function useToday() {
  return useMemo(() => {
    let pair: [number, number] | null = null;
    try {
      const g = loadDaily("rope") ?? newRope(true);
      if (g.kind === "rope") pair = [g.start, g.target];
    } catch {}
    const d = todaysResult("director");
    return { pair, director: d?.kind === "director" ? personName(filmographies[d.index].director) : null };
  }, []);
}

export function Home({ open, stats }: { open: (id: GameId, mode: "d" | "n") => void; stats: (id: GameId) => void }) {
  const { t } = useT();
  const date = new Date().toLocaleDateString(t.locale, { weekday: "long", month: "long", day: "numeric" });
  const streak = Math.max(...IDS.map((id) => currentStreak(getStats(id))));
  const { pair, director } = useToday();
  const line = (id: GameId) =>
    id === "rope" && pair ? t.ropePair(personName(pair[0]), personName(pair[1])) : id === "director" && director ? director : t.games[id].tagline;
  return (
    <>
      <div className="mast">
        <h2 className="lock"><span className="mark" aria-hidden><i /><i /><i /></span>Raccord</h2>
        <div className="slate"><b>{t.no} {dayNumber()}</b><span>{date}</span></div>
      </div>
      <div className="decks">
        {IDS.map((id) => (
          <div key={id} className={`deck${id === "rope" ? " kb" : " minor"}`}>
            <button className="play" onClick={() => open(id, "d")} aria-label={t.playToday(GAMES[id].name)}>
              <img src={GAMES[id].cover} alt="" />
              <span className="chip"><Status id={id} /></span>
              {id === "rope" && pair && <span className="duo" aria-hidden><Avatar id={pair[0]} small /><i /><Avatar id={pair[1]} small /></span>}
              <span className="ct"><b>{GAMES[id].name}</b><i>{line(id)}</i></span>
            </button>
            <button className="free" onClick={() => open(id, "n")}>{t.freePlay}</button>
          </div>
        ))}
      </div>
      <div className="foot">
        <button onClick={() => stats("rope")}>{t.streak(streak)}</button>
        <span>{t.nextIn} <Countdown /></span>
      </div>
      <p className="note fbl"><Feedback /></p>
      <Socials />
      {SOURCE === "sample" && (
        <p className="note">Running on the sample catalog. Add a TMDB key and run <code>npm run data</code> to load real films, faces and posters.</p>
      )}
    </>
  );
}

export function Stats({ id, onPick, onOpen }: { id: GameId; onPick: (id: GameId) => void; onOpen: (id: GameId) => void }) {
  const { t } = useT();
  const s = getStats(id);
  const max = Math.max(1, ...s.dist);
  const g = todaysResult(id);
  const hi = g ? (g.state === "win" ? g.result!.bucket : 4) : -1;
  return (
    <>
      <Seg items={IDS.map((k) => [k, GAMES[k].name] as [GameId, string])} on={id} onPick={onPick} />
      <div className="sec">
        <div className="nums">
          <div><b>{s.played}</b><span>{t.played}</span></div>
          <div><b>{s.played ? Math.round((100 * s.won) / s.played) : 0}%</b><span>{t.won}</span></div>
          <div><b>{currentStreak(s)}</b><span>{t.streakShort}</span></div>
          <div><b>{s.best}</b><span>{t.best}</span></div>
        </div>
      </div>
      <div className="sec pt4">
        <div className="h">{t.distribution} <b>{t.dailies(s.played)}</b></div>
        <div className="hist">
          {s.dist.map((v, i) => (
            <div key={i} className={i === hi ? "hi" : ""}>
              {v || ""}
              <em style={{ height: `${v ? Math.max(4, (90 * v) / max) : 3}%` }} />
            </div>
          ))}
        </div>
        <div className="hl">{t.games[id].dist.map((l) => <span key={l}>{l}</span>)}</div>
      </div>
      <div className="sec pt4">
        <div className="h">{t.today}</div>
        <div className="today">
          {g ? (
            <span>
              {g.state === "win" ? <Stars n={g.result!.stars} className="st" /> : <span className="st lost">{t.missed}</span>}
            </span>
          ) : (
            <span className="st no">{t.notPlayedYet}</span>
          )}
          <button className={`btn sm${g ? " g" : ""}`} onClick={() => onOpen(id)}>{g ? t.view : t.play}</button>
        </div>
      </div>
    </>
  );
}

function Socials() {
  return (
    <div className="socials">
      <a href={SOCIALS.instagram} target="_blank" rel="noopener" aria-label="Instagram">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
      </a>
      <a href={SOCIALS.x} target="_blank" rel="noopener" aria-label="X">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
      </a>
    </div>
  );
}

/** Opens the mail app, and also copies the address: on desktop there's often no mail app to open. */
function Feedback({ button }: { button?: boolean }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const done = () => { setCopied(true); setTimeout(() => setCopied(false), 2500); };
  const legacy = () => {
    const ta = document.createElement("textarea");
    ta.value = CONTACT_EMAIL;
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { if (document.execCommand("copy")) done(); } catch {}
    ta.remove();
  };
  const copy = () => {
    if (navigator.clipboard) navigator.clipboard.writeText(CONTACT_EMAIL).then(done, legacy);
    else legacy();
  };
  return (
    <>
      <a className={button ? "btn wide fb" : undefined} href={feedbackHref(t.feedbackSubject)} onClick={copy}>{t.feedbackCta}</a>
      <span className="fbm">{copied ? <b>{t.feedbackCopied} ✓</b> : CONTACT_EMAIL}</span>
    </>
  );
}

export function Help({ onStart }: { onStart: () => void }) {
  const { t } = useT();
  return (
    <div className="help">
      <div className="hero"><p>{t.helpHero}</p></div>
      <div className="sec">
        <div className="h">Rope</div>
        <p>{t.helpRope}</p>
      </div>
      <div className="sec">
        <div className="h">Director</div>
        <p>{t.helpDirector}</p>
      </div>
      <div className="sec">
        <div className="h">{t.helpDailyTitle}</div>
        <p>{t.helpDaily}</p>
      </div>
      <div className="sec"><button className="btn wide" onClick={onStart}>{t.startPlaying}</button></div>
      <div className="sec">
        <div className="h">{t.feedbackTitle}</div>
        <p>{t.feedbackText}</p>
        <Feedback button />
        <Socials />
      </div>
      <div className="sec pt0">
        <div className="h">{t.credits}</div>
        <p className="credit">{t.tmdb}</p>
      </div>
    </div>
  );
}

function Film({ id, className = "" }: { id: number; className?: string }) {
  const m = movieById.get(id);
  return m ? <Poster movie={m} className={className} /> : <div className={`pst ${className}`} />;
}

export function Intro({ onStart, onRules }: { onStart: () => void; onRules: () => void }) {
  const { t } = useT();
  return (
    <div className="intro">
      <LangToggle className="in-lang" />
      <div className="in-top">
        <h1 className="lock big"><span className="mark" aria-hidden><i /><i /><i /></span>Raccord</h1>
        <p>{t.tagline}</p>
      </div>
      <div className="teas">
        <div className="tea t1">
          <div className="pic rope-pic">
            <Avatar id={31} />
            <svg viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden>
              <path d="M0 18 Q100 62 200 18" className="tw" />
              <path d="M0 18 Q100 62 200 18" className="tw2" />
            </svg>
            <Film id={568} className="hang" />
            <Avatar id={4724} />
          </div>
          <div className="cap2"><b>Rope</b><span>{t.introRope}</span></div>
        </div>
        <div className="tea t2">
          <div className="pic dir-pic">
            <Film id={77} className="f1" />
            <Film id={1124} className="f2" />
            <Film id={27205} className="f3" />
            <span className="q">?</span>
          </div>
          <div className="cap2"><b>Director</b><span>{t.introDirector}</span></div>
        </div>
      </div>
      <div className="in-cta">
        <button className="go" onClick={onStart}>{t.playChallenges}</button>
        <button className="rules" onClick={onRules}>{t.howScoring}</button>
      </div>
    </div>
  );
}
