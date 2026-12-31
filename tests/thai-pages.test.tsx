// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { metadata as english } from "@/app/(en)/layout";
import EnglishLayout from "@/app/(en)/layout";
import ThaiLayout from "@/app/(th)/layout";
import { metadata as line } from "@/app/(th)/line-check/layout";
import NotFound from "@/app/global-not-found";
import { metadata as store } from "@/app/(th)/store-check/layout";
import { serviceLink } from "@/lib/site";
import { compareScore, forgetScores, remember } from "@/lib/store-history";
import { sampleReport } from "@/lib/store-sample";

describe("language and address of each page", () => {
  it("says the language on <html>, where search engines and screen readers read it", () => {
    expect(renderToStaticMarkup(<ThaiLayout>x</ThaiLayout>)).toMatch(/^<html lang="th"/);
    expect(renderToStaticMarkup(<EnglishLayout>x</EnglishLayout>)).toMatch(/^<html lang="en"/);
  });
  it("names one address per page", () => {
    expect([english, store, line].map((page) => page.alternates?.canonical)).toEqual(["/", "/store-check", "/line-check"]);
  });
  it("gives each Thai tool its own share picture, which exists", () => {
    for (const [page, file] of [[store, "og-store-check.png"], [line, "og-line-check.png"]] as const) {
      expect(page.openGraph).toMatchObject({ locale: "th_TH", images: [{ url: `/${file}`, width: 1200, height: 630 }] });
      const png = readFileSync(join("public", file));
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    }
  });
  it("sends a lost visitor to the three tools, in Thai", () => {
    const html = renderToStaticMarkup(<NotFound />);
    expect(html).toMatch(/^<html lang="th"/);
    expect(html).toContain("ไม่พบหน้านี้");
    for (const path of ["/store-check", "/line-check", "/"]) expect(html).toContain(`href="${path}"`);
    expect(html).not.toMatch(/More projects|Source<|Page not found/);
  });
  it("tells the service page which tool sent the visitor, and nothing else", () => {
    const link = new URL(serviceLink("store-check", "seo"));
    expect([link.pathname, link.hash, [...link.searchParams.keys()]]).toEqual(["/th/services", "#seo", ["utm_source", "utm_medium"]]);
  });
});

describe("past scores", () => {
  beforeEach(() => localStorage.clear());
  const at = (score: number, url = "https://shop.example/") => ({ ...sampleReport(), url, score });
  it("compares with the last check of the same page only", () => {
    expect(compareScore(remember(at(50), new Date("2026-12-01T03:00:00Z")), 50)).toBe("");
    remember(at(90, "https://other.example/"));
    expect(compareScore(remember(at(62), new Date("2026-12-20T03:00:00Z")), 62)).toBe("ตรวจครั้งก่อน 1 ธ.ค. 2569 ได้ 50 คะแนน ครั้งนี้ดีขึ้น 12");
    expect(compareScore(remember(at(60)), 60)).toContain("ลดลง 2");
    // An empty "?" at the end is the same page.
    expect(remember(at(60, `${at(60).url}?`)).length).toBeGreaterThan(0);
    // A "?" inside a question belongs to it.
    remember(at(70, "https://shop.example/s?q=boots?"));
    expect(remember(at(70, "https://shop.example/s?q=boots"))).toEqual([]);
    expect(compareScore(remember(at(60)), 60)).toContain("เท่าเดิม");
  });
  it("counts one page once, whichever part of it the link points at", () => {
    remember(at(50, "https://shop.example/p#reviews"));
    expect(remember(at(60, "https://shop.example/p"))).toHaveLength(1);
  });
  it("keeps a bounded list and can forget it", () => {
    for (let i = 0; i < 30; i += 1) { remember(at(i)); remember(at(i, `https://shop${i}.example/`)); }
    const kept = JSON.parse(localStorage.getItem("store-check-history")!) as Record<string, unknown[]>;
    expect(Object.keys(kept)).toHaveLength(20);
    expect(kept["https://shop.example/"]).toHaveLength(12);
    forgetScores();
    expect(remember(at(1))).toEqual([]);
  });
  it("still checks when the kept text is broken or storage is refused", () => {
    for (const text of ["not json", "[]", '{"https://shop.example/":[{"at":"x","score":1},null]}', '{"https://shop.example/":5}']) {
      localStorage.setItem("store-check-history", text);
      expect(remember(at(1))).toEqual([]);
    }
    const refuse = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("refused"); });
    expect(() => remember(at(2))).not.toThrow();
    refuse.mockRestore();
  });
});
