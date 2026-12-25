// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import StoreCheck from "@/app/(th)/store-check/page";
import { isAllowed, parseRobots } from "@/lib/robots";
import { formatSite, pageName, pickPages, repeatedProblems } from "@/lib/site-pages";
import type { StoreReport } from "@/lib/store-check";
import { sampleReport } from "@/lib/store-sample";

vi.mock("@/lib/robots", async (real) => {
  const rules = await real<typeof import("@/lib/robots")>();
  return { ...rules, isAllowed: vi.fn(rules.isAllowed) };
});

const OPEN = parseRobots("");
const pick = (hrefs: string[], from = "https://shop.test/", robots: Parameters<typeof pickPages>[2] = OPEN) => pickPages(hrefs.map((href) => ({ href })), from, robots);

describe("pages to check next", () => {
  it("takes one page of each kind before a second of any, and four at most", () => {
    expect(pick(["/blog/a", "/product/1", "/product/2", "/product/3", "/shop", "/contact", "/shipping"])).toEqual(
      ["/product/1", "/shop", "/contact", "/shipping"].map((path) => `https://shop.test${path}`),
    );
    expect(pick(["/blog/a", "/product/1", "/product/2"])).toEqual(["/product/1", "/blog/a", "/product/2"].map((path) => `https://shop.test${path}`));
  });
  it("reads Thai addresses", () => {
    expect(pick(["/ข่าว", "/สินค้า/แก้ว", "/ติดต่อเรา"]).map(pageName)).toEqual(["/สินค้า/แก้ว", "/ติดต่อเรา", "/ข่าว"]);
  });
  it("leaves out the page itself, repeats, other sites and links that open nothing", () => {
    expect(pick(["", "#top", "/", "/index.html", "https://shop.test/?", "/a", "/a/", "/a#x", "https://other.test/b", "http://shop.test/c", "https://me:pw@shop.test/d", "tel:021234567", "javascript:void(0)", "http://[", "/%"])).toEqual(["https://shop.test/a", "https://shop.test/%"]);
  });
  it.each(["/cart", "/checkout/step", "/login", "/log-out", "/my-account/", "/wp-admin/x", "/wp-login.php", "/search", "/list.pdf", "/a.JPG", "/?add-to-cart=5", "/p?action=delete", "/x?session_id=1"])("never opens %s", (href) => {
    expect(pick([href])).toEqual([]);
  });
  it("keeps shops whose pages differ only after the question mark", () => {
    expect(pick(["/view.php?product_id=1", "/view.php?product_id=2"])).toHaveLength(2);
  });
  it("obeys robots.txt, for everyone and for our own name, and offers nothing when it cannot be read", () => {
    expect(pick(["/a", "/b"], undefined, parseRobots("User-agent: *\nDisallow: /a"))).toEqual(["https://shop.test/b"]);
    expect(pick(["/a"], undefined, parseRobots("User-agent: StoreCheck\nDisallow: /"))).toEqual([]);
    expect(pick(["/a"], undefined, null)).toEqual([]);
    expect(pick(["/product/1", "/product/2"], undefined, parseRobots("User-agent: *\nDisallow: /product/1"))).toEqual(["https://shop.test/product/2"]);
  });
  it("holds only so many links against a huge robots.txt", () => {
    vi.mocked(isAllowed).mockClear();
    expect(pick(Array.from({ length: 5000 }, (_, index) => `/x${index}`), undefined, parseRobots("User-agent: *\nDisallow: /x"))).toEqual([]);
    expect(vi.mocked(isAllowed).mock.calls.length).toBe(50);
  });
});

const report = (url: string, score: number, more: string[] = []): StoreReport => ({ ...sampleReport(), url, score, more });

