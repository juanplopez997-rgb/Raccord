"use client";
import { useEffect, useRef, useState } from "react";
import { dayNumber, newCustomRope, newDirector, newRope, shareText, type DirectorGame, type Game, type GameId, type Only, type RopeGame } from "@/lib/game";
import { LangProvider, LangToggle, useT } from "@/lib/i18n";
import { SITE_URL } from "@/lib/site";
import { argentinePool, loadExtra } from "@/lib/catalog";
import { cleanName, ensurePerson, parseRopeKey, ropeKey, ropeLink } from "@/lib/custom";
import { matchLink, matchOver, matchRope, matchShareText, newMatch, type Match } from "@/lib/match";
import { further } from "@/lib/sync-merge";
import { loadCustom, loadDaily, loadMatch, markHelpSeen, recordDaily, saveCustom, saveMatch, saveProgress, seenHelp, todaysResult } from "@/lib/storage";
import Create from "./Create";
import Director from "./Director";
import { MatchResult, Progress } from "./Match";
import ModePicker from "./ModePicker";
import { GAMES, Help, Home, Intro, Stats } from "./Pages";
import Ready from "./Ready";
import type { Other } from "./Result";
import Rope from "./Rope";
import { AccountProvider, takeSigninBack, useAccount } from "./Account";
import { Icon, Seg } from "./ui";

type View = "home" | GameId | "stats" | "help" | "intro";
type Mode = "d" | "f" | "c";
type Slots = { rope: { d?: RopeGame; f?: RopeGame; c?: RopeGame }; director: { d?: DirectorGame; f?: DirectorGame } };

/** A rope nobody has made a move in yet. */
const untouched = (g: RopeGame) => g.state === "play" && !g.chain.length && !g.wrong && !g.hints && g.movie === null;

const make = (id: GameId, daily: boolean, avoid?: Game): Game =>
  id === "rope" ? newRope(daily) : newDirector(daily, avoid?.kind === "director" ? avoid.index : undefined);

/** Marker for the "bad rope link" note, worded at render time (the language may load after the link is read). */
const BAD_ROPE = "bad-rope";
const BAD_MATCH = "bad-match";
const SCOPE_KEY = "dissolve:ropeScope";
const ONLY_KEY = "dissolve:ropeOnly";
/** Where a free rope is set aside while you play another mode: film scope plus who can link. */
const modeKey = (ar: boolean | undefined, only: Only | 0 | undefined) => `${ar ? "ar" : "all"}${only || ""}`;

export default function Root({ accounts = false }: { accounts?: boolean }) {
  return (
    <LangProvider>
      <AccountProvider on={accounts}>
        <App />
      </AccountProvider>
    </LangProvider>
  );
}

