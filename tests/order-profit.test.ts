import { describe, expect, it } from "vitest";
import { orderProfit, readField, type Values } from "@/lib/order-profit";

// Made-up figures.
const order = (over: Partial<Values> = {}): Values => ({ sale: "500", cost: "200", charge: "10", ads: "40", shipping: "30", returns: "10", ...over });

describe("money left on one order", () => {
  it("works out a normal order, averaged over the returns", () => {
    const { order: result } = orderProfit(order());
    expect(result).toMatchObject({ left: 155, state: "profit" });
    expect(result?.costs.map(({ id, baht }) => [id, baht])).toEqual([["cost", 180], ["charge", 45], ["ads", 40], ["shipping", 30], ["returns", 50]]);
    expect(result?.biggest.map(({ id }) => id)).toEqual(["cost"]);
  });
  it("asks for more than a zero sale amount", () => {
    const result = orderProfit(order({ sale: "0" }));
    expect(result.order).toBeNull();
    expect(result.errors).toEqual({ sale: "ยอดขายต้องมากกว่า 0" });
  });
  it("shows a loss as a loss", () => {
    const { order: result } = orderProfit(order({ sale: "100", cost: "80", ads: "50", returns: "0" }));
    expect(result).toMatchObject({ left: -70, state: "loss" });
  });
  it("loses the ads and the shipping when every order comes back", () => {
    const { order: result } = orderProfit(order({ returns: "100" }));
    expect(result).toMatchObject({ left: -70, state: "loss" });
    expect(result?.biggest.map(({ id }) => id)).toEqual(["returns"]);
  });
  it("calls break-even break-even, despite float leftovers, and names every tied cost", () => {
    const { order: result } = orderProfit({ sale: "0.3", cost: "0.1", charge: "0", ads: "0.1", shipping: "0.1", returns: "0" });
    expect(result).toMatchObject({ left: 0, state: "even" });
    expect(Object.is(result?.left, -0)).toBe(false);
    expect(result?.biggest.map(({ id }) => id)).toEqual(["cost", "ads", "shipping"]);
  });
  it("counts nothing until every field is filled", () => {
    expect(orderProfit(order({ ads: "  " }))).toMatchObject({ order: null, missing: ["ads"] });
  });
  it("reads Thai digits, commas and a percent sign, and explains the rest", () => {
    expect(readField("sale", "๑,๒๐๐.๕๐")).toEqual({ value: 1200.5 });
    expect(readField("returns", "5 %")).toEqual({ value: 5 });
    expect(readField("cost", "-1")).toEqual({ error: "ใส่เลขติดลบไม่ได้ ใส่ 0 ขึ้นไป" });
    for (const bad of ["abc", "1e3", "1.2.3", "12,34", "5%"]) expect(readField("cost", bad)).toHaveProperty("error");
    expect(readField("charge", "101")).toHaveProperty("error");
    expect(readField("ads", "10000001")).toHaveProperty("error");
  });
});
