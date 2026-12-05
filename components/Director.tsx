"use client";
import { useEffect, useState } from "react";
import { filmographies, personName, searchDirectors } from "@/lib/catalog";
import { directorGiveUp, directorGuess, directorHint, initials, type DirectorGame } from "@/lib/game";
import Result from "./Result";
import { Lives, Poster } from "./ui";

type Props = { g: DirectorGame; onChange: (g: DirectorGame) => void; note: string; onShare: () => void; onAgain: () => void };

export default function Director({ g, onChange, note, onShare, onAgain }: Props) {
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
        <div className="h">{g.daily ? `Daily No. ${g.num}` : "Free play"}<Lives n={g.lives} /></div>
        <div className="grid">
          {f.films.map((m, i) => (i < shown ? <Poster key={m.id} movie={m} /> : <div key={m.id} className="pst empty" />))}
          {g.initials || !play ? (
            <div className="pst ini"><i>Initials</i><b>{initials(name)}</b></div>
          ) : (
            <div className="pst empty" />
          )}
        </div>
        <div className="cap">
          <span>Who directed these films?</span>
          <span>{shown} of 5</span>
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
              placeholder="Director’s name"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="go"
              aria-label="Director’s name"
            />
            <div className="opts">
              {query.trim().length >= 2 && !results.length && <p className="empty-msg">Not in the catalog</p>}
              {results.map((p) => (
                <button key={p.id} className={`opt${g.guessed.includes(p.id) ? " x" : ""}`} onClick={() => guess(p.id)}>
                  {p.name}
                </button>
              ))}
            </div>
            <p className="msg">{g.msg}</p>
            <div className="tools">
              <button className="btn g sm" disabled={g.initials} onClick={() => onChange(directorHint(g))}>
                Hint · {g.shown < 5 ? "Another film" : "Initials"}
              </button>
              {g.daily ? (
                <button className={`btn g sm push${quitting ? " warn" : ""}`} onClick={() => (quitting ? onChange(directorGiveUp(g)) : setQuitting(true))}>
                  {quitting ? "Tap again to give up" : "Give up"}
                </button>
              ) : (
                <button className="btn g sm push" onClick={onAgain}>Shuffle</button>
              )}
            </div>
          </div>
          {g.guessed.length > 0 && (
            <div className="sec pt0">
              <div className="h">Guesses</div>
              {g.guessed.map((id) => (
                <div key={id} className="opt x">{personName(id)}<em>✕</em></div>
              ))}
            </div>
          )}
        </>
      ) : (
        <Result
          game={g}
          eyebrow="Directed by"
          title={name}
          lostLine={g.lives > 0 ? "You gave up on this one." : "Out of lives. Better luck tomorrow."}
          note={note}
          onShare={onShare}
          onAgain={onAgain}
        />
      )}
    </>
  );
}
