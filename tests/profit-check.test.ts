import { describe, expect, it } from "vitest";
import { EMPTY, checkProfit, titleOf, toNumber, topLine, type Values } from "@/lib/profit-check";

// Made-up figures, not any marketplace's rate.
const ORDER: Values = { sale: "500", goods: "200", charge: "10", ads: "30", shipping: "40", returns: "0" };
const profit = (change: Partial<Values> = {}) => checkProfit({ ...ORDER, ...change }).profit!;
const baht = (change?: Partial<Values>) => Object.fromEntries(profit(change).costs.map((cost) => [cost.id, cost.baht]));

describe("money left on one order", () => {
  it("takes every cost off a normal order and names the largest", () => {
    expect(profit()).toMatchObject({ income: 500, left: 180, margin: 36, returnLoss: 0 });
    expect(baht()).toEqual({ goods: 200, charge: 50, ads: 30, shipping: 40 });
    expect(profit().costs.map(({ id }) => id)).toEqual(["goods", "charge", "shipping", "ads"]);
    expect(titleOf(profit())).toBe("เหลือ 180 บาทต่อออเดอร์");
    expect(topLine(profit())).toBe("กินเงินมากที่สุด: ต้นทุนสินค้า");
  });
  it("averages over returns: the sale, goods and charge come back, ads and shipping do not", () => {
    expect(profit({ returns: "10" })).toMatchObject({ income: 450, left: 155, returnLoss: 25 });
    expect(baht({ returns: "10" })).toEqual({ goods: 180, charge: 45, ads: 30, shipping: 40 });
  });
  it("handles a sale amount of zero without a percentage", () => {
    expect(profit({ sale: "0" })).toMatchObject({ income: 0, left: -270, margin: null });
  });
  it("shows a loss", () => {
    const loss = profit({ charge: "50", ads: "100" });
    expect(loss).toMatchObject({ left: -90, margin: -18 });
    expect(titleOf(loss)).toBe("ขาดทุน 90 บาทต่อออเดอร์");
    expect(topLine(loss)).toBe("กินเงินมากที่สุด: ค่าธรรมเนียมแพลตฟอร์ม");
  });
  it("loses only ads and shipping when every order comes back", () => {
    expect(profit({ returns: "100" })).toMatchObject({ income: 0, left: -70, margin: -14, returnLoss: 250 });
    expect(baht({ returns: "100" })).toEqual({ goods: 0, charge: 0, ads: 30, shipping: 40 });
    expect(topLine(profit({ returns: "100" }))).toBe("กินเงินมากที่สุด: ค่าแพ็กและค่าส่ง");
  });
  it("names equal costs together, and none when nothing costs anything", () => {
    expect(topLine(profit({ goods: "50" }))).toBe("กินเงินมากที่สุด: ต้นทุนสินค้า และ ค่าธรรมเนียมแพลตฟอร์ม");
    const nothing = profit({ sale: "0", goods: "0", ads: "0", shipping: "0" });
    expect(topLine(nothing)).toBe("ไม่มีต้นทุน");
    expect(titleOf(nothing)).toBe("เท่าทุนพอดี ไม่เหลือกำไร");
  });
  it("adds up to the satang", () => {
    const { income, costs, left } = profit({ sale: "199.99", charge: "7.49", returns: "3.3" });
    expect(income - costs.reduce((sum, cost) => sum + cost.baht, 0)).toBeCloseTo(left, 6);
  });
});

describe("reading the fields", () => {
  it("takes commas, decimals and Thai digits, and refuses the rest", () => {
    expect(["1,200.50", "๑๒.๕", " 7 ", "0"].map((text) => toNumber(text, 10_000))).toEqual([1200.5, 12.5, 7, 0]);
    expect(["", "-5", "1,20", "5%", "abc", "1e3", ".", "10001"].map((text) => toNumber(text, 10_000))).toEqual(Array(8).fill(null));
  });
  it("gives no result while a field is empty or wrong", () => {
    expect(checkProfit(EMPTY)).toMatchObject({ bad: [], profit: null });
    expect(checkProfit({ ...ORDER, ads: "" })).toEqual({ bad: [], missing: ["ads"], profit: null });
    expect(checkProfit({ ...ORDER, charge: "101", returns: "x" })).toEqual({ bad: ["charge", "returns"], missing: [], profit: null });
  });
});
