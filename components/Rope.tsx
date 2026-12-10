"use client";
import { Fragment, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { movieById, moviesByActor, norm, personName, posterUrl, rankMovies, registerFilm, searchMovies, type LiveFilm, type Movie } from "@/lib/catalog";
import { MAX_HINTS, clock, fits, rankedFilms, ropeGiveUp, ropeHint, ropePickActor, ropePickMovie, ropeUndo, type RopeGame } from "@/lib/game";
import { PENALTY, ropeScore } from "@/lib/match";
import { Face, know, useActorSearch, type Found } from "./ActorSearch";
import { RopeSim } from "@/lib/rope-sim";
import { useT } from "@/lib/i18n";
import { packPath } from "@/lib/rank";
import Board from "./Board";
import Result, { type Other } from "./Result";
import { Avatar, Lives, Poster, Stars, Steps } from "./ui";

/** onNext: a rope of a match, finished, moves on to the next rope (or the match's result). */
type Props = { g: RopeGame; onChange: (g: RopeGame) => void; note: string; onShare: () => void; onAgain: () => void; onNext?: () => void; onOther?: Other };
type Peek = { movie: number; x: number; y: number; pinned: boolean };

const idx = (i: number) => ({ "--i": i }) as CSSProperties;
// Until a player first taps a rope, its knot pulses a few times to show there is something to see.
const PEEKED = "dissolve:peeked";
const hasPeeked = () => {
  try {
    return localStorage.getItem(PEEKED) === "1";
  } catch {
    return true;
  }
};
const CAST_PREVIEW = 16; // actors listed before "Show full cast"

/* Geometry in SVG units (1 unit = 1px). Each rope's SVG reaches 12px past its box on the
   tied side(s), so the rope touches the edge of the avatar photo. */
const AY = 22; // height where ropes are tied: the avatars' vertical centre
const SPAN = 156; // rope between two avatar centres: both ends are tied behind the photos

/** The SVG layers every rope is drawn with: shadow, motion trail, base fibre, twist. */
function Twine({ svgRef, width, init }: { svgRef: RefObject<SVGSVGElement | null>; width: number; init: string }) {
  return (
    <svg ref={svgRef} className="twine" viewBox={`0 0 ${width} 64`} width={width} height={64} aria-hidden="true">
      <path className="t-shadow" d={init} transform="translate(0 2.2)" />
      <path className="t-trail" d={init} opacity={0} />
      <path className="t-base" d={init} />
      <path className="t-twist" d={init} transform="translate(0 -0.55)" />
      {/* a knot in the middle hints that a film hangs there: tap the rope to see it */}
      <g className="t-knot" transform={`translate(${width / 2} ${AY})`}><circle r={2.6} /></g>
    </svg>
  );
}

type ThreadProps = {
  i: number;
  ghost?: boolean;
  label: string;
  active: boolean;
  won: boolean;
  peekRef: RefObject<HTMLDivElement | null>;
  onEnter: (el: HTMLElement) => void;
  onLeave: () => void;
  onTap: (el: HTMLElement) => void;
};

/** A rope tied between two actors. The linking film hangs from it on hover or tap. */
function Thread({ i, ghost, label, active, won, peekRef, onEnter, onLeave, onTap }: ThreadProps) {
  const svg = useRef<SVGSVGElement>(null);
  const sim = useRef<RopeSim | null>(null);
  const lastPointer = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!svg.current) return;
    const s = new RopeSim({
      svg: svg.current,
      points: 14,
      from: { x: 0, y: AY },
      to: { x: SPAN, y: AY },
      slack: ghost ? 1.03 : 1.01,
      loadedSlack: 1.07,
      wind: 14,
      onHang: (mid, angle) => {
        const el = peekRef.current;
        if (!el) return;
        el.style.setProperty("--mx", `${(mid.x - SPAN / 2).toFixed(2)}px`);
        el.style.setProperty("--my", `${(mid.y - AY).toFixed(2)}px`);
        el.style.setProperty("--rot", `${angle.toFixed(4)}rad`);
      },
    });
    sim.current = s;
    s.start();
    return () => s.stop();
  }, [peekRef, ghost]);

  useEffect(() => sim.current?.setLoad(active), [active]);

  useEffect(() => {
    if (!won) return;
    const t = setTimeout(() => sim.current?.kick(3), 300 + i * 90);
    return () => clearTimeout(t);
  }, [won, i]);

  const brush = (e: React.MouseEvent) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r) return;
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const prev = lastPointer.current;
    lastPointer.current = { x, y };
    if (prev) sim.current?.brush(x, y, x - prev.x, y - prev.y);
  };

  return (
    <button
      type="button"
      className={`lk${active ? " on" : ""}${ghost ? " ghost" : ""}`}
      style={idx(i)}
      aria-label={label}
      onMouseEnter={(e) => onEnter(e.currentTarget)}
      onMouseMove={brush}
      onMouseLeave={() => {
        lastPointer.current = null;
        sim.current?.release();
        onLeave();
      }}
      onFocus={(e) => onEnter(e.currentTarget)}
      onBlur={onLeave}
      onClick={(e) => onTap(e.currentTarget)}
    >
      <Twine svgRef={svg} width={SPAN} init={`M0 ${AY} L${SPAN} ${AY}`} />
    </button>
  );
}

