import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import "@fontsource/figtree/400.css";
import "@fontsource/figtree/400-italic.css";
import "@fontsource/figtree/500.css";
import "@fontsource/figtree/600.css";
import "@fontsource/figtree/700.css";
import "@fontsource/figtree/800.css";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const description = "Daily games for film people. Link two actors through their films, and name the director behind five of them.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Raccord",
  description,
  openGraph: {
    title: "Raccord · Daily film games",
    description,
    url: SITE_URL,
    siteName: "Raccord",
    type: "website",
    images: [{ url: "/api/og", width: 1200, height: 630, alt: "Raccord: daily games for film people" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Raccord · Daily film games",
    description,
    images: ["/api/og"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
