import type { Metadata } from "next";
import { archivo, plexMono, thai } from "../fonts";
import "../globals.css";
import "./thai.css";
import { ORIGIN } from "@/lib/site";
import { socialCard } from "@/lib/social-card";

const card = socialCard(ORIGIN);

export const metadata: Metadata = {
  metadataBase: new URL(ORIGIN),
  authors: [{ name: "Bookchaowalit", url: "https://bookchaowalit.com" }],
  robots: { index: true, follow: true },
  openGraph: { type: "website", locale: "th_TH", ...card.openGraph },
  twitter: card.twitter,
};

/** A root layout of its own, so the Thai pages say lang="th" on <html>: search engines, translators and screen readers read it there. */
export default function ThaiLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="th" className={`${archivo.variable} ${plexMono.variable} ${thai.variable}`}>
      <body className="sc">{children}</body>
    </html>
  );
}
