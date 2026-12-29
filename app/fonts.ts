import { preload } from "react-dom";
import "./fonts.css";

// Highlighter-on-print type (see DESIGN.md): Archivo with its width axis for the wide, heavy headings, Plex Mono for pasted HTML.
export const archivo = {
  variable: "ff-archivo",
  preload: ["/fonts/archivo-latin.4c98b9d4.woff2"],
};
export const plexMono = {
  variable: "ff-plex-mono",
  preload: ["/fonts/ibm-plex-mono-latin.52de7009.woff2"],
};
export const thai = {
  variable: "ff-thai",
  preload: ["/fonts/noto-sans-thai-thai.0558c764.woff2"],
};

/** Asks for the main files before the CSS is read. Call it in the layout with the fonts the page uses. */
export function preloadFonts(...fonts: { readonly preload: readonly string[] }[]) {
  for (const href of fonts.flatMap((font) => font.preload)) {
    preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  }
}
