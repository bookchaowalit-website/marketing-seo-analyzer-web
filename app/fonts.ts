import { Archivo, IBM_Plex_Mono, Noto_Sans_Thai } from "next/font/google";

// Highlighter-on-print type (see DESIGN.md): Archivo with its width axis for the wide, heavy headings, Plex Mono for pasted HTML.
export const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"], display: "swap" });
export const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400"], display: "swap" });
export const thai = Noto_Sans_Thai({ variable: "--font-thai", subsets: ["thai"], display: "swap" });
