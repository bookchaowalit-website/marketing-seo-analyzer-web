# SEO Check (dashboard)

Paste an HTML snapshot and get eight basic SEO checks (title, title length, meta description, h1, h1 text, image alt, alt text, links) with a score. Each failing check says how to fix it; placeholder or generic text counts as a fail, and alt="" is accepted as decorative. That page does not fetch or crawl anything.

**Store check** (`/store-check`, in Thai): type a shop's link and get a score, the three things to fix first and 20 checks in four groups
(found on Google, readable by AI, ready to sell, measurable). No sign-up, and results are not stored.

**LINE bot check** (`/line-check`, in Thai): works out whether a LINE bot passes the free 25,000 Reply API messages a month
that start on 1 February 2027, what it costs, and what to cut first. Everything is worked out in the browser.
Built on the Dashboard shell (see `DASHBOARD.md`).

**Answer bot demo** (`/bot-demo`, in Thai): a made-up shop whose bot sends only approved answers and hands everything else to a person.
Visitors can edit answers, add their own questions and run the 20-question hand-over test. No AI model; everything stays in the browser.

**Profit per order** (`/profit-check`, in Thai): a marketplace seller types the sale amount and costs of one order and sees the money left
and which cost takes the most. The charge percent is the seller's own; everything is worked out in the browser.

Live: https://seo-analyzer.bookchaowalit.com (Vercel Git deploy: a push to `main` starts a production deploy).

## What it does not do

- No crawling: Store check reads the one page asked for, plus that site's `robots.txt` and, if needed, `/sitemap.xml`.
- No browser rendering or Core Web Vitals, no saved reports, no ranking or sales prediction.

## Run

```bash
npm ci
npm run dev
```

## Checks

```bash
npm test           # Vitest: check parsing edge cases (incl. the sample scoring below 100), MCP route, mounted home page tests, the Dashboard shell, Sentry scrubbing
npm run lint
npm run typecheck
npm run build
```

CI (`.github/workflows/ci.yml`) runs the shared Node workflow (with a line-coverage gate) and the shared security
scan on every push and PR to `main`.

## Code map

- `lib/seo.ts`: attribute parsing, the eight checks (`inspect`), each failing check's fix tip, the verdict bands and the copyable report text (used by the page and the MCP route).
- `app/api/mcp/route.ts`: stateless JSON-RPC endpoint with `analyze_html` and `get_sample`.
- `app/(en)/`, `app/(th)/`: two root layouts, so `<html lang>` is right on every page. `app/global-not-found.tsx` is the Thai 404 (`experimental.globalNotFound`); `components/thai-frame.tsx` holds the Thai top bar and footer.
- `app/(th)/line-check/`, `lib/line-check.ts`: the LINE bot check. LINE's prices, the source link and the date they were read are constants at the top of the lib file; change them with the tests when LINE changes its announcement.
- `app/(th)/bot-demo/`, `lib/bot-demo.ts`: the answer bot demo. The matcher shares letter pairs between questions; keep `THRESHOLD` high enough that unknown questions go to a person (`tests/bot-demo.test.ts` has phrasings it was not tuned on).
- `app/(th)/profit-check/`, `lib/profit-check.ts`: profit per order. It holds no marketplace rate; `checkProfit` says how a returned order is counted. The page shares the LINE bot check's CSS.
- `app/(th)/store-check/`, `app/api/store-check/route.ts`: the Store check page and its endpoint (10 checks a minute per visitor and server instance). `lib/store-history.ts` keeps past scores in the visitor's own browser.
- `lib/safe-fetch.ts`: opens a stranger's link safely: public addresses only, checked again at connect time and on every redirect, with size and time caps.
- `lib/page-scan.ts`, `lib/robots.ts`: one-pass HTML reader and robots.txt rules. `lib/store-check.ts`: the 20 checks, weights and Thai text. `lib/run-check.ts` ties them together.
- `lib/sentry.ts` + `instrumentation*.ts`: error reporting to Sentry, errors only, personal data stripped; off when `NEXT_PUBLIC_SENTRY_DSN` is unset.
- `app/dashboard-shell.css` + `components/dashboard-shell.tsx`: the copied-in Dashboard shell (`DASHBOARD.md`).
