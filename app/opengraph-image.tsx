import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// The picture shown when the link is pasted in WhatsApp, X, Instagram DMs, iMessage...
export const alt = "Raccord: daily games for film people";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const read = (...p: string[]) => readFile(join(process.cwd(), ...p));
const jpg = async (name: string) => `data:image/jpeg;base64,${(await read("public", "covers", name)).toString("base64")}`;

export default async function Image() {
  const [figtree, serif, rope, director] = await Promise.all([
    read("node_modules", "@fontsource", "figtree", "files", "figtree-latin-800-normal.woff"),
    read("node_modules", "@fontsource", "source-serif-4", "files", "source-serif-4-latin-400-italic.woff"),
    jpg("rope.jpg"),
    jpg("director.jpg"),
  ]);

  return new ImageResponse(
    (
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
          <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
            <div style={{ display: "flex", position: "relative", width: 150, height: 90 }}>
              <div style={{ position: "absolute", left: 0, top: 0, width: 57, height: 90, borderRadius: 9, background: "#fff" }} />
              <div style={{ position: "absolute", left: 57, top: 42, width: 36, height: 6, background: "#fff" }} />
              <div style={{ position: "absolute", right: 0, top: 0, width: 57, height: 90, borderRadius: 9, background: "rgba(255,255,255,.55)" }} />
            </div>
            <div style={{ fontFamily: "Figtree", fontSize: 150, color: "#fff", letterSpacing: "-0.03em", lineHeight: 1 }}>Raccord</div>
          </div>
          <div style={{ fontFamily: "Serif", fontStyle: "italic", fontSize: 44, color: "#c8d3dd", marginTop: 34 }}>
            Daily games for film people.
          </div>
          <div style={{ display: "flex", gap: 28, marginTop: 40, fontFamily: "Figtree", fontSize: 30, color: "#fff", letterSpacing: "0.02em" }}>
            <span>Rope</span>
            <span style={{ color: "#00e054" }}>·</span>
            <span>Director</span>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Figtree", data: figtree, weight: 800, style: "normal" },
        { name: "Serif", data: serif, weight: 400, style: "italic" },
      ],
    }
  );
}
