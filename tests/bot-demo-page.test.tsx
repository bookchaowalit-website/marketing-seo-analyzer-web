// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import BotDemo from "@/app/(th)/bot-demo/page";
import { MAX_QA, SAMPLE } from "@/lib/bot-demo";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLDivElement;
const button = (text: string) => [...host.querySelectorAll("button")].find((item) => item.textContent?.trim() === text)!;
const press = (el: Element) => act(async () => { (el as HTMLElement).click(); });
const submit = (form: string) => act(async () => { host.querySelector(form)!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
const last = () => host.querySelector(".bd-log")!.lastElementChild!.textContent;
function type(name: string, value: string) {
  const el = host.querySelector(`[name="${name}"], #bot-${name}`)!;
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
}
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<BotDemo />));
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe("answer bot demo page", () => {
  it("says the shop is made up and that nothing is sent", () => {
    expect(host.textContent).toContain("ไม่ใช่ร้านจริง");
    expect(host.textContent).toContain("ไม่ถูกส่งออกไป");
  });
  it("links nowhere else, so it can be sent inside a marketplace chat", () => {
    expect([...host.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["#main"]);
  });
  it("opens on one answer and one hand-over", () => {
    expect(host.querySelector(".bd-log")!.textContent).toContain("ค่าส่งเริ่มต้น 50 บาท");
    expect(host.querySelectorAll(".bd-wait li")).toHaveLength(1);
    expect(host.textContent).toContain("เรื่องที่ห้ามบอทตอบเอง");
  });
  it("answers with the approved text and shows the shop which one it used", async () => {
    type("ask", "ค่าส่งกี่บาทคะ");
    await submit(".bd-send");
    expect(last()).toContain("ค่าส่งเริ่มต้น 50 บาท");
    expect((host.querySelector('[name="question"]') as HTMLSelectElement).value).toBe("fee");
    expect(host.textContent).toContain("บอทเพิ่งใช้คำตอบนี้");
    expect((host.querySelector("#bot-ask") as HTMLInputElement).value).toBe("");
  });
  it("uses an edited answer on the next question", async () => {
    type("question", "fee");
    type("answer", "ส่งฟรีทั้งเดือนครับ");
    type("ask", "ค่าส่งเท่าไร");
    await submit(".bd-send");
    expect(last()).toContain("ส่งฟรีทั้งเดือนครับ");
  });
  it("puts what it cannot answer on the list for a person, then starts over", async () => {
    await press(button("มีสาขาที่เชียงใหม่ไหม"));
    await press(button("ขอคุยกับแอดมิน"));
    expect([...host.querySelectorAll(".bd-wait li")].map((row) => row.textContent)).toEqual(["ขอคุยกับแอดมินลูกค้าขอคุยกับคน", "มีสาขาที่เชียงใหม่ไหมไม่มีคำตอบที่ร้านอนุมัติ", "ลูกแพ้ถั่ว กินคุกกี้ได้ไหมเรื่องที่ห้ามบอทตอบเอง"]);
    await press(button("เริ่มใหม่"));
    expect(host.querySelectorAll(".bd-wait li")).toHaveLength(1);
    expect(host.querySelectorAll(".bd-msg")).toHaveLength(5);
  });
  it("ignores an empty message", async () => {
    type("ask", "   ");
    await submit(".bd-send");
    expect(host.querySelectorAll(".bd-msg")).toHaveLength(5);
  });
  it("takes the visitor's own question, up to the size of one job", async () => {
    await submit(".bd-own");
    expect(host.textContent).toContain("ใส่ทั้งคำถามและคำตอบก่อน");
    for (let i = SAMPLE.length; i < MAX_QA; i++) {
      type("own-question", i === SAMPLE.length ? "ผ่อนชำระได้กี่เดือน" : `ข้อ ${i}`);
      type("own-answer", "ผ่อนได้ 3 เดือน");
      await submit(".bd-own");
    }
    expect((button("เพิ่ม") as HTMLButtonElement).disabled).toBe(true);
    expect(host.textContent).toContain(`ครบ ${MAX_QA} คำถามแล้ว`);
    type("ask", "ผ่อนชำระได้กี่เดือนคะ");
    await submit(".bd-send");
    expect(last()).toContain("ผ่อนได้ 3 เดือน");
  });
  it("runs the 20 questions and reports the count", async () => {
    await press(button("เริ่มทดสอบ"));
    expect(host.textContent).toContain("ถูก 20 จาก 20 คำถาม");
    expect(host.querySelectorAll(".bd-tests li")).toHaveLength(20);
  });
});