/** The running time of a custom rope (ties on films and weirdness are broken by it). */
function Clock({ from }: { from: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="clock" aria-hidden>{clock(now - from)}</span>;
}

function Actor({ id, cls, i, tag }: { id: number; cls: string; i: number; tag?: string }) {
  return (
    <div className={`actor ${cls}`} style={idx(i)}>
      <Avatar id={id} />
      <span>{personName(id)}</span>
      {tag && <small>{tag}</small>}
    </div>
  );
}

export default function Rope({ g, onChange, note, onShare, onAgain, onNext, onOther }: Props) {
  const { t } = useT();
  const [query, setQuery] = useState("");
  const [peek, setPeek] = useState<Peek | null>(null);
  const [castQuery, setCastQuery] = useState("");
  const [actorQuery, setActorQuery] = useState("");
  const [fullCast, setFullCast] = useState(false);
  const [quitting, setQuitting] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const chain = useRef<HTMLDivElement>(null);
  const peekRef = useRef<HTMLDivElement>(null);
  const [peeked, setPeeked] = useState(true); // read after mount: storage isn't there on the server
  useEffect(() => setPeeked(hasPeeked()), []);
  const play = g.state === "play";
  const won = g.state === "win";
  const n = g.chain.length;

  // Follow the newest link and take down any hanging poster when the path changes.
  useEffect(() => {
    setPeek(null);
    setCastQuery("");
    setActorQuery("");
    setFullCast(false);
    setQuitting(false);
    const el = chain.current;
    if (el) el.scrollTo({ left: el.scrollWidth, behavior: "smooth" });
  }, [n, g.movie]);

  // A tapped (pinned) poster comes down when tapping anywhere else.
  useEffect(() => {
    if (!peek?.pinned) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as Element).closest(".lk")) setPeek(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [peek?.pinned]);

  // The link a poster hangs from, so a tapped poster follows it when the strip scrolls.
  const anchor = useRef<HTMLElement | null>(null);
  /** Where a poster hangs from this link, in the stage; null once the link is scrolled out of view. */
  const spot = (el: HTMLElement) => {
    const s = stage.current?.getBoundingClientRect();
    const c = chain.current?.getBoundingClientRect();
    if (!s || !c) return null;
    const r = el.getBoundingClientRect();
    const mid = r.left + r.width / 2;
    if (mid < c.left || mid > c.right) return null;
    return { x: Math.min(Math.max(mid - s.left, 48), s.width - 48), y: r.top - s.top + AY };
  };
  const show = (el: HTMLElement, movie: number, pinned: boolean) => {
    const at = spot(el);
    if (!at) return;
    anchor.current = el;
    if (pinned && !peeked) {
      setPeeked(true);
      try {
        localStorage.setItem(PEEKED, "1");
      } catch {
        /* pulses again next time */
      }
    }
    setPeek((p) => (pinned && p?.pinned && p.movie === movie ? null : { movie, ...at, pinned }));
  };
  const hide = () => setPeek((p) => (p?.pinned ? p : null));
  // Scrolling the strip: a hovered poster goes, a tapped one moves with its link until the link leaves the view.
  const follow = () => {
    if (!peek) return;
    const at = peek.pinned && anchor.current ? spot(anchor.current) : null;
    setPeek(at ? { ...peek, ...at } : null);
  };

  // Local matches show instantly; TMDB's answer is merged in when it arrives (~200ms).
  const [live, setLive] = useState<{ q: string; results: Movie[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    const q = query.trim();
    setErr("");
    if (q.length < 2) return setLive(null);
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctl.signal });
        if (!r.ok) throw new Error(String(r.status));
        const j = (await r.json()) as { results: Omit<Movie, "cast" | "directors">[] };
        setLive({ q, results: j.results.map((m) => ({ ...m, cast: [], directors: [] })) });
      } catch {
        if (!ctl.signal.aborted) setLive(null); // TMDB unreachable: keep the local matches
      }
    }, 220);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [query]);
  // TMDB's matches are added to the local ones, not swapped in, so the list doesn't jump around.
  const results = live && live.q === query.trim() ? rankMovies([...searchMovies(query, 20), ...live.results], query) : searchMovies(query);

  // Fetch the film's full cast before checking it, so any film works and supporting roles count.
  const pick = async (m: Movie) => {
    if (busy) return;
    setBusy(true);
    setQuery("");
    try {
      const r = await fetch(`/api/movie/${m.id}?v=2`);
      if (!r.ok) throw new Error(String(r.status));
      registerFilm((await r.json()) as LiveFilm);
    } catch {
      if (!movieById.has(m.id)) {
        setBusy(false);
        setErr(t.castError);
        return;
      }
    }
    setBusy(false);
    onChange(ropePickMovie(g, m.id));
  };

  // Suggestions come from every actor we know, not from this film's cast: naming who was in it is the game.
  const seen = new Set([g.start, ...g.chain.map((s) => s.to)]);
  const actorResults = useActorSearch(g.movie !== null ? actorQuery : "", seen, 6);
  const jump = (p: Found) => {
    know(p);
    setActorQuery("");
    // search can offer a namesake (two "Nick Nolte"s): naming the right person counts, whichever one was tapped
    const namesake = cast.includes(p.id) ? undefined : cast.find((a) => norm(personName(a)) === norm(p.name));
    onChange(ropePickActor(g, namesake ?? p.id));
  };
  // in a one-gender rope the cast list only offers who can be a link
  const cast = g.movie !== null ? movieById.get(g.movie)!.cast.filter((a) => !seen.has(a) && moviesByActor.has(a) && fits(g, a)) : [];
  const cq = norm(castQuery);
  const hintHere = g.hint && g.hint.at === g.cur && g.movie === null ? g.hint : null;
  const hintActor = g.hint && g.hint.at === g.cur && g.hint.movie === g.movie ? g.hint.actor : undefined;
  const castOpen = !!(g.hint && g.hint.at === g.cur && g.hint.movie === g.movie && g.hint.cast);
  const listed = cq ? cast.filter((a) => norm(personName(a)).includes(cq)) : fullCast ? cast : cast.slice(0, CAST_PREVIEW);
  // the hinted actor is always listed, first, even if billed far down
  const shownCast = hintActor !== undefined && !cq ? [hintActor, ...listed.filter((a) => a !== hintActor)] : listed;
  const hintSpent = g.movie === null ? hintHere?.actor !== undefined : hintActor !== undefined;
  const hintButton = g.noHints ? null : (
    <button className="btn g sm" disabled={g.hints >= MAX_HINTS || hintSpent} onClick={() => onChange(ropeHint(g))}>
      {g.movie !== null && !castOpen && hintActor === undefined ? t.showCast : t.hint}
      {/* where a ranking counts films, say what a hint costs there */}
      {g.custom || g.match ? ` (${t.hintCost})` : ""}{" · "}{MAX_HINTS - g.hints}
    </button>
  );
  const skip = g.daily || g.custom || g.match ? (
    <button className={`btn g sm push${quitting ? " warn" : ""}`} onClick={() => (quitting ? onChange(ropeGiveUp(g)) : setQuitting(true))}>
      {quitting ? t.tapGiveUp : t.giveUp}
    </button>
  ) : (
    <button className="btn g sm push" onClick={onAgain}>{t.shuffle}</button>
  );
  const peekMovie = peek ? movieById.get(peek.movie) : undefined;
  const peekSrc = peekMovie ? posterUrl(peekMovie.poster, "w185") : null;
  const last = n * 2;

  return (
    <>
      <div className="sec stage" ref={stage}>
        <div className="h">
          {g.daily ? t.dailyNo(g.num)
            : g.match ? [g.name || t.matchTitle, t.ropeOf(g.match[0] + 1, g.match[1]), g.noHints ? t.noHints : ""].filter(Boolean).join(" · ")
            : g.custom ? [g.name || t.customRope, g.noHints ? t.noHints : ""].filter(Boolean).join(" · ")
            : t.freePlay}
          {(g.custom || g.match) && play && g.startedAt ? <Clock from={g.startedAt} /> : null}
          <Lives n={g.lives} />
        </div>

        <div className={`chain${won ? " won" : ""}${peeked ? "" : " hint"}`} ref={chain} onScroll={follow}>
          <Actor id={g.start} i={0} cls={`start${!n && g.movie === null && play ? " cur" : ""}`} />
          {g.chain.map((s, k) => {
            const m = movieById.get(s.movie)!;
            return (
              <Fragment key={k}>
                <Thread
                  i={k * 2 + 1}
                  won={won}
                  active={peek?.movie === s.movie}
                  label={t.linkedBy(m.title, m.year)}
                  peekRef={peekRef}
                  onEnter={(el) => show(el, s.movie, false)}
                  onLeave={hide}
                  onTap={(el) => show(el, s.movie, true)}
                />
                <Actor
                  id={s.to}
                  i={k * 2 + 2}
                  cls={s.to === g.target ? "hit" : k === n - 1 && g.movie === null && play ? "cur" : ""}
                />
              </Fragment>
            );
          })}
          {play && g.movie !== null && (
            <>
              <Thread
                key={`ghost-${g.movie}`}
                ghost
                i={last + 1}
                won={false}
                active={peek?.movie === g.movie}
                label={t.pickNext(movieById.get(g.movie)!.title)}
                peekRef={peekRef}
                onEnter={(el) => show(el, g.movie!, false)}
                onLeave={hide}
                onTap={(el) => show(el, g.movie!, true)}
              />
              <div className="actor ghost" style={idx(last + 2)}><span className="av">?</span><span>{t.whoNext}</span></div>
            </>
          )}
          {!won && (
            <>
              <Actor id={g.target} i={99} cls="target" tag={t.target} />
            </>
          )}
        </div>

        {peek && peekMovie && (
          <div className="peek" ref={peekRef} key={peek.movie} style={{ left: peek.x, top: peek.y }} role="tooltip">
            <div className="hang">
              <i className="clip" />
              <div className="pp">
                <b>{peekMovie.title}</b>
                {peekSrc && <img src={peekSrc} alt="" onError={(e) => e.currentTarget.remove()} />}
              </div>
            </div>
          </div>
        )}

        <div className="cap">
          <span>{t.films(n)}{n > 0 && play && !peeked && t.touchRope}</span>
          <span>{g.best ? t.bestPossible(g.best) : t.bestUnknown}</span>
        </div>
      </div>

      {play && g.movie === null && (
        <div className="sec pt4">
          <div className="who">
            <Avatar id={g.cur} small />
            <div><small>{t.youreOn}</small><b>{personName(g.cur)}</b></div>
          </div>
          <input
            id="rope-q"
            autoFocus={n > 0}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && results[0] && pick(results[0])}
            placeholder={t.nameFilm}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            aria-label={t.filmTitle}
          />
          <div className="opts">
            {busy && <p className="empty-msg">{t.loadingCast}</p>}
            {!busy && query.trim().length >= 2 && !results.length && <p className="empty-msg">{t.noFilms}</p>}
            {results.map((m) => (
              <button key={m.id} className="opt" disabled={busy} onClick={() => pick(m)}>
                <span className="l"><Poster movie={m} className="thumb" />{m.title}</span>
                <em>{m.year}</em>
              </button>
            ))}
          </div>
          <p className={`msg${g.wrong ? " shake" : ""}`} key={`${g.wrong}-${JSON.stringify(g.msg)}`}>{err || t.msg(g.msg)}</p>
          {hintHere && (
            <p className="hint">
              {t.hintTry(movieById.get(hintHere.movie)!.title, movieById.get(hintHere.movie)!.year)}
              {hintHere.actor !== undefined && t.thenJump(personName(hintHere.actor))}
            </p>
          )}
          <div className="tools">
            {hintButton}
            <button className="btn g sm" disabled={!n} onClick={() => onChange(ropeUndo(g))}>{t.undo}</button>
            {skip}
          </div>
        </div>
      )}

      {play && g.movie !== null && (
        <div className="sec pt4">
          <div className="who">
            <Poster movie={movieById.get(g.movie)!} className="thumb" />
            <div><small>{t.inFilm}</small><b>{movieById.get(g.movie)!.title}</b></div>
          </div>
          <input
            id="actor-q"
            autoFocus
            value={actorQuery}
            onChange={(e) => setActorQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && actorResults[0] && jump(actorResults[0])}
            placeholder={t.nameActor}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            aria-label={t.nameActor}
          />
          <div className="opts">
            {actorQuery.trim().length >= 2 && !actorResults.length && <p className="empty-msg">{t.noActors}</p>}
            {actorResults.map((p) => (
              <button key={p.id} className="opt" onClick={() => jump(p)}>
                <span className="l"><Face p={p} />{p.name}</span>
              </button>
            ))}
          </div>
          <p className={`msg${g.wrong ? " shake" : ""}`} key={`a-${g.wrong}-${JSON.stringify(g.msg)}`}>{t.msg(g.msg)}</p>
          {hintActor !== undefined && <p className="hint">{t.hintJump(personName(hintActor))}</p>}
          <div className="tools">
            {hintButton}
            <button className="btn g sm" onClick={() => onChange(ropeUndo(g))}>{t.changeFilm}</button>
            {skip}
          </div>
        </div>
      )}

      {play && g.movie !== null && castOpen && (
        <div className="sec pt4">
          <div className="h">{t.cast} <b>{movieById.get(g.movie)!.title}</b></div>
          {cast.length > CAST_PREVIEW && (
            <input
              id="cast-q"
              className="cast-filter"
              value={castQuery}
              onChange={(e) => setCastQuery(e.target.value)}
              placeholder={t.filterCast(cast.length)}
              autoComplete="off"
              spellCheck={false}
              aria-label={t.filterCastLabel}
            />
          )}
          <div className="cast">
            {shownCast.map((a) => (
              <button key={a} className={`opt${hintActor === a ? " hinted" : ""}`} onClick={() => onChange(ropePickActor(g, a))}>
                <span className="l"><Avatar id={a} small />{personName(a)}</span>
                {hintActor === a && <em>{t.hintTag}</em>}
              </button>
            ))}
            {!cast.length && <p className="empty-msg">{t.noNewActors}</p>}
            {cast.length > 0 && !shownCast.length && <p className="empty-msg">{t.nobodyByName}</p>}
          </div>
          {!castQuery && !fullCast && cast.length > CAST_PREVIEW && (
            <button className="more" onClick={() => setFullCast(true)}>{t.fullCast(cast.length)}</button>
          )}
        </div>
      )}

      {!play && (
        <>
          {g.match ? (
            // a rope of a match: how it went, what it adds to the total, then on to the next one
            <div className="res mstep">
              <small>{t.ropeOf(g.match[0] + 1, g.match[1])}</small>
              <h2>{won ? t.films(n) : g.lives > 0 ? t.gaveUp : t.outOfLives}</h2>
              <p className="line">
                {won ? (
                  <>
                    <Stars n={g.result!.stars} className="st" />
                    {g.result?.ms !== undefined && <span className="time">{clock(g.result.ms)}</span>}
                  </>
                ) : (
                  <span className="pen">{t.penalty(g.best || PENALTY, ropeScore(g), g.hints)}</span>
                )}
              </p>
              {won && g.hints > 0 && <p className="line"><span className="pen">{t.hintsTotal(g.hints, ropeScore(g))}</span></p>}
              <div className="tools">
                <button className="btn" onClick={onNext}>{g.match[0] + 1 < g.match[1] ? t.nextRope : t.seeResult}</button>
              </div>
            </div>
          ) : (
            <Result
              game={g}
              eyebrow={t.aToB(personName(g.start), personName(g.target))}
              title={won ? t.madeIt : g.lives > 0 ? t.gaveUp : t.outOfLives}
              lostLine={t.wayThrough}
              note={note}
              onShare={onShare}
              onAgain={onAgain}
              againLabel={g.custom ? t.rematch : undefined}
              onOther={onOther}
            />
          )}
          {g.custom && (
            <Board
              rk={g.custom}
              // games finished before rankings existed have no time, so they can't be ranked fairly
              score={won && g.result?.ms !== undefined ? { films: rankedFilms(g), weird: g.result.weird ?? 0, ms: g.result.ms, hints: g.hints, path: packPath([g.chain]) } : null}
              ranked={!!g.ranked}
              lost={!won}
              tiebreak={g.noHints ? t.tiebreakShort : `${t.tiebreakShort} ${t.hintRule}`}
              place={g.place}
              onPlace={(r, total) => onChange({ ...g, ranked: true, place: [r, total] })}
            />
          )}
          {g.path.length > 0 && (g.state === "lose" || n > g.best) && (
            <div className="sec pt0">
              <div className="h">{t.shortestPath}</div>
              <Steps list={g.path} />
            </div>
          )}
        </>
      )}
    </>
  );
}