describe("problems on several pages", () => {
  it("counts pages, leaves out what one page has, and puts the most common first", () => {
    const first = report("https://shop.test/", 50);
    const fixed = { ...first, items: first.items.map((item) => (item.id === "description" ? { ...item, state: "pass" as const } : item)) };
    const only = { ...first, items: first.items.map((item) => ({ ...item, state: item.id === "description" ? ("fail" as const) : ("pass" as const) })) };
    const found = repeatedProblems([first, fixed]);
    expect(found.every(({ pages }) => pages === 2)).toBe(true);
    expect(found.map(({ item }) => item.id)).not.toContain("description");
    expect(repeatedProblems([first, fixed, only]).at(-1)?.item.id).toBeDefined();
    expect(repeatedProblems([first, first, only])[0]).toMatchObject({ pages: 3, item: { id: "description" } });
    expect(repeatedProblems([only])).toEqual([]);
  });
  it("names the first page, and copies each page's score or the reason there is none", () => {
    expect(pageName("https://shop.test/")).toBe("หน้าแรก");
    const text = formatSite(report("https://shop.test/", 50), [{ url: "https://shop.test/a", report: report("https://shop.test/a", 61) }, { url: "https://shop.test/b", error: "ไม่พบหน้านี้" }]);
    expect(text).toContain("- /a: 61/100");
    expect(text).toContain("- /b: ไม่พบหน้านี้");
    expect(text).toContain("2 จาก 2 หน้า");
  });
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("store check page: more pages", () => {
  let root: Root;
  let host: HTMLDivElement;
  const button = (text: string) => [...host.querySelectorAll("button")].find((item) => item.textContent?.trim() === text);
  const press = (el: Element) => act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(<StoreCheck />));
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); localStorage.clear(); });
  const check = async (url: string) => {
    const input = host.querySelector("input")!;
    act(() => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, url); input.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  };

  it("checks the other pages only when asked, one request each, and shows scores, failures and what repeats", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_: string, init: { body: string }) => {
      const { url } = JSON.parse(init.body) as { url: string };
      asked.push(url);
      return { json: async () => (url.endsWith("/gone") ? { error: "ไม่พบหน้านี้ (404)" } : { report: report(url === "shop.test" ? "https://shop.test/" : url, 40, url === "shop.test" ? ["https://shop.test/shop", "https://shop.test/gone"] : []) }) };
    }));
    await check("shop.test");
    expect(asked).toEqual(["shop.test"]);
    await press(button("ตรวจอีก 2 หน้า")!);
    expect(asked).toEqual(["shop.test", "https://shop.test/shop", "https://shop.test/gone"]);
    const panel = host.querySelector('[aria-labelledby="more-heading"]')!;
    expect(panel.textContent).toContain("40 / 100");
    expect(panel.textContent).toContain("ไม่พบหน้านี้ (404)");
    expect(panel.textContent).toContain("เจอ 2 จาก 2 หน้า");
    expect(document.activeElement?.id).toBe("more-heading");
    expect(button("ตรวจอีก 2 หน้า")).toBeUndefined();
    // Trying again asks only for the page that gave no result.
    await press(button("ลองหน้าที่ไม่มีคะแนนอีกครั้ง (1)")!);
    expect(asked.slice(3)).toEqual(["https://shop.test/gone"]);
    expect(panel.textContent).toContain("40 / 100");
    const writeText = vi.fn(async (text: string) => void text);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await press(button("คัดลอกผลตรวจ")!);
    expect(writeText.mock.calls[0][0]).toContain("หน้าอื่นในเว็บเดียวกัน (2 หน้า)");
    // Another shop starts afresh.
    await check("https://other.test/");
    expect(host.querySelector('[aria-labelledby="more-heading"]')).toBeNull();
    await press(button("คัดลอกผลตรวจ")!);
    expect(writeText.mock.calls[1][0]).not.toContain("หน้าอื่นในเว็บเดียวกัน");
  });
  it("offers nothing for the sample, whose shop does not exist", async () => {
    await press(button("ดูตัวอย่างผลตรวจเต็ม")!);
    expect(host.querySelector('[aria-labelledby="more-heading"]')).toBeNull();
  });
});
