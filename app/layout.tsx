import type { Metadata } from "next";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { socialCard } from "../lib/social-card";

// The font variables sit on <html>: the Dashboard shell tokens live on :root and read them from there.
// Highlighter-on-print type (see DESIGN.md): Archivo with its width axis for the wide, heavy headings, Plex Mono for pasted HTML.
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"], display: "swap" });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400"], display: "swap" });

const SOCIAL_CARD = socialCard("https://seo-analyzer.bookchaowalit.com");

export const metadata: Metadata = {
  title: "SEO Check | Bookchaowalit",
  description: "Paste an HTML snapshot and read eight basic on-page SEO checks. Runs in the browser, no crawl.",
  openGraph: { type: "website", url: "/", title: "SEO Check | Bookchaowalit", description: "Paste an HTML snapshot and read eight basic on-page SEO checks. Runs in the browser, no crawl.", ...SOCIAL_CARD.openGraph },
  twitter: SOCIAL_CARD.twitter,
  authors: [{ name: "Bookchaowalit", url: "https://bookchaowalit.com" }],
  metadataBase: new URL("https://seo-analyzer.bookchaowalit.com"),
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${archivo.variable} ${plexMono.variable}`}>
      <body>
        {children}
      </body>
    </html>
  );
}
