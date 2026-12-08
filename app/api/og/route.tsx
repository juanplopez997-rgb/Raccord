import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { hasTmdb, tmdb, type TmdbPerson } from "@/lib/tmdb-server";

// The picture shown when a link is pasted in WhatsApp, X, Instagram DMs, iMessage...
// /api/og → the game's card. /api/og?r=<from>-<to>[-0]&n=<name> → a custom rope's card, with both actors.
const size = { width: 1200, height: 630 };
const GREEN = "#00e054";

const read = (...p: string[]) => readFile(join(process.cwd(), ...p));
const jpg = async (name: string) => `data:image/jpeg;base64,${(await read("public", "covers", name)).toString("base64")}`;
const fonts = async () => {
  const [figtree, serif, serifBold] = await Promise.all([
    read("node_modules", "@fontsource", "figtree", "files", "figtree-latin-800-normal.woff"),
    read("node_modules", "@fontsource", "source-serif-4", "files", "source-serif-4-latin-400-italic.woff"),
    read("node_modules", "@fontsource", "source-serif-4", "files", "source-serif-4-latin-600-normal.woff"),
  ]);
  return [
    { name: "Figtree", data: figtree, weight: 800 as const, style: "normal" as const },
    { name: "Serif", data: serif, weight: 400 as const, style: "italic" as const },
    { name: "Serif", data: serifBold, weight: 600 as const, style: "normal" as const },
  ];
};
const headers = { "Cache-Control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800" };

/** The two-frames mark and the word, at a given scale. */
function Logo({ s = 1 }: { s?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 40 * s }}>
      <div style={{ display: "flex", position: "relative", width: 150 * s, height: 90 * s }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: 57 * s, height: 90 * s, borderRadius: 9 * s, background: "#fff" }} />
        <div style={{ position: "absolute", left: 57 * s, top: 42 * s, width: 36 * s, height: 6 * s, background: "#fff" }} />
        <div style={{ position: "absolute", right: 0, top: 0, width: 57 * s, height: 90 * s, borderRadius: 9 * s, background: "rgba(255,255,255,.55)" }} />
      </div>
      <div style={{ fontFamily: "Figtree", fontSize: 150 * s, color: "#fff", letterSpacing: "-0.03em", lineHeight: 1 }}>Raccord</div>
    </div>
  );
}

async function gameCard() {
  const [rope, director] = await Promise.all([jpg("rope.jpg"), jpg("director.jpg")]);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#000" }}>
      <img src={rope} width={600} height={630} style={{ objectFit: "cover", opacity: 0.55 }} />
      <img src={director} width={600} height={630} style={{ objectFit: "cover", opacity: 0.55 }} />
      <div
        style={{
          position: "absolute", top: 0, left: 0, width: 1200, height: 630,
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          backgroundImage: "linear-gradient(90deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,.85) 30%, rgba(0,0,0,.85) 70%, rgba(0,0,0,.45) 100%)",
        }}
      >
        <Logo />
        <div style={{ fontFamily: "Serif", fontStyle: "italic", fontSize: 44, color: "#c8d3dd", marginTop: 34 }}>
          Daily games for film people.
        </div>
        <div style={{ display: "flex", gap: 28, marginTop: 40, fontFamily: "Figtree", fontSize: 30, color: "#fff", letterSpacing: "0.02em" }}>
          <span>Rope</span>
          <span style={{ color: GREEN }}>·</span>
          <span>Director</span>
        </div>
      </div>
    </div>
  );
}

type Who = { name: string; photo: string | null };

async function person(id: string): Promise<Who | null> {
  try {
    const p = await tmdb<TmdbPerson>(`/person/${id}`);
    return { name: p.name, photo: p.profile_path ? `https://image.tmdb.org/t/p/w342${p.profile_path}` : null };
  } catch {
    return null;
  }
}

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("");

function Face({ who }: { who: Who }) {
  const d = 250;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 360 }}>
      <div
        style={{
          width: d + 16, height: d + 16, borderRadius: 999, border: `6px solid ${GREEN}`, padding: 2,
          display: "flex", alignItems: "center", justifyContent: "center", background: "#000",
        }}
      >
        {who.photo ? (
          <img src={who.photo} width={d} height={d} style={{ borderRadius: 999, objectFit: "cover" }} />
        ) : (
          <div style={{ width: d, height: d, borderRadius: 999, background: "#2a3440", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Figtree", fontSize: 80, color: "#8b9bab" }}>
            {initials(who.name)}
          </div>
        )}
      </div>
      <div style={{ fontFamily: "Serif", fontWeight: 600, fontSize: 40, color: "#fff", marginTop: 22, textAlign: "center", lineHeight: 1.1 }}>
        {who.name}
      </div>
    </div>
  );
}

