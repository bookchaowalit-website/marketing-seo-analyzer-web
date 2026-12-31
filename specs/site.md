# Requirements and acceptance criteria: marketing-seo-analyzer-web

What this site must do, and how to see that it does. Taken on 2026-12-31 from `PRODUCT.md`, the code and the behaviour that the
tests already hold; it adds no new promise. A named test checks the main part of its criterion, not every word of it. What the site is, for whom and what it must not claim: `PRODUCT.md`. The answer bot demo at `/bot-demo` has tests of its own and no criterion here.

## Acceptance criteria

### AC-01 Check pasted HTML and copy the report

- **Given / when:** On `/` a visitor pastes HTML, empties the box, or presses "Copy report".
- **Then:** The score and the failing checks update as they type. An empty box, or only spaces, shows no score. The report can be copied, and when the browser refuses the clipboard it is shown in a box to copy by hand.
- **Checked by:**
  - `tests/home.test.tsx`: "rescores as you type and names the failing checks in words"
  - `tests/home.test.tsx`: "shows an empty state instead of a score when the HTML box is empty or only spaces"
  - `tests/home.test.tsx`: "copies the report with the URL label, then shows it was copied"
  - `tests/home.test.tsx`: "says so when the clipboard refuses, and reset brings the sample back"

### AC-02 Store check by link

- **Given / when:** On `/store-check` a visitor sends a shop link.
- **Then:** The score, or the reason there is none, is shown. An empty field asks for a link without calling the server. An empty answer object says the check failed; a request that fails, or an answer that cannot be read as a result, says it cannot connect. The sample is marked as not a real shop.
- **Checked by:**
  - `tests/store-check-page.test.tsx`: "sends the link and shows the result, or the reason there is none"
  - `tests/store-check-page.test.tsx`: "asks for a link before calling the server"
  - `tests/store-check-page.test.tsx`: "shows what the result looks like before the visitor types anything"

### AC-03 A page that cannot be scored

- **Given / when:** The page is missing, refuses the check, is a bot wall or is not HTML.
- **Then:** No score is given; the reason is named. A robots.txt or sitemap that answers with a server error or a known bot wall is not counted against the shop.
- **Checked by:**
  - `tests/safe-fetch.test.ts`: "explains pages it cannot score"
  - `tests/safe-fetch.test.ts`: "does not blame the shop for files it could not read"

### AC-04 Only public addresses, and a limit

- **Given / when:** Someone sends a private or unusual address, one that redirects to it, or many requests.
- **Then:** Private addresses, odd ports and addresses with a password are not opened, and every redirect is checked again. After 10 requests in a minute from one visitor the route answers 429. The count is kept in each server instance, so it slows abuse and is not a quota.
- **Checked by:**
  - `tests/safe-fetch.test.ts`: "refuses private targets, odd ports and credentials with the default policy"
  - `tests/safe-fetch.test.ts`: "refuses a name that resolves to a private address"
  - `tests/safe-fetch.test.ts`: "checks every redirect, not only the first link"
  - `tests/store-check.test.ts`: "answers in Thai for bad input, refused targets and too many tries"

### AC-05 Other pages of the shop

- **Given / when:** After a result the visitor asks to check the other pages.
- **Then:** Nothing more is fetched until the button is pressed; then each page is one request. A page chosen by the site is opened only inside the shop and where robots.txt allows it, on every redirect. Scores, failures and problems found on more than one page are listed.
- **Checked by:**
  - `tests/site-pages.test.tsx`: "checks the other pages only when asked, one request each, and shows scores, failures and what repeats"
  - `tests/site-pages.test.tsx`: "takes one page of each kind before a second of any, and four at most"
  - `tests/site-pages.test.tsx`: "never opens %s"
  - `tests/safe-fetch.test.ts`: "opens a page of our own pick only inside the shop and where robots.txt lets us, on every hop"

### AC-06 Past scores stay in the browser

- **Given / when:** The visitor checks the same page again, deletes the kept scores, or the browser refuses storage.
- **Then:** The new score is compared with the last one kept in this browser for the same address, ignoring a `#` part and an empty `?` at the end. Deleting removes them, the sample is never kept, and the check still works when storage is broken or refused.
- **Checked by:**
  - `tests/store-check-page.test.tsx`: "compares a second check with the first, forgets on request, and never keeps the sample"
  - `tests/thai-pages.test.tsx`: "keeps a bounded list and can forget it"
  - `tests/thai-pages.test.tsx`: "still checks when the kept text is broken or storage is refused"

### AC-07 LINE bot cost estimate

