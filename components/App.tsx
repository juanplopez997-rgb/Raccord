"use client";
import { useEffect, useState } from "react";
import { newDirector, newRope, shareText, type DirectorGame, type Game, type GameId, type RopeGame } from "@/lib/game";
import { LangProvider, LangToggle, useT } from "@/lib/i18n";
import { SITE_HOST } from "@/lib/site";
import { loadDaily, markHelpSeen, recordDaily, saveProgress, seenHelp } from "@/lib/storage";
import Director from "./Director";
import { GAMES, Help, Home, Intro, Stats } from "./Pages";
import Rope from "./Rope";
import { Icon, Seg } from "./ui";

type View = "home" | GameId | "stats" | "help" | "intro";
type Mode = "d" | "f";
type Slots = { rope: { d?: RopeGame; f?: RopeGame }; director: { d?: DirectorGame; f?: DirectorGame } };

const make = (id: GameId, daily: boolean, avoid?: Game): Game =>
  id === "rope" ? newRope(daily) : newDirector(daily, avoid?.kind === "director" ? avoid.index : undefined);

export default function Root() {
  return (
    <LangProvider>
      <App />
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

  useEffect(() => {
    if (!seenHelp() || location.hash === "#intro") {
      markHelpSeen();
      setView("intro");
      if (location.hash) history.replaceState(null, "", location.pathname);
    }
    setReady(true);
  }, []);

  const go = (v: View) => {
    setView(v);
    setNote("");
    window.scrollTo(0, 0);
  };

  const open = (id: GameId, m: "d" | "f" | "n") => {
    try {
      const slot = { ...slots[id] } as { d?: Game; f?: Game };
      if (m === "d" && !slot.d) slot.d = loadDaily(id) ?? make(id, true);
      if (m === "n" || (m === "f" && !slot.f)) slot.f = make(id, false, slot.f);
      setSlots((prev) => ({ ...prev, [id]: slot }) as Slots);
      setMode((prev) => ({ ...prev, [id]: m === "d" ? "d" : "f" }));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : t.loadError);
    }
    go(id);
  };

  const update = (g: Game) => {
    let next = g;
    if (g.daily) {
      if (g.state === "play") saveProgress(g);
      else next = recordDaily(g);
    }
    setSlots((prev) => ({ ...prev, [g.kind]: { ...prev[g.kind], [g.daily ? "d" : "f"]: next } }) as Slots);
  };

  const game: Game | undefined = view === "rope" || view === "director" ? slots[view][mode[view]] : undefined;

  const share = async () => {
    if (!game?.result) return;
    const text = shareText(game, lang, SITE_HOST);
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
  if (view === "intro") return <Intro onStart={() => go("home")} onRules={() => go("help")} />;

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
              <button className={`ib${game && game.state !== "play" ? "" : " off"}`} onClick={share} aria-label={t.shareResult}>{Icon.share}</button>
            )}
          </div>
          {(view === "rope" || view === "director") && (
            <Seg<Mode>
              items={[["d", t.daily], ["f", t.freePlay]]}
              on={mode[view]}
              onPick={(m) => open(view, m)}
            />
          )}
        </div>

        {error && <p className="note">{error}</p>}
        {view === "home" && <Home open={open} stats={(id) => { setStatsFor(id); go("stats"); }} />}
        {view === "help" && <Help onStart={() => go("home")} />}
        {view === "stats" && <Stats id={statsFor} onPick={setStatsFor} onOpen={(id) => open(id, "d")} />}
        {game?.kind === "rope" && (
          <Rope g={game} onChange={update} note={note} onShare={share} onAgain={() => open("rope", "n")} />
        )}
        {game?.kind === "director" && (
          <Director g={game} onChange={update} note={note} onShare={share} onAgain={() => open("director", "n")} />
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