function ropeCard(a: Who, b: Who, name: string, noHints: boolean) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", background: "#0c1116", padding: "44px 60px 0" }}>
      <div style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between" }}>
        <Logo s={0.32} />
        <div style={{ display: "flex", fontFamily: "Figtree", fontSize: 24, color: "#8b9bab", letterSpacing: "0.12em" }}>
          {noHints ? "ROPE · NO HINTS" : "ROPE"}
        </div>
      </div>
      <div style={{ display: "flex", fontFamily: "Serif", fontStyle: "italic", fontSize: name ? 58 : 50, color: name ? "#fff" : "#c8d3dd", marginTop: 26, maxWidth: 1080, textAlign: "center", lineHeight: 1.1 }}>
        {name || "Can you link them?"}
      </div>
      <div style={{ display: "flex", position: "relative", width: 1080, marginTop: 34, justifyContent: "space-between" }}>
        {/* the rope, hanging between the two photos */}
        <svg width="1080" height="290" viewBox="0 0 1080 290" style={{ position: "absolute", left: 0, top: 0 }}>
          <path d="M 300 136 Q 540 190 780 136" stroke="#c9b48a" strokeWidth="7" fill="none" strokeLinecap="round" />
          <path d="M 300 133 Q 540 187 780 133" stroke="#efe2c2" strokeWidth="2" fill="none" strokeDasharray="6 9" />
        </svg>
        <div
          style={{
            position: "absolute", left: 540 - 44, top: 163 - 44, width: 88, height: 88, borderRadius: 999,
            border: "3px dashed #5d6b78", background: "#0c1116", display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "Serif", fontWeight: 600, fontSize: 46, color: "#8b9bab",
          }}
        >
          ?
        </div>
        <Face who={a} />
        <Face who={b} />
      </div>
    </div>
  );
}

/** Two small overlapping faces, as in the creator's list of a match's ropes. */
function Mini({ who, first }: { who: Who; first?: boolean }) {
  const d = 70;
  return (
    <div style={{ display: "flex", width: d + 8, height: d + 8, borderRadius: 999, border: "4px solid #0c1116", marginLeft: first ? 0 : -20, background: "#2a3440", alignItems: "center", justifyContent: "center", fontFamily: "Figtree", fontSize: 24, color: "#8b9bab" }}>
      {who.photo ? <img src={who.photo} width={d} height={d} style={{ borderRadius: 999, objectFit: "cover" }} /> : initials(who.name)}
    </div>
  );
}

const SHOWN = 4; // ropes listed on a match's card; the rest are counted

function matchCard(pairs: [Who, Who][], total: number, name: string, noHints: boolean) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#0c1116", padding: "44px 70px 0" }}>
      <div style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between" }}>
        <Logo s={0.32} />
        <div style={{ display: "flex", fontFamily: "Figtree", fontSize: 24, color: "#8b9bab", letterSpacing: "0.12em" }}>
          {`MATCH · ${total} ROPES${noHints ? " · NO HINTS" : ""}`}
        </div>
      </div>
      <div style={{ display: "flex", fontFamily: "Serif", fontStyle: "italic", fontSize: name ? 56 : 48, color: name ? "#fff" : "#c8d3dd", marginTop: 24, lineHeight: 1.1 }}>
        {name || "Fewest films in total wins."}
      </div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: 22 }}>
        {pairs.slice(0, SHOWN).map(([a, b], i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", height: 92, borderTop: i ? "2px solid #1f2933" : "none" }}>
            <div style={{ display: "flex", width: 44, fontFamily: "Figtree", fontSize: 26, color: "#5d6b78" }}>{i + 1}</div>
            <Mini who={a} first />
            <Mini who={b} />
            <div style={{ display: "flex", marginLeft: 26, fontFamily: "Serif", fontWeight: 600, fontSize: 36, color: "#fff" }}>
              {`${a.name}  →  ${b.name}`}
            </div>
          </div>
        ))}
        {total > SHOWN && (
          <div style={{ display: "flex", marginTop: 6, fontFamily: "Serif", fontStyle: "italic", fontSize: 30, color: GREEN }}>
            {`+ ${total - SHOWN} more ${total - SHOWN === 1 ? "rope" : "ropes"}`}
          </div>
        )}
      </div>
    </div>
  );
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const m = params.get("r")?.match(/^(\d{1,9})-(\d{1,9})(-0)?$/);
  const opts = { ...size, fonts: await fonts(), headers };
  const p = params.get("p");
  if (p && /^\d{1,9}-\d{1,9}(\.\d{1,9}-\d{1,9}){1,9}(\.0)?$/.test(p) && hasTmdb()) {
    const parts = p.split(".");
    const noHints = parts[parts.length - 1] === "0";
    const ids = (noHints ? parts.slice(0, -1) : parts).map((x) => x.split("-"));
    const shown = await Promise.all(ids.slice(0, SHOWN).map((pair) => Promise.all(pair.map(person))));
    if (shown.every(([a, b]) => a && b)) {
      const name = (params.get("n") ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
      return new ImageResponse(matchCard(shown as [Who, Who][], ids.length, name, noHints), opts);
    }
  }
  if (m && hasTmdb()) {
    const [a, b] = await Promise.all([person(m[1]), person(m[2])]);
    if (a && b) {
      const name = (params.get("n") ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
      return new ImageResponse(ropeCard(a, b, name, !!m[3]), opts);
    }
  }
  return new ImageResponse(await gameCard(), opts);
}
