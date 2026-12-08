import type { Metadata } from "next";
import App from "@/components/App";
import { hasTmdb, tmdb, type TmdbPerson } from "@/lib/tmdb-server";

type Props = { searchParams: Promise<{ r?: string; n?: string }> };

const nameOf = async (id: string) => {
  try {
    return (await tmdb<TmdbPerson>(`/person/${id}`)).name;
  } catch {
    return null;
  }
};

/** A custom rope's link (/?r=...) gets its own preview: both actors and the rope's name. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { r, n } = await searchParams;
  const m = typeof r === "string" ? r.match(/^(\d{1,9})-(\d{1,9})(-0)?$/) : null;
  if (!m || !hasTmdb()) return {};
  const [a, b] = await Promise.all([nameOf(m[1]), nameOf(m[2])]);
  if (!a || !b) return {};
  const name = (typeof n === "string" ? n : "").replace(/\s+/g, " ").trim().slice(0, 40);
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
  return <App />;
}
