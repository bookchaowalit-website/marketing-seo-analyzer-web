// The other pages of a shop worth checking after the first one, and what goes wrong on more than one of them.
import { isAllowed, type Robots } from "@/lib/robots";
import type { Item, StoreReport } from "@/lib/store-check";

export const MAX_MORE = 4;
/** Both the page and its robots.txt come from a stranger: at most this many links are held against the rules. */
const MAX_LOOKS = 50;
/** The name our own crawler answers to in robots.txt; see USER_AGENT in safe-fetch. */
const CRAWLER = "StoreCheck";

/** Files, and pages that are a step or a tool rather than something to read. Opening a link must never change anything. */
const NOT_A_PAGE = /\.(?:pdf|jpe?g|png|gif|webp|avif|svg|ico|zip|rar|docx?|xlsx?|pptx?|csv|mp[34]|mov|xml|json|txt|css|js)$/i;
const NOT_TO_OPEN = /(?:^|[/_.-])(?:cart|basket|checkout|payment|log-?in|log-?out|sign-?in|sign-?out|sign-?up|register|account|my-account|member|wishlist|compare|admin|wp-admin|wp-login|wp-json|cdn-cgi|feed|search|api|unsubscribe|delete|remove)(?:$|[/_.-])/i;
const ACTION = /add|cart|action|remove|delete|log-?out|token|key|session|sid|search|sort|filter|replytocom/i;
const MAX_ADDRESS = 500;

/** One page of each kind tells more than four products: a product, a list of products, how to reach the shop, its terms. */
const KINDS = [
  /\/(?:products?|items?|p|goods|สินค้า)\/[^/]+/i,
  /\/(?:shop|store|products?|collections?|categor(?:y|ies)|product-category|catalog|menu|สินค้า|หมวดหมู่|ร้านค้า)(?:\/|$)/i,
  /(?:contact|about|ติดต่อ|เกี่ยวกับ)/i,
  /(?:shipping|delivery|returns?|refund|polic(?:y|ies)|terms|faq|จัดส่ง|คืนสินค้า|นโยบาย|คำถาม)/i,
];

const readable = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text; // a stray "%"
  }
};

/** For picking only: "/" and "/index.html" are nearly always one page, and so are "/shop" and "/shop/". */
const sameAs = (url: URL) => {
  const path = url.pathname.replace(/\/(?:index|default)\.(?:html?|php|aspx?)$/i, "/");
  return (path.endsWith("/") ? path.slice(0, -1) : path) + url.search;
};

/** A question mark can carry a step too: "?add-to-cart=5", or "?route=account/logout". */
const isStep = (url: URL) => NOT_TO_OPEN.test(readable(url.pathname)) || [...url.searchParams].some(([key, value]) => ACTION.test(key) || NOT_TO_OPEN.test(value));

const isPage = (url: URL) => !NOT_A_PAGE.test(readable(url.pathname)) && !isStep(url);

/** May we open this page of our own accord? Asked again for every redirect, which can lead to a cart or a sign-in page. */
export const mayRead = (url: URL, robots: Robots | null) => robots !== null && !robots.partial && isPage(url) && isAllowed(robots, CRAWLER, url.pathname + url.search);

