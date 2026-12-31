// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ProfitCheckLayout, { metadata } from "@/app/(th)/profit-check/layout";
import ProfitCheck from "@/app/(th)/profit-check/page";
import type { Values } from "@/lib/profit-check";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLDivElement;
const heading = () => host.querySelector("#result-heading")?.textContent;
const inputs = () => [...host.querySelectorAll("input")];
function fill(values: Partial<Values>) {
  for (const [id, value] of Object.entries(values)) {
    const input = host.querySelector(`#profit-${id}`)!;
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!;
    act(() => { setter.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
  }
}
/** Made-up figures, not any marketplace's rate. */
const ORDER: Values = { sale: "500", goods: "200", charge: "10", ads: "30", shipping: "40", returns: "10" };
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<ProfitCheckLayout><ProfitCheck /></ProfitCheckLayout>));
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("profit per order page", () => {
  it("opens empty, with no example charge, and says it is not tax or accounting advice", () => {
    expect(inputs().map((input) => input.value + input.placeholder)).toEqual(Array(6).fill(""));
    expect(heading()).toContain("ใส่ให้ครบ");
    expect(host.textContent).toContain("ไม่ใช่คำแนะนำด้านภาษีหรือบัญชี");
    expect(metadata.alternates?.canonical).toBe("/profit-check");
  });
  it("shows the money left and the largest cost, then clears", () => {
    fill(ORDER);
    expect(heading()).toBe("เหลือ 155 บาทต่อออเดอร์");
    expect(host.querySelector(".sc-sub")!.textContent).toBe("กินเงินมากที่สุด: ต้นทุนสินค้า");
    expect(host.textContent).toContain("เหลือน้อยลง 25 บาท");
    act(() => host.querySelector<HTMLButtonElement>("button.ds-plain")!.click());
    expect(inputs().every((input) => input.value === "")).toBe(true);
  });
  it("handles a zero sale, a loss and every order coming back", () => {
    fill({ ...ORDER, sale: "0", returns: "0" });
    expect(heading()).toBe("ขาดทุน 270 บาทต่อออเดอร์");
    expect(host.textContent).toContain("คิดเป็น % ไม่ได้");
    fill({ sale: "500", returns: "100" });
    expect(heading()).toBe("ขาดทุน 70 บาทต่อออเดอร์");
    expect(host.textContent).not.toMatch(/NaN|Infinity/);
  });
  it("names what is missing and what it cannot read", () => {
    fill({ ...ORDER, ads: "", charge: "120" });
    expect(host.querySelector(".lc-missing")!.textContent).toBe("ยังไม่ได้ใส่: ค่าโฆษณาต่อออเดอร์ (บาท)");
    expect(host.querySelector('[role="alert"]')!.textContent).toContain("ค่าธรรมเนียมแพลตฟอร์ม (%)");
    expect(host.querySelector("#profit-charge")!.getAttribute("aria-invalid")).toBe("true");
  });
  it("neither sends nor stores what is typed", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const store = vi.spyOn(Storage.prototype, "setItem");
    fill(ORDER);
    expect(fetch).not.toHaveBeenCalled();
    expect(store).not.toHaveBeenCalled();
    expect(host.querySelector("form, input[name]")).toBeNull();
  });
});
