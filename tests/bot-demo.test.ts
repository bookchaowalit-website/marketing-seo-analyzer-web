import { describe, expect, it } from "vitest";
import { MAX_QA, PERSON, SAMPLE, TESTS, answer, closest, runTests } from "@/lib/bot-demo";

const got = (ask: string, list = SAMPLE) => {
  const reply = answer(ask, list);
  return reply.kind === "answer" ? reply.qa.id : PERSON;
};

describe("sample answer bot", () => {
  it("passes the hand-over test shown on the page", () => {
    expect(TESTS).toHaveLength(20);
    expect(runTests(SAMPLE).filter((row) => !row.pass)).toEqual([]);
  });
  // Phrasings the threshold was not tuned on.
  it.each([
    ["เปิดถึงกี่โมง", "hours"], ["ร้านอยู่ตรงไหนคะ", "place"], ["ขับรถไปมีที่จอดมั้ย", "parking"], ["ปอนด์นึงเท่าไหร่", "price"],
    ["ค่าจัดส่งเท่าไหร่ครับ", "fee"], ["รับบัตรไหมคะ", "pay"], ["อยากยกเลิกออเดอร์", "change"], ["คุกกี้อยู่ได้กี่วัน", "keep"],
    ["ออกใบกำกับภาษีให้บริษัทได้ไหม", "tax"], ["สั่งสแน็กบ็อกซ์ 50 กล่อง", "bulk"],
  ])("answers %s", (ask, id) => expect(got(ask)).toBe(id));
  it.each(["มีสาขาที่เชียงใหม่ไหม", "รับสมัครงานไหม", "ทำไมของยังไม่มาส่ง", "ขอเงินคืน", "ขอสูตรเค้กมะพร้าว", "หวยออกอะไร", "สวัสดีครับ", "???", "a", "zzzz"])("hands %s to a person", (ask) => expect(got(ask)).toBe(PERSON));
  it("never answers a safety topic, even when the words match an approved question", () => {
    expect(answer("แพ้นม มีขนมอะไรบ้าง", SAMPLE)).toEqual({ kind: "person", reason: "sensitive" });
    expect(answer("ขอคุยกับพนักงาน เรื่องค่าส่งเท่าไร", SAMPLE)).toEqual({ kind: "person", reason: "asked" });
  });
  it.each(["มีขนมอะไรบ้างที่ไม่มีถั่ว", "คุกกี้ใส่นมไหม", "เค้กปราศจากกลูเตนมีไหม", "ขอดูส่วนผสมเค้ก"])("hands %s, a question about what the food contains, to a person", (ask) => expect(answer(ask, SAMPLE)).toEqual({ kind: "person", reason: "sensitive" }));
  it("hands over, and fails its test, when the shop left an answer empty", () => {
    const list = SAMPLE.map((qa) => (qa.id === "fee" ? { ...qa, answer: "  " } : qa));
    expect(got("ค่าส่งกี่บาทคะ", list)).toBe(PERSON);
    expect(runTests(list).filter((row) => !row.pass).map((row) => row.want)).toEqual(["fee"]);
  });
  it("uses an answer the visitor added", () => {
    const own = { id: "own-1", question: "ผ่อนชำระได้กี่เดือน", asks: [], answer: "ผ่อนได้ 3 เดือน" };
    expect(got("ผ่อนได้กี่เดือนคะ")).toBe(PERSON);
    expect(got("ผ่อนชำระได้กี่เดือนคะ", [...SAMPLE, own])).toBe("own-1");
  });
  it("copes with no text and no approved questions", () => {
    expect(closest("", SAMPLE)).toBeNull();
    expect(closest("ค่าส่ง", [])).toBeNull();
    expect(got("ค่าส่ง", [])).toBe(PERSON);
  });
  it("names real questions in its tests and fits the size of one job", () => {
    const ids = new Set(SAMPLE.map((qa) => qa.id));
    expect(ids.size).toBe(SAMPLE.length);
    expect(SAMPLE.length).toBeLessThan(MAX_QA);
    for (const test of TESTS) expect(test.want === PERSON || ids.has(test.want)).toBe(true);
  });
});