function App() {
  const { lang, t } = useT();
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("home");
  const [mode, setMode] = useState<Record<GameId, Mode>>({ rope: "d", director: "d" });
  const [slots, setSlots] = useState<Slots>({ rope: {}, director: {} });
  const [statsFor, setStatsFor] = useState<GameId>("rope");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [loadingRope, setLoadingRope] = useState(false);
  // Free play of Rope from all films, or only from Argentine cinema (remembered on this device)
  const [arScope, setArScope] = useState(false);
  const [prefill, setPrefill] = useState(""); // the rope name the creator starts with (a rematch)
  // Free play through everyone, actresses only (1) or actors only (2) (remembered on this device)
  const [only, setOnly] = useState<Only | 0>(0);
  // The free rope of each mode you switched away from: switching back resumes it if it isn't finished.
  const parked = useRef<Record<string, RopeGame>>({});
  // A match being played (several custom ropes in one link), shown in place of the creator
  const [match, setMatch] = useState<Match | null>(null);
  const [createKind, setCreateKind] = useState<"one" | "match">("one"); // the creator's tab after a match
  // Opened from someone's link and not started yet: its card first (what it is, how it's won), and the
  // clock starts with "Start". `people` re-renders the card once a match's actors have loaded.
  const [arrival, setArrival] = useState(false);
  const [, setPeople] = useState(0);

  const keepMatch = (m: Match) => {
    saveMatch(m);
    setMatch(m);
  };

  /** Loads rope i's actors and deals it; the next rope's actors start loading in the background. */
  const startRope = async (m: Match, i: number) => {
    setLoadingRope(true);
    setError("");
    const [a, b] = m.pairs[i];
    const [pa, pb] = await Promise.all([ensurePerson(a), ensurePerson(b)]);
    setLoadingRope(false);
    if (!pa || !pb) {
      // Unknown actor id in the link, or TMDB unreachable
      if (!m.ropes.length) {
        setMatch(null);
        setError(BAD_MATCH);
        history.replaceState(null, "", location.pathname);
      } else setError(t.loadError);
      return;
    }
    keepMatch({ ...m, ropes: [...m.ropes, matchRope(m, i)] });
    window.scrollTo(0, 0);
    if (i + 1 < m.pairs.length) m.pairs[i + 1].forEach((id) => ensurePerson(id));
  };

  /** Opens a match: from a link it resumes this browser's earlier game (each link is played once);
      from the creator (`fresh`) it always starts over. */
  const playMatch = async (key: string, rawName = "", fresh = false) => {
    const name = cleanName(rawName);
    setPrefill("");
    setNote("");
    setError("");
    setView("rope");
    setMode((prev) => ({ ...prev, rope: "c" }));
    setSlots((prev) => ({ ...prev, rope: { ...prev.rope, c: undefined } }));
    const saved = fresh ? null : loadMatch(key);
    const m = saved ? (name && !saved.name ? { ...saved, name } : saved) : newMatch(key, name);
    if (!m) {
      setMatch(null);
      setError(BAD_MATCH);
      history.replaceState(null, "", location.pathname);
      return;
    }
    history.replaceState(null, "", matchLink("", key, m.name));
    window.scrollTo(0, 0);
    const unplayed = !m.ropes.length || (m.ropes.length === 1 && untouched(m.ropes[0]));
    setArrival(!fresh && unplayed);
    if (!fresh && unplayed) Promise.all(m.pairs.slice(0, 4).flat().map((id) => ensurePerson(id))).then(() => setPeople((n) => n + 1));
    if (!m.ropes.length) {
      setMatch(m);
      return startRope(m, 0);
    }
    keepMatch(m);
    // the rope in play (or the next one) needs its actors' films for searching and checking
    const cur = m.ropes[m.ropes.length - 1];
    if (cur.state === "play") {
      setLoadingRope(true);
      await Promise.all([ensurePerson(cur.start), ensurePerson(cur.target)]);
      setLoadingRope(false);
    } else if (m.ropes.length < m.pairs.length) m.pairs[m.ropes.length].forEach((id) => ensurePerson(id));
  };

  /** After a rope of the match: deal the next one, or show the match's result after the last. */
  const nextRope = () => {
    if (!match) return;
    setNote("");
    if (match.ropes.length < match.pairs.length) startRope(match, match.ropes.length);
    else {
      keepMatch({ ...match, done: true });
      window.scrollTo(0, 0);
    }
  };

  const updateMatchRope = (g: Game) => {
    if (!match || g.kind !== "rope") return;
    keepMatch({ ...match, ropes: [...match.ropes.slice(0, -1), g] });
  };

  /** Opens a custom rope. From a link it resumes (or shows the result of) this browser's earlier game,
      so each link is played once; from the creator (`fresh`) it always starts over. */
  const playCustom = async (a: number, b: number, noHints = false, rawName = "", fresh = false) => {
    const name = cleanName(rawName);
    setPrefill("");
    setMatch(null);
    setView("rope");
    setMode((prev) => ({ ...prev, rope: "c" }));
    setLoadingRope(true);
    setError("");
    const [pa, pb] = await Promise.all([ensurePerson(a), ensurePerson(b)]);
    if (!pa || !pb) {
      // Unknown actor id, or TMDB unreachable: back to the creator with a note.
      setLoadingRope(false);
      setError(BAD_ROPE);
      history.replaceState(null, "", location.pathname);
      return;
    }
    const key = ropeKey(a, b, noHints);
    const saved = fresh ? null : loadCustom(key);
    const g = saved?.kind === "rope" ? (name && !saved.name ? { ...saved, name } : saved) : newCustomRope(a, b, noHints, name);
    if (fresh) saveCustom(g); // replaces this browser's earlier game of the same rope
    setArrival(!fresh && g.kind === "rope" && untouched(g));
    setSlots((prev) => ({ ...prev, rope: { ...prev.rope, c: g } }));
    setLoadingRope(false);
    history.replaceState(null, "", ropeLink("", key, g.name));
    window.scrollTo(0, 0);
  };

  /** Opens one of your ropes or matches from a list (its key, as in the link). */
  const openKey = (key: string, name: string) => {
    if (key.includes(".")) return playMatch(key, name);
    const k = parseRopeKey(key);
    if (k) playCustom(...k, name);
  };

  useEffect(() => {
    const back = takeSigninBack(); // back from Google: reopen the screen the player signed in from
    const params = new URLSearchParams(location.search);
    if (params.has("p")) {
      playMatch(params.get("p") ?? "", params.get("n") ?? "");
      setReady(true);
      return;
    }
    if (params.has("r")) {
      const key = parseRopeKey(params.get("r"));
      if (key) playCustom(...key, params.get("n") ?? "");
      else {
        setView("rope");
        setMode((prev) => ({ ...prev, rope: "c" }));
        setError(BAD_ROPE);
        history.replaceState(null, "", location.pathname);
      }
      setReady(true);
      return;
    }
    try {
      if (localStorage.getItem(SCOPE_KEY) === "ar") setArScope(true);
      const o = Number(localStorage.getItem(ONLY_KEY));
      if (o === 1 || o === 2) setOnly(o);
    } catch {
      /* storage blocked */
    }
    if (back === "stats" || back === "create") {
      markHelpSeen();
      if (back === "stats") setView("stats");
      else {
        setView("rope");
        setMode((prev) => ({ ...prev, rope: "c" }));
      }
      setReady(true);
      return;
    }
    if (!seenHelp() || location.hash === "#intro") {
      markHelpSeen();
      setView("intro");
      if (location.hash) history.replaceState(null, "", location.pathname);
    }
    setReady(true);
  }, []);

  // A link opened on a device that hadn't played it yet, while the account's data was still on its
  // way: if the account has that rope or match further along (played on another device), show that.
  // Each link is played once per player, not once per device.
  const { version } = useAccount();
  useEffect(() => {
    if (!version || view !== "rope" || mode.rope !== "c" || loadingRope) return;
    const g = slots.rope.c;
    if (match) {
      if (further("match:" + match.key, loadMatch(match.key), match)) openKey(match.key, match.name ?? "");
    } else if (g?.kind === "rope" && g.custom && further("custom:" + g.custom, loadCustom(g.custom), g)) openKey(g.custom, g.name ?? "");
  }, [version]);

  // The phone's back button. Screens aren't pages, so without this, back left Raccord from any screen.
  // Away from home there is one step in the browser's history: back returns home, and back from home
  // leaves as usual. (Arriving by a rope's link adds no step: back from there returns to the chat.)
  const away = useRef(false);
  useEffect(() => {
    const onBack = () => {
      away.current = false;
      setView("home");
      setNote("");
      if (location.search) history.replaceState(null, "", location.pathname);
      window.scrollTo(0, 0);
    };
    addEventListener("popstate", onBack);
    return () => removeEventListener("popstate", onBack);
  }, []);

  const go = (v: View) => {
    if (v !== "home" && v !== "intro" && !away.current) {
      history.pushState(null, "", location.href);
      away.current = true;
    } else if (v === "home" && away.current) {
      away.current = false;
      history.back(); // drop the step, so back from home leaves
    }
    setView(v);
    setNote("");
    window.scrollTo(0, 0);
  };

  const open = (id: GameId, m: Mode | "n", ar = arScope, retried = false, o = only) => {
    if (m === "c") {
      setMode((prev) => ({ ...prev, [id]: "c" }));
      setError("");
      return go(id);
    }
    if (location.search) history.replaceState(null, "", location.pathname);
    const arRope = id === "rope" && m !== "d" && ar;
    if (arRope && !argentinePool().length && !retried) {
      // Argentine cinema is a separate file: load it, then build the puzzle
      setMode((prev) => ({ ...prev, rope: "f" }));
      setLoadingRope(true);
      go(id);
      loadExtra().then(() => {
        setLoadingRope(false);
        open(id, m, ar, true, o);
      });
      return;
    }
    try {
      const slot = { ...slots[id] } as { d?: Game; f?: Game };
      // a daily finished past midnight is yesterday's: opening the daily deals today's
      if (m === "d" && (!slot.d || (slot.d.state !== "play" && slot.d.num !== dayNumber()))) slot.d = loadDaily(id) ?? make(id, true);
      const cur = id === "rope" ? (slot.f as RopeGame | undefined) : undefined;
      const wrongMode = !!cur && modeKey(cur.ar, cur.only) !== modeKey(ar, o);
      if (m === "f" && cur && wrongMode) {
        parked.current[modeKey(cur.ar, cur.only)] = cur;
        const back = parked.current[modeKey(ar, o)];
        slot.f = back?.state === "play" ? back : newRope(false, ar, o || undefined);
      } else if (m === "n" || (m === "f" && !slot.f)) slot.f = id === "rope" ? newRope(false, ar, o || undefined) : make(id, false, slot.f);
      setSlots((prev) => ({ ...prev, [id]: slot }) as Slots);
      setMode((prev) => ({ ...prev, [id]: m === "d" ? "d" : "f" }));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : t.loadError);
    }
    go(id);
  };

  const update = (g: Game) => {
    if (g.kind === "rope" && g.custom) {
      saveCustom(g);
      return setSlots((prev) => ({ ...prev, rope: { ...prev.rope, c: g } }));
    }
    let next = g;
    if (g.daily) {
      if (g.state === "play") saveProgress(g);
      else next = recordDaily(g);
    }
    setSlots((prev) => ({ ...prev, [g.kind]: { ...prev[g.kind], [g.daily ? "d" : "f"]: next } }) as Slots);
  };

  const game: Game | undefined = view === "rope" || view === "director" ? (slots[view] as Record<Mode, Game | undefined>)[mode[view]] : undefined;
  const matchView = view === "rope" && mode.rope === "c" && !!match;
  const matchDone = !!match?.done && matchOver(match);
  const matchCur = match?.ropes[match.ropes.length - 1];

  const pickScope = (ar: boolean) => {
    if (ar === arScope) return;
    setArScope(ar);
    try {
      localStorage.setItem(SCOPE_KEY, ar ? "ar" : "all");
    } catch {
      /* storage blocked: the choice lasts this visit */
    }
    open("rope", "f", ar);
  };

  const pickOnly = (o: Only | 0) => {
    if (o === only) return;
    setOnly(o);
    try {
      localStorage.setItem(ONLY_KEY, String(o));
    } catch {
      /* storage blocked: the choice lasts this visit */
    }
    open("rope", "f", arScope, false, o);
  };

  /** Leaves the current custom rope and goes back to the creator. */
  /** Back to the creator; after a custom rope, with the rematch's name filled in. */
  const newCustom = () => {
    if (matchView && match) {
      setPrefill(t.rematchName(match.name ?? ""));
      setCreateKind("match");
      setMatch(null);
    } else {
      if (game?.kind === "rope" && game.custom) setPrefill(t.rematchName(game.name ?? ""));
      setCreateKind("one");
    }
    setSlots((prev) => ({ ...prev, rope: { ...prev.rope, c: undefined } }));
    setArrival(false);
    history.replaceState(null, "", location.pathname);
    setNote("");
    window.scrollTo(0, 0);
  };

  /** "Start" on a link's card: the clock starts now, not when the link was opened. */
  const begin = () => {
    setArrival(false);
    const now = Date.now();
    if (matchView && match) {
      const last = match.ropes.length - 1;
      keepMatch({ ...match, startedAt: now, ropes: match.ropes.map((g, i) => (i === last ? { ...g, startedAt: now } : g)) });
    } else if (game?.kind === "rope" && game.custom) update({ ...game, startedAt: now });
    window.scrollTo(0, 0);
  };

  const share = async () => {
    if (matchView ? !matchDone : !game?.result) return;
    // the full https:// address: WhatsApp on iOS doesn't turn a bare domain with a path into a link
    const text = matchView && match ? matchShareText(match, lang, SITE_URL) : shareText(game!, lang, SITE_URL);
    try {
      if (navigator.share && matchMedia("(hover: none)").matches) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setNote(t.copied);
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError")) setNote(t.copyText);
    }
  };

  if (!ready) return <main />;
  if (view === "intro") return <Intro onStart={() => open("rope", "d")} onRules={() => go("help")} />;

  // a link's card before its rope or match starts
  const card =
    !arrival || view !== "rope" || mode.rope !== "c" ? null
    : matchView && match ? { rk: match.key, name: match.name, pairs: match.pairs, match: true, noHints: match.noHints }
    : game?.kind === "rope" && game.custom && !loadingRope
      ? { rk: game.custom, name: game.name, pairs: [[game.start, game.target]] as [number, number][], match: false, noHints: !!game.noHints }
      : null;
  // after a daily, today's other game while it's still to play
  const other = (g: Game): Other | undefined => {
    const id: GameId = g.kind === "rope" ? "director" : "rope";
    return g.daily && !todaysResult(id) ? { name: GAMES[id].name, go: () => open(id, "d") } : undefined;
  };

  const title =
    view === "home" ? null
    : view === "stats" ? t.stats
    : view === "help" ? t.howToPlay
    : GAMES[view].name;

  return (
    <>
      <main>
        <div className="top">
          <div className="bar">
            <button className="ib" onClick={() => go("help")} aria-label={t.howToPlay}>{Icon.help}</button>
            <h1>{title}</h1>
            {view === "home" || view === "help" ? (
              <LangToggle />
            ) : (
              <button className={`ib${(matchView ? matchDone : game && game.state !== "play") ? "" : " off"}`} onClick={share} aria-label={t.shareResult}>{Icon.share}</button>
            )}
          </div>
          {(view === "rope" || view === "director") && !((arrival || loadingRope) && view === "rope" && mode.rope === "c") && (
            <Seg<Mode>
              items={view === "rope" ? [["d", t.daily], ["f", t.freePlay], ["c", t.custom]] : [["d", t.daily], ["f", t.freePlay]]}
              on={mode[view]}
              onPick={(m) => open(view, m)}
            />
          )}
        </div>

        {error && <p className="note">{error === BAD_ROPE ? t.badRope : error === BAD_MATCH ? t.badMatch : error}</p>}
        {view === "home" && <Home open={open} stats={(id) => { setStatsFor(id); go("stats"); }} />}
        {view === "help" && <Help onStart={() => go("home")} />}
        {view === "stats" && <Stats id={statsFor} onPick={setStatsFor} onOpen={(id) => open(id, "d")} onOpenRope={openKey} />}
        {view === "rope" && mode.rope === "f" && <ModePicker ar={arScope} only={only} onAr={pickScope} onOnly={pickOnly} />}
        {view === "rope" && loadingRope && !card && <p className="note">{t.loadingRope}</p>}
        {card && <Ready {...card} onStart={begin} onRules={() => go("help")} />}
        {view === "rope" && mode.rope === "c" && !game && !match && !loadingRope && (
          <Create
            key={prefill}
            initialName={prefill}
            initialKind={createKind}
            onPlay={(a, b, noHints, name) => playCustom(a, b, noHints, name, true)}
            onPlayMatch={(key, name) => playMatch(key, name, true)}
            onOpen={openKey}
          />
        )}
        {matchView && match && !card && (
          matchDone ? (
            <MatchResult m={match} note={note} onShare={share} onAgain={newCustom} onChange={keepMatch} />
          ) : (
            <>
              <Progress m={match} />
              {matchCur && !loadingRope && (
                <Rope key={match.ropes.length} g={matchCur} onChange={updateMatchRope} note={note} onShare={share} onAgain={newCustom} onNext={nextRope} />
              )}
            </>
          )
        )}
        {game?.kind === "rope" && !loadingRope && !card && (
          <Rope
            g={game}
            onChange={update}
            note={note}
            onShare={share}
            onAgain={game.custom ? newCustom : () => open("rope", "n")}
            onOther={other(game)}
          />
        )}
        {game?.kind === "director" && (
          <Director g={game} onChange={update} note={note} onShare={share} onAgain={() => open("director", "n")} onOther={other(game)} />
        )}
      </main>
      <nav>
        <div>
          {([["home", Icon.home, t.home], ["rope", Icon.rope, "Rope"], ["director", Icon.director, "Director"], ["stats", Icon.stats, t.stats]] as const).map(([v, icon, label]) => (
            <button
              key={v}
              className={view === v ? "on" : ""}
              aria-label={label}
              onClick={() => (v === "rope" || v === "director" ? open(v, mode[v]) : v === "stats" ? go("stats") : go(v))}
            >
              {icon}
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}