- **Given / when:** On `/line-check` a visitor enters their own figures.
- **Then:** The estimate follows the answers, stays marked as a sample until every sample figure is replaced, names the empty fields of a half-filled estimate and explains a number it cannot read. A blank monthly total gets only the general prompt.
- **Checked by:**
  - `tests/line-check-page.test.tsx`: "follows the visitor's own answers"
  - `tests/line-check-page.test.tsx`: "stays marked as a sample until every sample figure is replaced"
  - `tests/line-check-page.test.tsx`: "names the field that is still empty and links to LINE's registration"
  - `tests/line-check-page.test.tsx`: "explains a number it cannot read"
- **Not caught by a test:** that nothing typed leaves the browser. Look for a network call by hand in the review.

### AC-08 MCP endpoint

- **Given / when:** A client calls `/api/mcp`.
- **Then:** `analyze_html` runs the page's checks on the HTML in the request, up to 200,000 characters (UTF-16 code units, so an emoji counts as two). Missing or longer input, unknown tools and methods and broken JSON get JSON-RPC errors. There is no crawl tool.
- **Checked by:**
  - `tests/mcp.test.ts`: "analyze_html runs the page's checks on the given snapshot"
  - `tests/mcp.test.ts`: "rejects a missing or oversized html argument"
  - `tests/mcp.test.ts`: "rejects an unknown tool (there is no crawl) and unknown methods or bad JSON"

### AC-09 Unknown address

- **Given / when:** A visitor opens an address that does not exist.
- **Then:** The not-found page is in Thai and links to the three tools.
- **Checked by:**
  - `tests/thai-pages.test.tsx`: "sends a lost visitor to the three tools, in Thai"
- **Not caught by a test:** the 404 status of the built site. Check it by hand after a deploy.

### AC-10 Request and user fields are removed from error reports

- **Given / when:** The page or the server fails.
- **Then:** With no Sentry address, reporting is switched off. With one: User, request data, breadcrumbs and extra context are removed from each error, and query strings of addresses in its text are cut. Free text is not searched for personal data. The SDK's own session and delivery reports do not pass this filter. Errors raised inside the SDK itself skip it too. Local variables in exception stack frames are also removed.
- **Checked by:**
  - `tests/sentry.test.ts`: "Sentry stays disabled when no DSN is configured"
  - `tests/sentry.test.ts`: "scrubEvent drops request data, user, breadcrumbs and extra context"
  - `tests/sentry.test.ts`: "scrubEvent removes local variables from stack frames"

### AC-11 Query strings are cut from error reports

- **Given / when:** An error carries an address with a `?` or `#` part.
- **Then:** Addresses in the message and in stack file names lose their query. A word in free text that is only `?word` or `#word`, with no `=`, stays. A server error keeps the request method and route. Of the contexts only those about the platform (system, runtime, browser, device, app) are kept, unchanged.
- **Checked by:**
  - `tests/sentry.test.ts`: "drops the request path that captureRequestError adds and strips query strings"
  - `tests/sentry.test.ts`: "strips query strings from URLs in the exception message, frames and debug images"
  - `tests/sentry.test.ts`: "strips queries from the top-level message, logentry and fingerprint of a thrown string"
  - `tests/sentry.test.ts`: "strips a query glued to a bare word with no scheme or leading slash"

### AC-12 Focus follows the result

- **Given / when:** A visitor uses a keyboard or a screen reader.
- **Then:** Focus moves to the Store check result when it appears, and is not pulled back when the visitor has moved on while other pages were checked. After "Reset sample" on `/` focus returns to the URL field.
- **Checked by:**
  - `tests/store-check-page.test.tsx`: "shows the sample, marked as one, and moves focus to the result"
  - `tests/site-pages.test.tsx`: "does not pull the visitor away from what they went on to"
  - `tests/home.test.tsx`: "says so when the clipboard refuses, and reset brings the sample back"
- **Not caught by a test:** tabbing through each page with the keyboard only. Do it by hand before a release.

### AC-13 Profit per order

- **Given / when:** On `/profit-check` a visitor enters the sale amount, cost of goods, charge percent, ads, packing and shipping, and return rate.
- **Then:** The money left per order and the largest cost are shown, also for a zero sale, a loss and a return rate of 100%. The page opens empty, names the fields that are empty or cannot be read, and neither sends nor stores a figure. It says it is not tax or accounting advice.
- **Checked by:**
  - `tests/profit-check.test.ts`: "takes every cost off a normal order and names the largest"
  - `tests/profit-check.test.ts`: "loses only ads and shipping when every order comes back"
  - `tests/profit-check-page.test.tsx`: "handles a zero sale, a loss and every order coming back"
  - `tests/profit-check-page.test.tsx`: "names what is missing and what it cannot read"
  - `tests/profit-check-page.test.tsx`: "neither sends nor stores what is typed"

## Done when

1. `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass, and so does CI on the pull request.
2. Every criterion above still holds. A change of behaviour changes its criterion and its test in the same pull request.
3. After the merge the live address in `PRODUCT.md` answers 200 and shows the change.
