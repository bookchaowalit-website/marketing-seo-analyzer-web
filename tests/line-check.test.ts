import { describe, expect, it } from "vitest";
import { EMPTY, SAMPLE, checkLine, formatLineReport, steps, toCount, type Answers } from "@/lib/line-check";

const known = (value: string, uses: Answers["uses"] = ["bot"]): Answers => ({ uses, mode: "known", values: { ...EMPTY.values, known: value } });

describe("toCount", () => {
  it.each([["", 0], [" 1,200 ", 1200], ["๑๒๐๐", 1200], ["0", 0], ["10,000,000", 10_000_000]])("reads %j", (text, count) => expect(toCount(text)).toBe(count));
  it.each(["-1", "1.5", "1,20", "12 คน", "1e5", "10000001"])("refuses %j", (text) => expect(toCount(text)).toBeNull());
});

describe("checkLine", () => {
  it("counts as LINE's own examples do", () => {
    // 1 person answered 3 times is 3 messages; a group of 10 answered 3 times is 30 (31 days of each here).
    const day = (values: Partial<Answers["values"]>) => checkLine({ uses: ["bot"], mode: "estimate", values: { ...EMPTY.values, ...values } });
    expect(day({ people: "1", replies: "3" })).toMatchObject({ direct: 3 * 31, group: 0 });
    expect(day({ groups: "1", members: "10", groupReplies: "3" })).toMatchObject({ direct: 0, group: 30 * 31 });
  });
  it.each([["20000", "free", 0, 0], ["20001", "near", 0, 0], ["25000", "near", 0, 0], ["25001", "over", 5000, 1]] as const)("%s messages is %s", (count, verdict, baht, excess) => {
    expect(checkLine(known(count))).toMatchObject({ verdict, baht, excess });
  });
  it("is not affected when only LINE OA Manager answers, whatever the numbers", () => {
    expect(checkLine(known("90000", ["manager"]))).toMatchObject({ verdict: "none", total: 0, baht: 0 });
    expect(checkLine(known("90000", ["manager", "bot"])).verdict).toBe("over");
  });
  it("asks instead of answering without a use, a number or a readable number", () => {
    expect(checkLine(EMPTY).verdict).toBe("ask");
    expect(checkLine(known("90000", [])).verdict).toBe("ask");
    expect(checkLine(known("")).verdict).toBe("ask");
    expect(checkLine(known("abc"))).toMatchObject({ verdict: "ask", bad: ["known"] });
  });
  it("asks for the rest of a half-filled set instead of counting it as 0", () => {
    const values = { ...EMPTY.values, people: "100", replies: "3", groups: "10", groupReplies: "50" };
    expect(checkLine({ uses: ["bot"], mode: "estimate", values })).toMatchObject({ verdict: "ask", missing: ["members"] });
    expect(checkLine({ uses: ["bot"], mode: "estimate", values: { ...values, members: "20" } })).toMatchObject({ verdict: "over", missing: [] });
  });
  it("takes 0 as an answer", () => expect(checkLine(known("0"))).toMatchObject({ verdict: "free", total: 0, baht: 0 }));
  it("ignores a bad value in the fields that are not shown", () => {
    expect(checkLine({ ...known("100"), values: { ...EMPTY.values, known: "100", people: "x" } })).toMatchObject({ verdict: "free", bad: [] });
  });
});

describe("advice and report", () => {
  it("tells a shop over the limit how much to cut, groups first", () => {
    const result = checkLine(SAMPLE);
    expect(result).toMatchObject({ direct: 22_320, group: 12_400, total: 34_720, excess: 9_720 });
    expect(steps(result)[0]).toContain("9,720");
    expect(steps(result)[0]).toContain("28%");
    expect(steps(result)[1]).toContain("กลุ่ม");
  });
  it("leaves out group advice when there is no group", () => expect(steps(checkLine(known("30000"))).join()).not.toContain("สมาชิก"));
  it("always tells a Reply API user to register", () => {
    for (const count of ["10", "24000", "30000"]) expect(steps(checkLine(known(count))).join()).toContain("ลงทะเบียน");
    expect(steps(checkLine(EMPTY))).toEqual([]);
  });
  it("does not call a known total private chats, and says what the figures assume", () => {
    const report = formatLineReport(checkLine(known("30000")), false);
    expect(report).toContain("ข้อความต่อเดือน: 30,000\n");
    expect(report).toContain("Push API");
    expect(report).toContain("https://lin.ee/PAVvHiq");
  });
  it("marks a sample and gives the source", () => {
    expect(formatLineReport(checkLine(SAMPLE), true)).toContain("(ตัวอย่าง)");
    const none = formatLineReport(checkLine(known("", ["manager"])), false);
    expect(none).toContain("lineforbusiness.com");
    expect(none).not.toContain("ข้อความต่อเดือน:");
  });
});
