// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AnalyticsConsent } from "@/components/analytics-consent";
import { SALES_EVENTS, trackSales } from "@/lib/analytics";

// Task #1254, sales side. G1: nothing is sent before a choice or after Decline. G3: Decline stops at once.
// G4: only the fixed fields go out, never the shop address or what was typed. Off when the key is not set.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLDivElement;
const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
const button = (text: string) => [...host.querySelectorAll("button")].find((item) => item.textContent?.trim() === text) as HTMLButtonElement | undefined;
const press = (el: Element) => act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
const mount = (page: "store-check" | "line-check" = "store-check") => act(() => root.render(<AnalyticsConsent page={page} />));
const sent = () => fetchMock.mock.calls.map((call) => JSON.parse(String((call as unknown[])[1] && ((call as unknown[])[1] as RequestInit).body)));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_synthetic_test_key");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  document.cookie = "sales-analytics-consent=; Max-Age=0; Path=/";
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sales analytics consent (G1, G3, G4)", () => {
  it("G1: nothing is sent before a choice, and the two answers look the same", async () => {
    mount();
    expect(fetchMock).not.toHaveBeenCalled();
    const deny = button("ไม่อนุญาต")!;
    const allow = button("อนุญาต")!;
    expect(deny).toBeTruthy();
    expect(allow).toBeTruthy();
    expect(deny.className).toBe(allow.className);
    expect(deny.style.minWidth).toBe(allow.style.minWidth);
    trackSales(SALES_EVENTS.check, "store-check");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("G3: Decline sends nothing now or later, also after a new page load", async () => {
    mount();
    await press(button("ไม่อนุญาต")!);
    trackSales(SALES_EVENTS.contact, "store-check");
    act(() => root.unmount());
    root = createRoot(host);
    mount("line-check");
    trackSales(SALES_EVENTS.check, "line-check");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.cookie).toContain("sales-analytics-consent=denied");
  });

  it("G3: Decline also stops a request that is still waiting", async () => {
    mount();
    await press(button("อนุญาต")!);
    const { signal } = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(signal?.aborted).toBe(false);
    await press(button("ตั้งค่าการวัดผล")!);
    await press(button("ไม่อนุญาต")!);
    expect(signal?.aborted).toBe(true);
  });

  it("Allow sends one page view with only the fixed fields (G4)", async () => {
    mount("line-check");
    await press(button("อนุญาต")!);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [event] = sent();
    expect(event.event).toBe("sales_page_view");
    expect(Object.keys(event.properties).sort()).toEqual(["$geoip_disable", "$ip", "$process_person_profile", "lang", "page", "product"]);
    expect(event.properties).toMatchObject({ product: "seo-analyzer", page: "line-check", lang: "th", $ip: null });
    const body = JSON.stringify(event);
    expect(body).not.toMatch(/https?:\/\/(?!eu\.i\.posthog\.com)/);

    expect(body).not.toMatch(/@/);
  });

  it("a later event after Allow carries the same fixed fields and the page name", async () => {
    mount();
    await press(button("อนุญาต")!);
    trackSales(SALES_EVENTS.check, "store-check");
    const events = sent();
    expect(events.map((event) => event.event)).toEqual(["sales_page_view", "sales_demo_start"]);
    expect(events[1].properties.page).toBe("store-check");
  });

  it("off when the key is not set: no banner and nothing sent", () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "");
    mount();
    expect(host.innerHTML).toBe("");
    trackSales(SALES_EVENTS.page, "store-check");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
