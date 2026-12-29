import type { Metadata } from "next";
import { archivo, plexMono, preloadFonts } from "../fonts";
import "../globals.css";
import { ORIGIN } from "@/lib/site";
import { socialCard } from "@/lib/social-card";

// The font variables sit on <html>: the Dashboard shell tokens live on :root and read them from there.
const SOCIAL_CARD = socialCard(ORIGIN);

export const metadata: Metadata = {
  title: "SEO Check | Bookchaowalit",
  description: "Paste an HTML snapshot and read eight basic on-page SEO checks. Runs in the browser, no crawl.",
  openGraph: { type: "website", url: "/", title: "SEO Check | Bookchaowalit", description: "Paste an HTML snapshot and read eight basic on-page SEO checks. Runs in the browser, no crawl.", ...SOCIAL_CARD.openGraph },
  twitter: SOCIAL_CARD.twitter,
  authors: [{ name: "Bookchaowalit", url: "https://bookchaowalit.com" }],
  metadataBase: new URL(ORIGIN),
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  preloadFonts(archivo, plexMono);
  return (
    <html lang="en" className={`${archivo.variable} ${plexMono.variable}`}>
      <body>
        {children}
      </body>
    </html>
  );
}
