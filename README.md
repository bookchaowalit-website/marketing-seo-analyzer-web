# SEO Check (dashboard)

Paste an HTML snapshot and get eight basic SEO checks (title, title length, meta description, h1, h1 text, image alt, alt text, links) with a score. Each failing check says how to fix it; placeholder or generic text counts as a fail, and alt="" is accepted as decorative. It does not fetch or crawl anything.
Built on the Dashboard shell (see `DASHBOARD.md`).

Live: https://seo-analyzer.bookchaowalit.com (Vercel Git deploy: a push to `main` starts a production deploy).

## What it does not do

- No crawling or fetching, no Open Graph, structured data or Core Web Vitals checks, no saved reports.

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
- `lib/sentry.ts` + `instrumentation*.ts`: error reporting to Sentry, errors only, personal data stripped; off when `NEXT_PUBLIC_SENTRY_DSN` is unset.
- `app/dashboard-shell.css` + `components/dashboard-shell.tsx`: the copied-in Dashboard shell (`DASHBOARD.md`).
