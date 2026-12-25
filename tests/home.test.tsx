// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/(en)/page";
import { SAMPLE } from "@/lib/seo";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === text) as HTMLButtonElement;
const press = async (el: Element) => { await act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); };
const stats = () => [...host.querySelectorAll(".ds-stat")].map((tile) => tile.textContent);
const textarea = () => host.querySelector("textarea:not([readonly])") as HTMLTextAreaElement;
// React listens for the native input event; set the value through the prototype setter so it notices.
function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<Home />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("SEO check page", () => {
  it("opens on the sample with a full score and every check passing", () => {
    expect(host.querySelector("h1")?.textContent).toBe("On-page SEO");
    expect(stats()).toEqual(["Score75/ 100Needs attention, sample HTML", "Checks passed6 / 82 to fix", `Snapshot${SAMPLE.length}charsupdates as you type`]);
    // The opening score is from demo HTML, so the head and the result both say so.
    expect([...host.querySelectorAll(".ds-head .ds-pill")].map((pill) => pill.textContent)).toEqual(["No crawl", "Sample data"]);
    expect(host.querySelector("#checks-heading + p")?.textContent).toBe("75 out of 100 · from the sample HTML");
    // The sample has two real weaknesses, each shown with its fix.
    const failed = [...host.querySelectorAll(".ds-row")].filter((row) => row.querySelector(".ds-pill")?.textContent === "Fail");
    expect(failed.map((row) => row.querySelector(".ds-row-name")?.textContent)).toEqual(["Meta description", "Image alt is descriptive"]);
    expect(failed[1].textContent).toContain("Fix: Describe what each image shows");
    expect(host.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("75 out of 100");
    expect(host.textContent).toContain("Nothing is sent to the URL");
  });

  it("rescores as you type and names the failing checks in words", () => {
    type(textarea(), "<h1>Only a heading</h1>");
    expect(stats()[0]).toBe("Score33/ 100Incomplete signal");
    expect([...host.querySelectorAll(".ds-head .ds-pill")].map((pill) => pill.textContent)).toEqual(["No crawl"]);
    expect(host.querySelector("#checks-heading + p")?.textContent).toBe("33 out of 100");
    expect(stats()[1]).toBe("Checks passed2 / 64 to fix, 2 not applicable");
    const images = [...host.querySelectorAll(".ds-row")].find((row) => row.querySelector(".ds-row-name")?.textContent === "Images have alt");
    expect(images?.querySelector(".ds-row-detail")?.textContent).toBe("no images");
    expect(images?.querySelector(".ds-pill")?.textContent).toBe("N/A");
    const fails = [...host.querySelectorAll(".ds-row")].filter((row) => row.querySelector(".ds-pill")?.textContent === "Fail").map((row) => row.querySelector(".ds-row-name")?.textContent);
    expect(fails).toEqual(["Title present", "Title length 30–60", "Meta description", "Has links"]);
    expect(host.querySelector("#checks-heading")?.textContent).toBe("Incomplete signal");
  });

  it("copies the report with the URL label, then shows it was copied", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    type(host.querySelector("input") as HTMLInputElement, "https://example.com");
    await press(button("Copy report"));
    // The HTML is still the sample, so the copied text says the score is not for example.com.
    expect(writeText.mock.calls[0][0]).toMatch(/^https:\/\/example\.com\nSEO snapshot score: 75\/100 \(scored on the built-in sample HTML, not on this URL\)\nPASS Title present/);
    expect(button("Copied")).toBeTruthy();
    expect(host.querySelector('[role="status"]')?.textContent).toBe("Report copied.");
    act(() => { vi.advanceTimersByTime(1500); });
    expect(button("Copy report")).toBeTruthy();
  });

  it("says so when the clipboard refuses, and reset brings the sample back", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }, configurable: true });
    type(textarea(), "<p>Draft</p>");
    await press(button("Copy report"));
    expect(host.querySelector('[role="status"]')?.textContent).toContain("Copy failed");
    // The report falls back to a read-only box so it can still be copied by hand.
    const fallback = host.querySelector("textarea[readonly]") as HTMLTextAreaElement;
    expect(fallback.closest("label")?.textContent).toContain("Select the report and copy it by hand");
    expect(fallback.value).toMatch(/^https:\/\/bookchaowalit\.com\nSEO snapshot score: /);
    const select = vi.spyOn(fallback, "select");
    act(() => { fallback.dispatchEvent(new FocusEvent("focusin", { bubbles: true })); fallback.focus(); });
    expect(select).toHaveBeenCalled();
    await press(button("Reset sample"));
    expect(document.activeElement).toBe(host.querySelector("input"));
    expect(textarea().value).toBe(SAMPLE);
    expect((host.querySelector("input") as HTMLInputElement).value).toBe("https://bookchaowalit.com");
    expect(host.querySelector(".ds-head")?.textContent).toContain("Sample data");
    expect(host.querySelector('[role="status"]')?.textContent).toBe("");
    expect(host.querySelector("textarea[readonly]")).toBeNull();
  });

  it("puts the snapshot form before the results (phones read the paste box first) and labels the URL as report-only", () => {
    const panels = [...host.querySelectorAll(".ds-grid > .ds-panel")].map((panel) => panel.getAttribute("aria-labelledby"));
    expect(panels).toEqual(["source-heading", "checks-heading"]);
    expect(host.querySelector(".ds-grid")?.classList.contains("ds-grid-narrow-first")).toBe(true);
    expect((host.querySelector("input") as HTMLInputElement).closest("label")?.textContent).toBe("Page URL (for the report only)");
  });

  it("offers a View results link right after the HTML box that lands on the results heading", () => {
    for (const value of [SAMPLE, ""]) {
      type(textarea(), value);
      const link = textarea().closest("label")?.nextElementSibling as HTMLAnchorElement;
      expect(link.tagName).toBe("A");
      expect(link.textContent).toBe("View results");
      expect(link.getAttribute("href")).toBe("#checks-heading");
      expect(host.querySelector("#checks-heading")?.getAttribute("tabindex")).toBe("-1");
    }
  });

  it("shows an empty state instead of a score when the HTML box is empty or only spaces", () => {
    for (const value of ["", "   \n\t "]) {
      type(textarea(), value);
      expect(stats().slice(0, 2)).toEqual(["Score—paste HTML to score", "Checks passed—nothing checked yet"]);
      expect(host.querySelector('.ds-callout[role="status"]')?.textContent).toContain("Paste a page's HTML to check it");
      expect(host.querySelector('[role="img"]')).toBeNull();
      expect(host.querySelector(".ds-meter")).toBeNull();
      expect(host.querySelectorAll(".ds-row")).toHaveLength(0);
      expect(button("Copy report")).toBeUndefined();
    }
    type(textarea(), SAMPLE);
    expect(stats()[0]).toBe("Score75/ 100Needs attention, sample HTML");
  });
});
