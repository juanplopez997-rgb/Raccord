"use client";
import { useEffect, useState } from "react";
import { filmographies, personName, searchDirectors } from "@/lib/catalog";
import { directorGiveUp, directorGuess, directorHint, initials, type DirectorGame } from "@/lib/game";
import { useT } from "@/lib/i18n";
import Result, { type Other } from "./Result";
import { Lives, Poster } from "./ui";

type Props = { g: DirectorGame; onChange: (g: DirectorGame) => void; note: string; onShare: () => void; onAgain: () => void; onOther?: Other };

export default function Director({ g, onChange, note, onShare, onAgain, onOther }: Props) {
  const { t } = useT();
  const [query, setQuery] = useState("");
  const [quitting, setQuitting] = useState(false);
  useEffect(() => setQuitting(false), [g.index, g.wrong, g.hints]);
  const f = filmographies[g.index];
  const play = g.state === "play";
  const shown = play ? g.shown : 5;
  const name = personName(f.director);
  const results = searchDirectors(query);
  const guess = (id: number) => {
    onChange(directorGuess(g, id));
    setQuery("");
  };

  return (
    <>
      <div className="sec">
        <div className="h">{g.daily ? t.dailyNo(g.num) : t.freePlay}<Lives n={g.lives} /></div>
        <div className="grid">
          {f.films.map((m, i) => (i < shown ? <Poster key={m.id} movie={m} /> : <div key={m.id} className="pst empty" />))}
          {g.initials || !play ? (
            <div className="pst ini"><i>{t.initials}</i><b>{initials(name)}</b></div>
          ) : (
            <div className="pst empty" />
          )}
        </div>
        <div className="cap">
          <span>{t.whoDirected}</span>
          <span>{t.ofFive(shown)}</span>
        </div>
      </div>

      {play ? (
        <>
          <div className="sec pt4">
            <input
              id="director-q"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && results[0] && guess(results[0].id)}
              placeholder={t.directorName}
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="go"
              aria-label={t.directorName}
            />
            <div className="opts">
              {query.trim().length >= 2 && !results.length && <p className="empty-msg">{t.notInCatalog}</p>}
              {results.map((p) => (
                <button key={p.id} className={`opt${g.guessed.includes(p.id) ? " x" : ""}`} onClick={() => guess(p.id)}>
                  {p.name}
                </button>
              ))}
            </div>
            <p className="msg">{t.msg(g.msg)}</p>
            <div className="tools">
              <button className="btn g sm" disabled={g.initials} onClick={() => onChange(directorHint(g))}>
                {t.hint} · {g.shown < 5 ? t.anotherFilm : t.initials}
              </button>
              {g.daily ? (
                <button className={`btn g sm push${quitting ? " warn" : ""}`} onClick={() => (quitting ? onChange(directorGiveUp(g)) : setQuitting(true))}>
                  {quitting ? t.tapGiveUp : t.giveUp}
                </button>
              ) : (
                <button className="btn g sm push" onClick={onAgain}>{t.shuffle}</button>
              )}
            </div>
          </div>
          {g.guessed.length > 0 && (
            <div className="sec pt0">
              <div className="h">{t.guesses}</div>
              {g.guessed.map((id) => (
                <div key={id} className="opt x">{personName(id)}<em>✕</em></div>
              ))}
            </div>
          )}
        </>
      ) : (
        <Result
          game={g}
          eyebrow={t.directedBy}
          title={name}
          lostLine={g.lives > 0 ? t.gaveUpThis : t.outOfLivesDir}
          note={note}
          onShare={onShare}
          onAgain={onAgain}
          onOther={onOther}
        />
      )}
    </>
  );
}