/** Nothing is offered when robots.txt could not be read: these pages are our pick, not a link that the visitor typed. */
export function pickPages(anchors: { href: string; download?: true }[], from: string, robots: Robots | null, baseHref?: string): string[] {
  if (!robots || robots.partial) return [];
  const page = new URL(from);
  const base = baseHref && URL.canParse(baseHref, page) ? new URL(baseHref, page) : page;
  const seen = new Set([sameAs(page)]);
  const found: { url: string; rule: string; kind: number }[] = [];
  for (const { href, download } of anchors.slice(0, 2000)) {
    if (!href || download || href.length > MAX_ADDRESS || !URL.canParse(href, base)) continue;
    const link = new URL(href, base);
    link.hash = "";
    if (link.href.length > MAX_ADDRESS * 3) continue; // Thai letters grow when written as %XX
    const path = readable(link.pathname);
    if (link.origin !== page.origin || link.username || link.password || seen.has(sameAs(link))) continue;
    if (!isPage(link)) continue;
    seen.add(sameAs(link));
    found.push({ url: link.href, rule: link.pathname + link.search, kind: KINDS.findIndex((kind) => kind.test(path)) }); // the first kind that fits is the page's only one
  }
  const looked = new Map<string, boolean>();
  const open = ({ url, rule }: { url: string; rule: string }) => {
    if (!looked.has(url)) looked.set(url, looked.size < MAX_LOOKS && isAllowed(robots, CRAWLER, rule));
    return looked.get(url)!;
  };
  const picked = KINDS.flatMap((_, index) => found.find((page) => page.kind === index && open(page)) ?? []);
  for (const page of found) {
    if (picked.length >= MAX_MORE) break;
    if (!picked.includes(page) && open(page)) picked.push(page);
  }
  return picked.map(({ url }) => url);
}

/** The part of the address that tells the pages of one shop apart. The shop chose it, so what would break the line, or turn its direction, stays as %XX. */
export function pageName(url: string): string {
  const { pathname, search } = new URL(url);
  return pathname === "/" && !search ? "หน้าแรก" : readable(pathname + search).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, encodeURIComponent);
}

export type Repeated = { item: Item; pages: number };

/** Only a page read to its end can say that something is missing. */
export const wholePages = (reports: StoreReport[]) => reports.filter(({ truncated }) => !truncated);

/** What fails on two pages or more, most pages first and then the heaviest: often one fix in the shop's template. */
export function repeatedProblems(reports: StoreReport[]): Repeated[] {
  const found = new Map<string, Repeated>();
  for (const report of wholePages(reports)) for (const item of report.items) {
    if (item.state !== "fail" && item.state !== "warn") continue;
    const entry = found.get(item.id);
    if (entry) entry.pages += 1;
    else found.set(item.id, { item, pages: 1 });
  }
  return [...found.values()].filter(({ pages }) => pages > 1).sort((a, b) => b.pages - a.pages || b.item.weight - a.item.weight);
}

/** `url` is the link that was asked for; the report names the page it led to. */
export type PageResult = { url: string; report?: StoreReport; error?: string; /** Led to a page that was already checked. */ same?: true };

const withoutHash = (url: string) => url.split("#")[0];

/** Counts a page that several links lead to once. */
export function eachOnce(first: StoreReport, results: PageResult[]): PageResult[] {
  const seen = new Set([withoutHash(first.url)]);
  return results.map((result) => {
    if (!result.report) return result;
    const page = withoutHash(result.report.url);
    if (seen.has(page)) return { url: result.url, same: true };
    seen.add(page);
    return result;
  });
}

export const SAME_PAGE = "ลิงก์นี้พาไปหน้าที่ตรวจแล้ว";

/** Added under the first page's report when it is copied. */
export function formatSite(first: StoreReport, more: PageResult[]): string {
  const checked = [first, ...more.flatMap(({ report }) => report ?? [])];
  const repeated = repeatedProblems(checked);
  return [
    "",
    "",
    `หน้าอื่นในเว็บเดียวกัน (${more.length} หน้า)`,
    ...more.map(({ url, report, error }) => `- ${pageName(report?.url ?? url)}: ${report ? `${report.score}/100${report.truncated ? " (ตรวจเฉพาะ 2 MB แรก)" : ""}` : (error ?? SAME_PAGE)}`),
    ...(repeated.length ? ["", "เรื่องที่เจอซ้ำหลายหน้า", ...repeated.map(({ item, pages }) => `- ${item.name} (${pages} จาก ${wholePages(checked).length} หน้า)\n  วิธีแก้: ${item.fix}`)] : []),
  ].join("\n");
}
