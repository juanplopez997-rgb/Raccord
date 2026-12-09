import type { Metadata } from "next";
import { authOn } from "@/auth";
import App from "@/components/App";
import { hasTmdb, tmdb, type TmdbPerson } from "@/lib/tmdb-server";

type Props = { searchParams: Promise<{ r?: string; n?: string; p?: string }> };

const nameOf = async (id: string) => {
  try {
    return (await tmdb<TmdbPerson>(`/person/${id}`)).name;
  } catch {
    return null;
  }
};
const cleanName = (n: unknown) => (typeof n === "string" ? n : "").replace(/\s+/g, " ").trim().slice(0, 40);

/** A custom rope's link (/?r=...) gets its own preview: both actors and the rope's name. A match's
    (/?p=...) gets one with its name and how many ropes it has. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { r, n, p } = await searchParams;
  const name = cleanName(n);
  if (typeof p === "string" && /^\d{1,9}-\d{1,9}(\.\d{1,9}-\d{1,9}){1,9}(\.0)?$/.test(p)) {
    const ropes = p.split(".").filter((x) => x !== "0").length;
    const title = name ? `${name} · ${ropes} ropes` : `A match of ${ropes} ropes`;
    const description = `${ropes} ropes, one link: link each pair of actors through their films. Fewest films in total wins.`;
    const image = `/api/og?p=${p}${name ? `&n=${encodeURIComponent(name)}` : ""}`;
    return {
      title: `${title} · Raccord`,
      description,
      openGraph: { title, description, images: [{ url: image, width: 1200, height: 630, alt: title }] },
      twitter: { card: "summary_large_image", title, description, images: [image] },
    };
  }
  const m = typeof r === "string" ? r.match(/^(\d{1,9})-(\d{1,9})(-0)?$/) : null;
  if (!m || !hasTmdb()) return {};
  const [a, b] = await Promise.all([nameOf(m[1]), nameOf(m[2])]);
  if (!a || !b) return {};
  const title = name ? `${name} · ${a} → ${b}` : `${a} → ${b}`;
  const description = `Link ${a} to ${b} through the films they share, in as few films as you can.`;
  const image = `/api/og?r=${r}${name ? `&n=${encodeURIComponent(name)}` : ""}`;
  return {
    title: `${title} · Raccord`,
    description,
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default function Page() {
  return <App accounts={authOn()} />;
}
