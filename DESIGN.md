# Design

The app uses the shared **Dashboard shell** for its pieces and structure: rules, pieces and the move recipe are in
[`DASHBOARD.md`](DASHBOARD.md). `app/dashboard-shell.css` stays byte for byte with the shell; this site's own look
lives at the end of `app/globals.css` (token overrides and a few `.ds-*` refinements).

## Identity (2026-12-11): highlighter on print

**One line:** a printed audit marked up with a fluorescent pen: white paper, black ink, wide heavy Archivo,
yellow, green and pink marker marks.

- **Fonts** (`app/fonts.ts`, files in `public/fonts`): Archivo with its width axis (headings set wide and heavy, uppercase
  for the title, brand, stat labels and the button; body at normal width), IBM Plex Mono for the pasted HTML.
- **Palette** (light / dark; WCAG ratios): paper `#ffffff` / `#0d0d0d`, panels `#ffffff` / `#141414`, ink `#0a0a0a` /
  `#f5f5f0` (19.8 / 16.8), muted `#4d4d4d` / `#b3b3ad` (8.5 / 8.7 on panels), links and button `#0a0a0a` / `#f2ff3b`
  (19.8 / 16.8), button text `#f2ff3b` / `#0a0a0a` (18.1), field edges `#767676` / `#8a8a85` (4.5 / 5.3),
  focus ring = ink (19.8 / 16.8). Marker inks always carry `#0a0a0a` text: yellow `#f2ff3b` 18.1, green (Pass)
  `#b6f5a2` 15.6, pink (Fail) `#ffa6c9` 10.9, grey (N/A, labels) `#e6e6e6` 15.9. Pass and Fail also differ by word.
- **Shapes:** square corners, 2px black panel rules, 4px rules over each stat and under the top bar, dashed rules
  between checks, marker-shaped pills with ragged corners and a 1° tilt, the button with a yellow offset block.
- **Signature:** the score is underlined with a tilted marker swipe (`.ds-stat:first-child .ds-stat-value::before`),
  and the verdict heading is highlighted like a marked-up line. In dark mode the swipe stays under the baseline, so pale
  figures never sit on yellow; forced colors draw it in CanvasText.

## Thai pages

`/store-check`, `/line-check`, `/profit-check` and the 404 share `app/(th)/thai.css`: Noto Sans Thai beside Archivo, taller lines for vowels
and tone marks, no letter spacing. The first screen of a tool shows a sample result, named as one, so a visitor sees what
they get before typing; `/profit-check` opens empty instead, because an example charge would need a source. Every result ends with one filled button to a person.
