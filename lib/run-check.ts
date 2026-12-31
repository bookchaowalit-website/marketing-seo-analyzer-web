import { parseRobots, type Robots } from "@/lib/robots";
import { PUBLIC_ONLY, SafeFetchError, parseTarget, safeFetch, type Policy } from "@/lib/safe-fetch";
import { mayRead } from "@/lib/site-pages";
import { checkStore, type PageInput, type StoreReport } from "@/lib/store-check";

export type CheckProblem = "bad-url" | "unreachable" | "timeout" | "refused" | "not-found" | "not-html" | "off-limits";

export class CheckError extends Error {
  constructor(readonly problem: CheckProblem) {
    super(problem);
  }
}

const MAX_PAGE = 2_000_000;
const MAX_ROBOTS = 500_000;

/** Pages that stand in front of the real one ("Just a moment...") must not be scored as the shop. */
const CHALLENGE = /<title>\s*(?:just a moment|attention required|access denied|verifying you are human)/i;

async function readRobots(origin: string, signal: AbortSignal, policy: Policy): Promise<Robots | null> {
  try {
    const file = await safeFetch(new URL("/robots.txt", origin), { signal, maxBytes: MAX_ROBOTS, policy });
    if (CHALLENGE.test(file.body.slice(0, 5000))) return null;
    // A site that answers every address with its own page has no robots.txt.
    if (file.status === 200) return { ...parseRobots(/^\s*<(?:!doctype|html)/i.test(file.body) ? "" : file.body), ...(file.truncated && { partial: true }) };
    // No file means no limits (RFC 9309); a server error means we do not know.
    return file.status >= 400 && file.status < 500 && file.status !== 429 && file.status !== 403 ? parseRobots("") : null;
  } catch {
    return null;
  }
}

async function findSitemap(origin: string, signal: AbortSignal, policy: Policy): Promise<PageInput["sitemap"]> {
  try {
    const file = await safeFetch(new URL("/sitemap.xml", origin), { signal, maxBytes: 100_000, policy });
    // A bot check answered instead of the file: we do not know, so the shop loses no points for it.
    if (CHALLENGE.test(file.body.slice(0, 5000))) return "unknown";
    if (file.status === 200) return /<(?:\w+:)?(?:urlset|sitemapindex)\b/i.test(file.body) ? "found" : "missing";
    return file.status === 404 || file.status === 410 ? "missing" : "unknown";
  } catch {
    return "unknown";
  }
}

/** `ourPick`: a page that we offered, not a link the visitor typed. It is opened only where robots.txt lets us, and never leaves the shop. */
export async function runCheck(input: string, { policy = PUBLIC_ONLY, timeoutMs = 15_000, ourPick = false }: { policy?: Policy; timeoutMs?: number; ourPick?: boolean } = {}): Promise<StoreReport> {
  const signal = AbortSignal.timeout(timeoutMs);
  let page;
  let rules: Robots | null = null;
  try {
    const target = parseTarget(input);
    if (ourPick) rules = await readRobots(target.origin, signal, policy);
    const mayOpen = ourPick ? (url: URL) => url.origin === target.origin && mayRead(url, rules) : undefined;
    page = await safeFetch(target, { signal, maxBytes: MAX_PAGE, policy, mayOpen });
  } catch (error) {
    const problem = error instanceof SafeFetchError ? error.problem : "unreachable";
    // A refused private address reads the same as a dead one, so the form cannot be used to map a network.
    throw new CheckError(problem === "bad-url" || problem === "timeout" || problem === "off-limits" ? problem : "unreachable");
  }
  if (page.status === 404 || page.status === 410) throw new CheckError("not-found");
  if (page.status !== 200 || CHALLENGE.test(page.body.slice(0, 5000))) throw new CheckError("refused");
  if (page.contentType ? !/html/i.test(page.contentType) : !/<html|<body|<title/i.test(page.body)) throw new CheckError("not-html");

  const origin = new URL(page.url).origin;
  const robots = rules ?? (await readRobots(origin, signal, policy));
  const sitemap = robots?.sitemaps.some((link) => /^https?:\/\//i.test(link) && URL.canParse(link)) ? "declared" : await findSitemap(origin, signal, policy);
  return checkStore({ url: page.url, html: page.body, xhtml: /^\s*application\/xhtml\+xml/i.test(page.contentType), bytes: page.bytes, truncated: page.truncated, ms: page.ms, xRobots: page.xRobots, robots, sitemap });
}
