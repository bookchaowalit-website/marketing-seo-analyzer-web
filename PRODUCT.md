# SEO Check (dashboard) — Product truth

> Inferred from the code and copy (no user interview). Checked against the portfolio card claims review
> (`portfolio-site-web/docs/audits/CARD-CLAIMS-REVIEW-2026-10.md`, row `seo-analyzer`) on 2026-10-23.

## What it is

A client-only page that runs eight basic checks on HTML you paste in: title present, title length 30–60, meta description of 50+ characters, an h1, an h1 of 3+ words (10+ characters, not a placeholder), alt on every image, descriptive alt text where alt is present (an empty alt is accepted as decorative; 1–2 characters or a generic word like "image" fails; a missing alt fails the alt check), at least one link. Each failing check shows a fix tip. It never fetches or crawls a URL; the URL field is a label.

Since 2026-12-23 there is also **Store check** at `/store-check`: a Thai page for shop owners. It fetches the one public page they name and says what to fix first.

Since 2026-12-25 there is **LINE bot check** at `/line-check`: a Thai calculator for LINE's new Reply API prices (from 1 February 2027).
It is the free first step towards the LINE bot care service, and tests whether bot owners want help with the change.

**Answer bot demo** at `/bot-demo` lets a shop owner try what the paid answer bot job delivers before they buy. The shop is made up and
says so. It matches questions to approved answers with no AI model, and has no contact link, so it can be sent inside a marketplace chat.

**Profit per order** at `/profit-check` shows a marketplace seller the money left on one order, averaged over returns, and the largest cost.

## Who it is for

A portfolio visitor who wants a quick sanity check of a page snapshot; and, for Store check, the owner of a Thai online shop with its own website who does not know what to fix first. It is the free first step towards the paid SEO work.

## What works today

1. Paste HTML; the score (share of passed checks) and each check update as you type. The built-in sample scores 75 (two real weaknesses), not 100.
2. Attributes are read in any order and quote style (an apostrophe inside a double-quoted description is kept), an h1 counts even when its text is inside nested elements, and only a real `alt` attribute counts as alt text.
3. Copy the report as text, or reset the sample.
4. Store check can go on to at most 4 more pages of the same shop that the first page links to, on the visitor's press. Each page is its own check and counts towards the same limit of 10 a minute; a page is opened only inside the shop and where robots.txt allows it, checked again at every redirect; links to a cart, sign-in or file are left out. It lists the score of each page and what fails on more than one.
5. `/api/mcp` answers JSON-RPC with `analyze_html` (the same checks on HTML in the request, up to 200,000 characters) and `get_sample`; there is no crawl tool, and unknown tools and methods get JSON-RPC errors.
6. Front-end and server errors go to Sentry (no tracing; user and request fields are removed, free text is not searched) when `NEXT_PUBLIC_SENTRY_DSN` is set.

## What does not work (and must not be claimed)

- The paste page: no fetching of any URL. Store check: no Core Web Vitals, and its speed figure is one response time from our server.
- Store check reads the HTML the server sends. Prices, reviews, buttons or tags added later by script can be reported as not found.
- "Readable by AI" means the crawlers are not shut out and the text is in the HTML; it does not show whether an AI mentions the shop.
- LINE bot check: an estimate from the visitor's own figures. It does not connect to a LINE account, it does not say a bot will stop working, and it is not from or approved by LINE.
- Profit per order: an estimate from the visitor's own figures. It knows no marketplace's rates, assumes that returned goods can be sold again and the charge is given back, leaves out tax and fixed costs, and is not tax or accounting advice.
- No portfolio-wide automated audits (removed from the portfolio card in the 2026-10 review).
- The paste checks are regex-level string parsing of a snapshot, not a browser DOM: script-built content is invisible to them.
- No ranking prediction, history or saved reports.

## Known limits

- Copy report state is shared between presses: a timer from an earlier successful copy can hide the manual-copy box
  of a later failed one, and a pending copy can bring that box back after Reset sample.
- A very long `<title>` or `<h1>` in the pasted HTML is shown in full in its check row, with no line clamp, so one
  row can take several phone screens (the copied report keeps the full text either way).
- The Page URL input uses the shell's 15px input size, so Safari on iPhone zooms the page when it is tapped.

## Live URL and deploy state

- Live: https://seo-analyzer.bookchaowalit.com (HTTP 200 on 2026-11-16, Dashboard shell).
- The Vercel project `bookchaowalit-seo-analyzer-frontend` is Git-linked to this repository (production branch `main`), so a push to `main` starts a production deploy (production updates once the build succeeds) (verified 2026-11-28 via the Vercel API). Production was at commit 0c609ef (main HEAD, deployed via Vercel Git) on that date.
- `NEXT_PUBLIC_SENTRY_DSN` is set on the Vercel project (Sentry project `marketing-seo-analyzer-web`, org `personal-yu0`).

## Boundaries

- LINE bot check sends nothing out of the browser.
- Profit per order neither sends nor stores what is typed.
- Browser-only apart from two stateless routes: `/api/mcp`, which analyses only the HTML sent to it, and `/api/store-check`, which fetches the page asked for (public addresses only) and stores nothing.
- A slow earlier Copy result can briefly replace the status of a newer Copy.
