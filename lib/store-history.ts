import type { StoreReport } from "@/lib/store-check";

/** Past scores, kept in this browser only: a shop owner fixes something, checks again and sees whether it helped. */
export type PastScore = { at: string; score: number };
const KEY = "store-check-history";
const PER_PAGE = 12;
const PAGES = 20;

type History = Record<string, PastScore[]>;

function read(): History {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (!kept || typeof kept !== "object" || Array.isArray(kept)) return {};
    const good = (item: PastScore) => Number.isFinite(item?.score) && !Number.isNaN(Date.parse(item?.at));
    return Object.fromEntries(Object.entries(kept as History).map(([url, scores]) => [url, Array.isArray(scores) ? scores.filter(good) : []]));
  } catch {
    return {}; // nothing kept, or the browser refuses storage
  }
}

/** One page is one entry, whichever part of it the link points at. */
const pageOf = (url: string) => url.split("#")[0].replace(/^([^?]*)\?$/, "$1"); // an empty "?" is no question

export const hasScores = (): boolean => Object.keys(read()).length > 0;

/** The scores this page had before, oldest first; then keeps the new one. */
export function remember(report: StoreReport, now = new Date()): PastScore[] {
  const history = read();
  const page = pageOf(report.url);
  // An address kept with its empty "?" (before 2027) is found by what it means now.
  const before = Object.entries(history).filter(([url]) => pageOf(url) === page).flatMap(([, scores]) => scores).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const rest = Object.entries(history).filter(([url]) => pageOf(url) !== page).slice(-(PAGES - 1));
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...rest, [page, [...before, { at: now.toISOString(), score: report.score }].slice(-PER_PAGE)]])));
  } catch { /* full or refused: the check still works, only without a past */ }
  return before;
}

export function forgetScores(): void {
  try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ }
}

export function compareScore(before: PastScore[], score: number): string {
  const last = before.at(-1);
  if (!last) return "";
  const day = new Date(last.at).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
  const change = score - last.score;
  return `ตรวจครั้งก่อน ${day} ได้ ${last.score} คะแนน ครั้งนี้${change > 0 ? `ดีขึ้น ${change}` : change < 0 ? `ลดลง ${-change}` : "เท่าเดิม"}`;
}
