// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { metadata } from "@/app/(th)/order-profit/layout";
import OrderProfit from "@/app/(th)/order-profit/page";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLDivElement;
const input = (name: string) => host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
const heading = () => host.querySelector("#result-heading")?.textContent;
function type(name: string, value: string) {
  const field = input(name);
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!;
  act(() => { setter.call(field, value); field.dispatchEvent(new Event("input", { bubbles: true })); });
}
const fill = (values: Record<string, string>) => Object.entries(values).forEach(([name, value]) => type(name, value));
// Made-up figures.
const ORDER = { sale: "500", cost: "200", charge: "10", ads: "40", shipping: "30", returns: "10" };
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<OrderProfit />));
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe("order profit page", () => {
  it("opens empty, with a label on every field and no example figure", () => {
    const fields = [...host.querySelectorAll("input")];
    expect(fields).toHaveLength(6);
    for (const field of fields) {
      expect([field.value, field.placeholder]).toEqual(["", ""]);
      expect(field.closest("label")?.textContent).toBeTruthy();
    }
    expect(host.querySelector("form")).toBeNull();
    expect(host.querySelector(".lc-missing")?.textContent).toBe("");
    expect(host.textContent).toContain("ไม่ใช่คำแนะนำด้านภาษีหรือบัญชี");
  });
  it("shows the money left and the biggest cost, and sends and stores nothing", () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const stored = vi.spyOn(Storage.prototype, "setItem");
    const address = location.href;
    fill(ORDER);
    expect(heading()).toBe("ออเดอร์นี้ยังเหลือเงิน");
    expect(host.querySelector(".ds-stat-value")?.textContent).toBe("155บาท");
    expect(host.querySelector("tr[data-most] th")?.textContent).toBe("ต้นทุนสินค้ามากที่สุด");
    expect([fetched.mock.calls.length, stored.mock.calls.length, location.href]).toEqual([0, 0, address]);
    stored.mockRestore();
  });
  it("says loss in words", () => {
    fill({ ...ORDER, returns: "100" });
    expect(heading()).toBe("ออเดอร์นี้ขาดทุน");
    expect(host.querySelector(".lc-bar")?.textContent).toBe("ขาดทุน 70 บาทต่อออเดอร์ดูผล");
  });
  it("explains an empty, a zero and a negative figure, and clears", () => {
    type("sale", "0");
    expect(host.querySelector("#sale-error")?.textContent).toBe("ยอดขายต้องมากกว่า 0");
    type("cost", "-5");
    expect(input("cost").getAttribute("aria-invalid")).toBe("true");
    expect(input("cost").getAttribute("aria-describedby")).toBe("cost-error");
    expect(host.querySelector(".lc-missing")?.textContent).toContain("ค่าโฆษณา");
    act(() => [...host.querySelectorAll("button")].find((item) => item.textContent === "ล้างตัวเลข")!.click());
    expect([input("sale").value, host.querySelector('[role="alert"]')]).toEqual(["", null]);
  });
});

it("has its own address and share picture, which exists", () => {
  expect(metadata.alternates?.canonical).toBe("/order-profit");
  expect(metadata.openGraph).toMatchObject({ locale: "th_TH", images: [{ url: "/og-order-profit.png" }] });
  const png = readFileSync("public/og-order-profit.png");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
});
