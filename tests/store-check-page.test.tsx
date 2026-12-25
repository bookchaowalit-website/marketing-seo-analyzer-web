// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import StoreCheck from "@/app/(th)/store-check/page";
import { sampleReport } from "@/lib/store-sample";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLDivElement;
const button = (text: string) => [...host.querySelectorAll("button")].find((item) => item.textContent?.trim() === text)!;
const press = (el: Element) => act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
const submit = () => act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
function type(value: string) {
  const input = host.querySelector("input")!;
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!;
  act(() => { setter.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
}
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<StoreCheck />));
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe("store check page", () => {
  it("shows the sample, marked as one, and moves focus to the result", async () => {
    await press(button("ดูตัวอย่างผลตรวจเต็ม"));
    expect(host.textContent).toContain("ร้านตัวอย่าง");
    expect(host.querySelectorAll(".sc-top li")).toHaveLength(3);
    expect(document.activeElement?.id).toBe("score-heading");
  });
  it("asks for a link before calling the server", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    await submit();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("ใส่ลิงก์ร้านก่อน");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("sends the link and shows the result, or the reason there is none", async () => {
    const answers = [{ report: { ...sampleReport(), top: [], truncated: true } }, { error: "เปิดเว็บนี้ไม่ได้" }, {}];
    const fetcher = vi.fn(async () => ({ json: async () => answers.shift() }));
    vi.stubGlobal("fetch", fetcher);
    type("myshop.com");
    await submit();
    expect(fetcher).toHaveBeenCalledWith("/api/store-check", expect.objectContaining({ body: '{"url":"myshop.com"}' }));
    expect(host.textContent).toContain("ไม่พบเรื่องที่ต้องแก้");
    expect(host.querySelector(".sc-result .ds-pill")?.textContent).not.toBe("ร้านตัวอย่าง");
    await submit();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("เปิดเว็บนี้ไม่ได้");
    expect(host.querySelector(".sc-result")).toBeNull();
    await submit();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("ตรวจไม่สำเร็จ");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    await submit();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("เชื่อมต่อไม่ได้");
  });
  it("shows what the result looks like before the visitor types anything", () => {
    expect(host.querySelector("#sample-heading")?.parentElement?.textContent).toContain("ไม่ใช่ร้านจริง");
    expect(host.querySelectorAll(".sc-top li")).toHaveLength(3);
  });
  it("compares a second check with the first, forgets on request, and never keeps the sample", async () => {
    localStorage.clear();
    const scores = [40, 55];
    vi.stubGlobal("fetch", vi.fn(async () => ({ json: async () => ({ report: { ...sampleReport(), url: "https://myshop.com/", score: scores.shift() } }) })));
    type("myshop.com");
    expect(button("ลบคะแนนที่จำไว้")).toBeUndefined();
    await submit();
    expect(host.querySelector(".sc-past")).toBeNull();
    expect(button("ลบคะแนนที่จำไว้")).toBeDefined(); // the first check is already kept, so it can already be deleted
    await submit();
    expect(host.querySelector(".sc-past")?.textContent).toContain("ดีขึ้น 15");
    await press(button("ลบคะแนนที่จำไว้"));
    expect(host.querySelector(".sc-past")).toBeNull();
    expect(localStorage.getItem("store-check-history")).toBeNull();
    expect(document.activeElement?.textContent).toBe("ลบคะแนนที่จำไว้แล้ว");
  });
  it("leads from the result to the service, its price and a person", async () => {
    await press(button("ดูตัวอย่างผลตรวจเต็ม"));
    expect(localStorage.getItem("store-check-history")).toBeNull();
    const links = [...host.querySelectorAll('[aria-labelledby="help-heading"] a')].map((link) => link.getAttribute("href"));
    expect(links).toEqual(["https://bookchaowalit.com/th/services?utm_source=store-check&utm_medium=result#seo", "https://bookchaowalit.com/th/contact"]);
    const print = vi.fn();
    vi.stubGlobal("print", print);
    await press(button("พิมพ์หรือบันทึก PDF"));
    expect(print).toHaveBeenCalled();
  });
  it("copies the report, or offers it to copy by hand", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await press(button("ดูตัวอย่างผลตรวจเต็ม"));
    await press(button("คัดลอกผลตรวจ"));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("คะแนน"));
    writeText.mockRejectedValueOnce(new Error("no"));
    await press(button("คัดลอกแล้ว"));
    expect(host.querySelector("textarea")?.value).toContain("คะแนน");
  });
});
