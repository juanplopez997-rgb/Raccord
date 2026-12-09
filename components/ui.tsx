"use client";
import { useEffect, useState } from "react";
import { movieById, people, personName, photoUrl, posterUrl, type Movie } from "@/lib/catalog";
import type { Step } from "@/lib/game";
import { useT } from "@/lib/i18n";

export function Poster({ movie, className = "" }: { movie: Movie; className?: string }) {
  const src = posterUrl(movie.poster);
  return (
    <div className={`pst ${className}`}>
      <b>{movie.title}</b>
      <i>{movie.year}</i>
      {src && <img src={src} alt={`${movie.title} (${movie.year})`} loading="lazy" onError={(e) => e.currentTarget.remove()} />}
    </div>
  );
}

export function Avatar({ id, small }: { id: number; small?: boolean }) {
  const p = people.get(id);
  const name = p?.name ?? "?";
  const src = photoUrl(p?.photo ?? null);
  return (
    <span className={`av${small ? " s" : ""}`}>
      {name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
      {src && <img src={src} alt="" loading="lazy" onError={(e) => e.currentTarget.remove()} />}
    </span>
  );
}

export function Stars({ n, className = "" }: { n: number; className?: string }) {
  const { t } = useT();
  return (
    <span className={className} aria-label={t.stars(n)}>
      {"★".repeat(n)}
      <s>{"★".repeat(3 - n)}</s>
    </span>
  );
}

export function Lives({ n }: { n: number }) {
  const { t } = useT();
  return (
    <span className="lives" aria-label={t.lives(n)}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < n ? "" : "off"}>♥</span>
      ))}
    </span>
  );
}

export function Seg<T extends string>({ items, on, onPick }: { items: [T, string][]; on: T; onPick: (v: T) => void }) {
  return (
    <div className="seg">
      {items.map(([k, label]) => (
        <button key={k} className={k === on ? "on" : ""} onClick={() => onPick(k)}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function Countdown() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const s = Math.max(0, ((midnight.getTime() - now) / 1000) | 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return <>{`${pad((s / 3600) | 0)}:${pad(((s / 60) | 0) % 60)}:${pad(s % 60)}`}</>;
}

export const Icon = {
  help: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.6-.8 1.1v.5M12 17h.01" /></svg>,
  share: <svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1" /></svg>,
  home: <svg viewBox="0 0 24 24"><rect x="4" y="3" width="11" height="18" rx="1.5" /><path d="M18 5v14M21 7v10" /></svg>,
  rope: <svg viewBox="0 0 24 24"><circle cx="5.5" cy="6" r="2.5" /><circle cx="18.5" cy="18" r="2.5" /><path d="M5.5 8.5V12h13v3.5" /></svg>,
  director: <svg viewBox="0 0 24 24"><path d="M4 9h16v11H4zM4 9l1.5-5 15 3-.5 2M8.5 4.8 7.5 8.6M13.5 5.8l-1 3.2" /></svg>,
  stats: <svg viewBox="0 0 24 24"><path d="M5 20v-7M10 20V5M15 20v-9M20 20v-4" /></svg>,
};

/** A rope's way, one film per line: "<b>A</b> in <em>Film</em> with <b>B</b>". */
export function Steps({ list }: { list: Step[] }) {
  const { t } = useT();
  return (
    <ol className="steps">
      {list.map((s, i) => (
        <li key={i}>{t.step(personName(s.from), movieById.get(s.movie)?.title ?? "…", personName(s.to))}</li>
      ))}
    </ol>
  );
}
