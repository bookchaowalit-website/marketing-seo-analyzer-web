// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LineCheck from "@/app/(th)/line-check/page";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLDivElement;
const button = (text: string) => [...host.querySelectorAll("button")].find((item) => item.textContent?.trim() === text)!;
const press = (el: Element) => act(async () => { (el as HTMLElement).click(); });
const heading = () => host.querySelector("#result-heading")?.textContent;
function type(name: string, value: string) {
  const input = host.querySelector(`input[name="${name}"]`)!;
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!;
  act(() => { setter.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
}
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<LineCheck />));
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe("LINE bot check page", () => {
  it("opens on a sample, marked as one, and clears to an empty form", async () => {
    expect(host.textContent).toContain("ตัวเลขตัวอย่าง");
    expect(heading()).toContain("เกินส่วนฟรี");
    await press(button("ล้างแล้วใส่ของร้านคุณ"));
    expect(host.textContent).not.toContain("ตัวเลขตัวอย่าง");
    expect(heading()).toContain("ตอบสองข้อนี้");
    await press(button("ดูตัวอย่าง"));
    expect(host.textContent).toContain("ตัวเลขตัวอย่าง");
  });
  it("follows the visitor's own answers", async () => {
    await press(button("ล้างแล้วใส่ของร้านคุณ"));
    await press(host.querySelector('input[value="bot"]')!);
    await press(button("รู้ตัวเลขแล้ว"));
    type("known", "24,000");
    expect(heading()).toContain("ใกล้เต็ม");
    type("known", "500");
    expect(heading()).toContain("อยู่ในส่วนฟรี");
    expect(host.textContent).toContain("24,500");
    await press(host.querySelector('input[value="bot"]')!);
    await press(host.querySelector('input[value="manager"]')!);
    expect(heading()).toContain("ไม่กระทบ");
  });
  it("stays marked as a sample until every sample figure is replaced", async () => {
    await press(host.querySelector('input[value="center"]')!);
    type("people", "50");
    expect(host.textContent).toContain("ตัวเลขตัวอย่าง");
    for (const [name, value] of [["replies", "2"], ["groups", "0"], ["members", "0"], ["groupReplies", "0"]]) type(name, value);
    expect(host.textContent).not.toContain("ตัวเลขตัวอย่าง");
    expect(host.textContent).toContain("3,100");
  });
  it("names the field that is still empty and links to LINE's registration", () => {
    expect(host.querySelector('a[href="https://lin.ee/PAVvHiq"]')).not.toBeNull();
    type("members", "");
    expect(host.querySelector(".lc-missing")?.textContent).toContain("สมาชิกต่อกลุ่ม");
    expect(heading()).toContain("ตอบสองข้อนี้");
  });
  it("explains a number it cannot read", () => {
    type("people", "-5");
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("จำนวนเต็ม");
    expect(host.querySelector('input[name="people"]')?.getAttribute("aria-invalid")).toBe("true");
  });
  it("keeps the two figures beside the form and folds the later steps away", async () => {
    expect(host.querySelector(".lc-bar")?.textContent).toBe("34,720 ข้อความต่อเดือน 5,000 บาทดูผล");
    expect(host.querySelectorAll('.sc-top[aria-label="สิ่งที่ควรทำ"] li')).toHaveLength(3);
    expect(host.querySelector(".lc-more summary")?.textContent).toBe("ดูวิธีที่เหลืออีก 3 ข้อ");
    await press(button("ล้างแล้วใส่ของร้านคุณ"));
    expect(host.querySelector(".lc-bar")?.textContent).toContain("ตอบสองข้อนี้");
  });
  it("copies the result, or offers it to copy by hand", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await press(button("คัดลอกผล"));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("34,720"));
    writeText.mockRejectedValueOnce(new Error("no"));
    await press(button("คัดลอกแล้ว"));
    expect(host.querySelector("textarea")?.value).toContain("34,720");
  });
});

describe("counting a finished check", () => {
  const names = (mock: ReturnType<typeof vi.fn>) => mock.mock.calls.map((call) => JSON.parse(String((call[1] as RequestInit).body)).event);

  it("counts once, only for complete figures that are not the sample", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_synthetic_test_key");
    document.cookie = "sales-analytics-consent=granted; Path=/";
    try {
      await press(host.querySelector(".lc-bar")!);
      expect(names(fetchMock)).not.toContain("sales_demo_start");
      await press(button("ล้างแล้วใส่ของร้านคุณ"));
      await press(host.querySelector('input[value="bot"]')!);
      await press(button("รู้ตัวเลขแล้ว"));
      await press(host.querySelector(".lc-bar")!);
      expect(names(fetchMock)).not.toContain("sales_demo_start");
      type("known", "24,000");
      type("known", "500");
      await press(host.querySelector(".lc-bar")!);
      expect(names(fetchMock).filter((name) => name === "sales_demo_start")).toHaveLength(1);
      const body = JSON.stringify(fetchMock.mock.calls);
      expect(body).not.toContain("24,000");
      expect(body).not.toContain("24000");
    } finally {
      document.cookie = "sales-analytics-consent=; Max-Age=0; Path=/";
      vi.unstubAllEnvs();
    }
  });

  it("still counts a check made after Allow when an earlier one came before the choice", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_synthetic_test_key");
    const checks = () => names(fetchMock).filter((name) => name === "sales_demo_start");
    try {
      await press(button("ล้างแล้วใส่ของร้านคุณ"));
      await press(button("รู้ตัวเลขแล้ว"));
      await press(host.querySelector('input[value="bot"]')!);
      type("known", "500");
      expect(fetchMock).not.toHaveBeenCalled();
      document.cookie = "sales-analytics-consent=granted; Path=/";
      type("known", "600");
      expect(checks()).toHaveLength(1);
      type("known", "abc");
      await press(host.querySelector('input[value="bot"]')!);
      await press(host.querySelector('input[value="manager"]')!);
      type("known", "700");
      expect(checks()).toHaveLength(1);
    } finally {
      document.cookie = "sales-analytics-consent=; Max-Age=0; Path=/";
      vi.unstubAllEnvs();
    }
  });

  it("does not count a wrong figure", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_synthetic_test_key");
    document.cookie = "sales-analytics-consent=granted; Path=/";
    try {
      await press(button("ล้างแล้วใส่ของร้านคุณ"));
      await press(button("รู้ตัวเลขแล้ว"));
      type("known", "abc");
      await press(host.querySelector('input[value="manager"]')!);
      expect(names(fetchMock)).not.toContain("sales_demo_start");
    } finally {
      document.cookie = "sales-analytics-consent=; Max-Age=0; Path=/";
      vi.unstubAllEnvs();
    }
  });
});
