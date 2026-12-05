"use client";
import { SOURCE, movieById } from "@/lib/catalog";
import { dayNumber, plural, type GameId } from "@/lib/game";
import { currentStreak, getStats, todaysResult } from "@/lib/storage";
import { Avatar, Countdown, Poster, Seg, Stars } from "./ui";

export const GAMES: Record<GameId, { name: string; tagline: string; cover: string; dist: string[] }> = {
  rope: { name: "Rope", tagline: "actor to actor", cover: "/covers/rope.jpg", dist: ["Optimal", "+1", "+2", "+3", "✕"] },
  director: { name: "Director", tagline: "behind the camera", cover: "/covers/director.jpg", dist: ["No clues", "1", "2", "3+", "✕"] },
};
const IDS: GameId[] = ["rope", "director"];

function Status({ id }: { id: GameId }) {
  const g = todaysResult(id);
  if (!g) return <span className="st no">Not played</span>;
  return g.state === "win" ? <Stars n={g.result!.stars} className="st" /> : <span className="st lost">Missed</span>;
}

export function Home({ open, stats }: { open: (id: GameId, mode: "d" | "n") => void; stats: (id: GameId) => void }) {
  const date = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const streak = Math.max(...IDS.map((id) => currentStreak(getStats(id))));
  return (
    <>
      <div className="mast">
        <h2 className="lock"><span className="mark" aria-hidden><i /><i /><i /></span>Raccord</h2>
        <div className="slate"><b>No. {dayNumber()}</b><span>{date}</span></div>
      </div>
      <div className="decks">
        {IDS.map((id) => (
          <div key={id} className={`deck${id === "rope" ? " kb" : ""}`}>
            <button className="play" onClick={() => open(id, "d")} aria-label={`Play today’s ${GAMES[id].name}`}>
              <img src={GAMES[id].cover} alt="" />
              <span className="chip"><Status id={id} /></span>
              <span className="ct"><b>{GAMES[id].name}</b><i>{GAMES[id].tagline}</i></span>
            </button>
            <button className="free" onClick={() => open(id, "n")}>Free play</button>
          </div>
        ))}
      </div>
      <div className="foot">
        <button onClick={() => stats("rope")}><b>{streak}</b> day streak</button>
        <span>Next in <Countdown /></span>
      </div>
      {SOURCE === "sample" && (
        <p className="note">Running on the sample catalog. Add a TMDB key and run <code>npm run data</code> to load real films, faces and posters.</p>
      )}
    </>
  );
}

export function Stats({ id, onPick, onOpen }: { id: GameId; onPick: (id: GameId) => void; onOpen: (id: GameId) => void }) {
  const s = getStats(id);
  const max = Math.max(1, ...s.dist);
  const g = todaysResult(id);
  const hi = g ? (g.state === "win" ? g.result!.bucket : 4) : -1;
  return (
    <>
      <Seg items={IDS.map((k) => [k, GAMES[k].name] as [GameId, string])} on={id} onPick={onPick} />
      <div className="sec">
        <div className="nums">
          <div><b>{s.played}</b><span>Played</span></div>
          <div><b>{s.played ? Math.round((100 * s.won) / s.played) : 0}%</b><span>Won</span></div>
          <div><b>{currentStreak(s)}</b><span>Streak</span></div>
          <div><b>{s.best}</b><span>Best</span></div>
        </div>
      </div>
      <div className="sec pt4">
        <div className="h">Distribution <b>{plural(s.played, "daily", "dailies")}</b></div>
        <div className="hist">
          {s.dist.map((v, i) => (
            <div key={i} className={i === hi ? "hi" : ""}>
              {v || ""}
              <em style={{ height: `${v ? Math.max(4, (90 * v) / max) : 3}%` }} />
            </div>
          ))}
        </div>
        <div className="hl">{GAMES[id].dist.map((l) => <span key={l}>{l}</span>)}</div>
      </div>
      <div className="sec pt4">
        <div className="h">Today</div>
        <div className="today">
          {g ? (
            <span>
              {g.state === "win" ? <><Stars n={g.result!.stars} className="st" /> <span className="mu">&nbsp;{g.result!.points} pts</span></> : <span className="st lost">Missed</span>}
            </span>
          ) : (
            <span className="st no">Not played yet</span>
          )}
          <button className={`btn sm${g ? " g" : ""}`} onClick={() => onOpen(id)}>{g ? "View" : "Play"}</button>
        </div>
      </div>
    </>
  );
}

export function Help({ onStart }: { onStart: () => void }) {
  return (
    <div className="help">
      <div className="hero"><p>Two games. One new challenge each day.</p></div>
      <div className="sec">
        <div className="h">Rope</div>
        <p>You get two actors. Name a film the current actor was in, then pick who from its cast you jump to next, until you reach the target. Every wrong film costs a life. Using more films than the minimum, or asking for hints, costs stars.</p>
      </div>
      <div className="sec">
        <div className="h">Director</div>
        <p>You see three films by the same director. Every wrong guess or clue reveals another film, up to five, and then the director’s initials. Three misses and you’re out.</p>
      </div>
      <div className="sec">
        <div className="h">Daily &amp; streaks</div>
        <p>Each game has one daily challenge, the same for everyone. Win on consecutive days to build a streak. Free play doesn’t count toward your stats.</p>
      </div>
      <div className="sec"><button className="btn wide" onClick={onStart}>Start playing</button></div>
      <div className="sec pt0">
        <div className="h">Credits</div>
        <p className="credit">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </div>
    </div>
  );
}

function Film({ id, className = "" }: { id: number; className?: string }) {
  const m = movieById.get(id);
  return m ? <Poster movie={m} className={className} /> : <div className={`pst ${className}`} />;
}

export function Intro({ onStart, onRules }: { onStart: () => void; onRules: () => void }) {
  return (
    <div className="intro">
      <div className="in-top">
        <h1 className="lock big"><span className="mark" aria-hidden><i /><i /><i /></span>Raccord</h1>
        <p>Daily games for film people.</p>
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
          <div className="cap2"><b>Rope</b><span>Link two actors through the films they share.</span></div>
        </div>
        <div className="tea t2">
          <div className="pic dir-pic">
            <Film id={77} className="f1" />
            <Film id={1124} className="f2" />
            <Film id={27205} className="f3" />
            <span className="q">?</span>
          </div>
          <div className="cap2"><b>Director</b><span>Name who made them. Fewer clues, more stars.</span></div>
        </div>
      </div>
      <div className="in-cta">
        <button className="go" onClick={onStart}>Play today’s challenges</button>
        <button className="rules" onClick={onRules}>How scoring works</button>
      </div>
    </div>
  );
}
