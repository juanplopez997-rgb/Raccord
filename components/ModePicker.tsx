"use client";
import { useEffect, useRef, useState } from "react";
import type { Only } from "@/lib/game";
import { useT } from "@/lib/i18n";

type Props = { ar: boolean; only: Only | 0; onAr: (ar: boolean) => void; onOnly: (o: Only | 0) => void };

/** Free play's settings in one chip that says the current mode: which films (all or Argentine) and
    who can be a link (everyone, actors or actresses). Tapping it opens both choices; each one deals
    a rope at once, and the menu stays open until a tap outside it. */
export default function ModePicker({ ar, only, onAr, onOnly }: Props) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const cast = only === 1 ? t.actressesOnly : only === 2 ? t.actorsOnly : t.bothCast;
  const films: [boolean, string][] = [[false, t.allFilms], [true, t.argentineShort]];
  const people: [Only | 0, string][] = [[0, t.everyone], [2, t.actorsShort], [1, t.actressesShort]];
  return (
    <div className="mode" ref={box}>
      <button className="pick" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)}>
        <svg className="tune" viewBox="0 0 24 24" aria-hidden><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></svg>
        <span>{ar ? t.argentineCinema : t.allFilms} · {cast}</span>
        <svg className="cv" viewBox="0 0 24 24" aria-hidden><path d="M7 10l5 5 5-5" /></svg>
      </button>
      {open && (
        <div className="menu">
          <small id="mode-films">{t.filmsGroup}</small>
          <div className="opts" role="group" aria-labelledby="mode-films">
            {films.map(([v, label]) => (
              <button key={label} className={ar === v ? "on" : ""} aria-pressed={ar === v} onClick={() => onAr(v)}>{label}</button>
            ))}
          </div>
          <small id="mode-cast">{t.castGroup}</small>
          <div className="opts" role="group" aria-labelledby="mode-cast">
            {people.map(([v, label]) => (
              <button key={label} className={only === v ? "on" : ""} aria-pressed={only === v} onClick={() => onOnly(v)}>{label}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
