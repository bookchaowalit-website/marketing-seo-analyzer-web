// SEO inspection bench: basic checks over a pasted HTML snapshot. Pure string parsing, no fetch, no DOM.

/**
 * A check that does not apply (no images to check alt text on) is not a pass: it is left out of the score.
 * `tip` is the fix shown under a failing check (and in the copied report); each check counts equally, so a failing
 * check costs 1/N of the score where N is the number of applicable checks.
 */
export type Check = { name: string; ok: boolean; applicable: boolean; detail: string; tip?: string };
export type Report = { checks: Check[]; score: number };

/** True when the snapshot holds nothing to check (empty or only whitespace). */
export function isBlank(html: string): boolean {
  return html.trim() === "";
}

// A deliberately plain page with two real weaknesses (short meta description, generic image alt), so the first
// result is a non-perfect score with findings to act on. The score is checked in tests/seo.test.ts.
export const SAMPLE =
  '<title>Handmade Ceramic Mugs | Studio Bookchaowalit</title>\n<meta name="description" content="Handmade ceramic mugs, made to order.">\n<h1>Handmade ceramic mugs for everyday use</h1>\n<img src="/mug.jpg" alt="image">\n<a href="/shop">Shop mugs</a>';

const ATTRIBUTE = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

/** Words that say nothing about the page or picture (placeholder text, file-type words, lorem ipsum). */
const GENERIC = /^(hello|hi|test|untitled|title|image|img|photo|picture|pic|graphic|placeholder|dummy|spacer|sample|demo|todo|tbd|x|lorem ipsum.*)$/i;

/** Attributes of one start tag (names lower-cased); a bare attribute gets "". */
export function parseAttributes(tag: string): Record<string, string> {
  const inner = tag.replace(/^<\s*[a-z0-9-]+/i, "").replace(/\/?>$/, "");
  const attributes: Record<string, string> = {};
  for (const match of inner.matchAll(ATTRIBUTE)) {
    const name = match[1].toLowerCase();
    // As in a browser, the first of two equal attributes counts.
    if (!Object.hasOwn(attributes, name)) attributes[name] = match[2] ?? match[3] ?? match[4] ?? "";
  }
  return attributes;
}

function startTags(html: string, name: string): string[] {
  return html.match(new RegExp(`<${name}\\b[^>]*>`, "gi")) ?? [];
}

function textOf(fragment: string): string {
  return fragment.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

export function findTitle(html: string): string {
  return textOf(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
}

export function findDescription(html: string): string {
  for (const tag of startTags(html, "meta")) {
    const attributes = parseAttributes(tag);
    if (attributes.name?.toLowerCase() === "description") return (attributes.content ?? "").trim();
  }
  return "";
}

/** Text of the first h1, including text inside nested elements such as <span> or <em>. */
export function findH1(html: string): string {
  return textOf(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "");
}

export function countImages(html: string): { images: number; withAlt: number } {
  const tags = startTags(html, "img");
  return { images: tags.length, withAlt: tags.filter((tag) => "alt" in parseAttributes(tag)).length };
}

/**
 * Why a non-empty alt text does not describe its picture, or null when it does. An empty alt is never flagged: it is the
 * markup for a decorative image. A missing alt attribute is reported by "Images have alt", not here.
 */
export function altProblem(alt: string): string | null {
  return alt.length < 3 || GENERIC.test(alt) ? `alt "${alt}"` : null;
}

export function inspect(html: string): Report {
  const title = findTitle(html);
  const description = findDescription(html);
  const h1 = findH1(html);
  const h1Words = h1.split(" ").filter(Boolean).length;
  const { images, withAlt } = countImages(html);
  // Only images with alt text are judged here; a missing or empty alt is left to "Images have alt" and to decoration.
  const altTexts = startTags(html, "img").map((tag) => parseAttributes(tag).alt?.trim() ?? "").filter((alt) => alt !== "");
  const weakAlt = altTexts.map(altProblem).filter((problem): problem is string => problem !== null);
  const links = startTags(html, "a").length;
  const checks: Check[] = [
    { name: "Title present", ok: title.length > 0, applicable: true, detail: title || "missing", tip: "Add a <title> that names the page's topic." },
    { name: "Title length 30–60", ok: title.length >= 30 && title.length <= 60, applicable: true, detail: `${title.length} chars`, tip: "Write a title of 30–60 characters." },
    { name: "Meta description", ok: description.length >= 50, applicable: true, detail: `${description.length} chars`, tip: "Write a meta description of 50+ characters that says what the page offers." },
    { name: "H1 present", ok: Boolean(h1), applicable: true, detail: h1 || "missing", tip: "Add one <h1> that names the page." },
    h1
      ? { name: "H1 is descriptive", ok: h1Words >= 3 && h1.length >= 10 && !GENERIC.test(h1), applicable: true, detail: `${h1Words} ${h1Words === 1 ? "word" : "words"}, ${h1.length} chars`, tip: "Write an h1 of 3+ words (10+ characters) that says what the page is about, not a placeholder." }
      : { name: "H1 is descriptive", ok: true, applicable: false, detail: "no h1" }, // ok stays true for MCP callers that filter on !ok; the missing h1 is already a failed check above
    images === 0
      ? { name: "Images have alt", ok: true, applicable: false, detail: "no images" } // ok stays true so MCP callers using !ok do not flag it; applicable:false marks N/A
      : { name: "Images have alt", ok: withAlt === images, applicable: true, detail: `${withAlt}/${images}` },
    altTexts.length === 0
      ? { name: "Image alt is descriptive", ok: true, applicable: false, detail: images === 0 ? "no images" : "no alt text to judge" } // empty or missing alt only: nothing to judge here
      : { name: "Image alt is descriptive", ok: weakAlt.length === 0, applicable: true, detail: `${altTexts.length - weakAlt.length}/${altTexts.length} descriptive${weakAlt.length ? `: ${weakAlt.slice(0, 3).join(", ")}` : ""}`, tip: "Describe what each image shows in a few words; use alt=\"\" for purely decorative images." },
    { name: "Has links", ok: links > 0, applicable: true, detail: String(links), tip: "Add at least one link to another page." },
  ];
  const applicable = checks.filter((check) => check.applicable);
  return { checks, score: Math.round((applicable.filter((check) => check.ok).length / applicable.length) * 100) };
}

export function verdict(score: number): string {
  return score >= 80 ? "Healthy signal" : score >= 50 ? "Needs attention" : "Incomplete signal";
}

export function formatReport(label: string, report: Report, sample = false): string {
  const lines = report.checks.flatMap((check) => {
    const line = `${!check.applicable ? "N/A" : check.ok ? "PASS" : "FAIL"} ${check.name} — ${check.detail}`;
    return check.applicable && !check.ok && check.tip ? [line, `    Fix: ${check.tip}`] : [line];
  });
  // A copied report travels without the page's "Sample data" pill, so it says where the score came from itself.
  const source = sample ? " (scored on the built-in sample HTML, not on this URL)" : "";
  return `${label}\nSEO snapshot score: ${report.score}/100${source}\n${lines.join("\n")}`;
}
