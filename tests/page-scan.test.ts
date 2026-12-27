import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { scanPage, type PageScan } from "@/lib/page-scan";
import { FIXTURES } from "./page-scan-fixtures";

// The answers in page-scan.golden.json were recorded from the one-closure scanPage that came before the PageScanner
// class. Record them again only on purpose: PAGE_SCAN_WRITE=1 npx vitest run tests/page-scan.test.ts
const GOLDEN = fileURLToPath(new URL("./page-scan.golden.json", import.meta.url));
const seen = Object.fromEntries(FIXTURES.map((fixture) => [fixture.name, scanPage(fixture.html, fixture.xhtml)]));

describe("scanPage on fixed pages", () => {
  it("keeps every finding, its order and its text", () => {
    if (process.env.PAGE_SCAN_WRITE === "1") writeFileSync(GOLDEN, `${JSON.stringify(seen, null, 1)}\n`);
    expect(JSON.parse(JSON.stringify(seen))).toEqual(JSON.parse(readFileSync(GOLDEN, "utf8")));
  });

  it("uses at least 15 different pages, Thai ones among them", () => {
    expect(new Set(FIXTURES.map((fixture) => fixture.name)).size).toBe(FIXTURES.length);
    expect(FIXTURES.length).toBeGreaterThanOrEqual(15);
    expect(FIXTURES.filter((fixture) => /[฀-๿]/.test(fixture.html)).length).toBeGreaterThanOrEqual(2);
  });

  it("reaches every part of the answer between them", () => {
    const all = Object.values(seen);
    const some = (test: (scan: PageScan) => unknown) => expect(all.some((scan) => Boolean(test(scan)))).toBe(true);
    some((scan) => scan.title);
    some((scan) => scan.h1.length);
    some((scan) => scan.h2.length);
    some((scan) => scan.metas.length);
    some((scan) => scan.links.length);
    some((scan) => scan.images.total && scan.images.withAlt);
    some((scan) => scan.anchors.some((anchor) => anchor.download));
    some((scan) => scan.anchors.some((anchor) => anchor.href));
    some((scan) => scan.base);
    some((scan) => scan.buttons.length);
    some((scan) => scan.schemaTypes.length);
    some((scan) => scan.brokenSchema);
    some((scan) => scan.schemaPrice);
    some((scan) => scan.scripts);
    some((scan) => scan.code);
    some((scan) => scan.data);
    some((scan) => scan.loading);
    some((scan) => scan.saysReview);
    some((scan) => scan.text);
    some((scan) => !scan.loading);
    some((scan) => !scan.saysReview);
  });
});
