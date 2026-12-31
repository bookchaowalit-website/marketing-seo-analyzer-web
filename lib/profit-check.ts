// What one marketplace order leaves the seller, averaged over the orders that come back. Every figure is the visitor's own:
// marketplaces change their charges and set them per category, so no rate is kept here.

/** Largest amount a field takes; a bigger one is a typing slip. */
export const MAX_BAHT = 10_000_000;

export const FIELDS = {
  sale: { label: "ราคาขาย (บาท)", unit: "baht" },
  goods: { label: "ต้นทุนสินค้า (บาท)", unit: "baht" },
  charge: { label: "ค่าธรรมเนียมแพลตฟอร์ม (%)", unit: "percent" },
  ads: { label: "ค่าโฆษณาต่อออเดอร์ (บาท)", unit: "baht" },
  shipping: { label: "ค่าแพ็กและค่าส่ง (บาท)", unit: "baht" },
  returns: { label: "อัตราคืนสินค้า (%)", unit: "percent" },
} as const;
export type FieldId = keyof typeof FIELDS;
export type Values = Record<FieldId, string>;
export const FIELD_IDS = Object.keys(FIELDS) as FieldId[];
export const EMPTY: Values = { sale: "", goods: "", charge: "", ads: "", shipping: "", returns: "" };

/** "1,200.50" and "๑๒๐๐.๕" are numbers; anything else, a minus sign or an empty field included, is null. */
export function toNumber(text: string, max: number): number | null {
  const plain = text.trim().replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - 0x0e50));
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(plain)) return null;
  const value = Number(plain.replaceAll(",", ""));
  return value <= max ? value : null;
}

const COSTS = { goods: "ต้นทุนสินค้า", charge: "ค่าธรรมเนียมแพลตฟอร์ม", ads: "ค่าโฆษณา", shipping: "ค่าแพ็กและค่าส่ง" } as const;
export type CostId = keyof typeof COSTS;
export type Cost = { id: CostId; name: string; baht: number; /** Percent of all four costs. */ share: number };
export type Profit = {
  /** Average sale money kept per order, after refunds. */
  income: number;
  /** Largest first. */
  costs: Cost[];
  /** The largest cost; more than one when they are equal, none when nothing costs anything. */
  top: Cost[];
  left: number;
  /** Percent of the sale amount, null when that is 0. */
  margin: number | null;
  /** How much more an order would leave if none came back (negative when a sale itself loses money). */
  returnLoss: number;
};
export type ProfitResult = { bad: FieldId[]; missing: FieldId[]; profit: Profit | null };

/** To the satang, and never -0. */
const satang = (value: number) => Math.round(value * 100) / 100 || 0;

export function checkProfit(values: Values): ProfitResult {
  const read = (id: FieldId) => toNumber(values[id], FIELDS[id].unit === "percent" ? 100 : MAX_BAHT);
  const missing = FIELD_IDS.filter((id) => !values[id].trim());
  const bad = FIELD_IDS.filter((id) => !missing.includes(id) && read(id) === null);
  if (missing.length || bad.length) return { bad, missing, profit: null };

  const [sale, goods, charge, ads, shipping, returns] = FIELD_IDS.map((id) => read(id)!);
  // An order that comes back is refunded, its charge is given back and the goods can be sold again; ads and shipping are spent.
  const leftAt = (kept: number) => {
    const income = satang(sale * kept);
    const baht: Record<CostId, number> = { goods: satang(goods * kept), charge: satang(sale * (charge / 100) * kept), ads: satang(ads), shipping: satang(shipping) };
    const total = satang(baht.goods + baht.charge + baht.ads + baht.shipping);
    return { income, baht, total, left: satang(income - total) };
  };
  const { income, baht, total, left } = leftAt((100 - returns) / 100);
  const costs = (Object.keys(COSTS) as CostId[])
    .map((id) => ({ id, name: COSTS[id], baht: baht[id], share: total ? Math.round((baht[id] / total) * 100) : 0 }))
    .sort((a, b) => b.baht - a.baht);
  return {
    bad,
    missing,
    profit: {
      income,
      costs,
      top: costs.filter((cost) => cost.baht > 0 && cost.baht === costs[0].baht),
      left,
      margin: sale ? Math.round((left / sale) * 1000) / 10 || 0 : null,
      returnLoss: satang(leftAt(1).left - left),
    },
  };
}

export const money = (value: number) => value.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 });

export function titleOf(profit: Profit | null): string {
  if (!profit) return "ใส่ให้ครบ แล้วผลจะขึ้นตรงนี้";
  if (profit.left === 0) return "เท่าทุนพอดี ไม่เหลือกำไร";
  return profit.left > 0 ? `เหลือ ${money(profit.left)} บาทต่อออเดอร์` : `ขาดทุน ${money(-profit.left)} บาทต่อออเดอร์`;
}

export const topLine = ({ top }: Profit) => (top.length ? `กินเงินมากที่สุด: ${top.map(({ name }) => name).join(" และ ")}` : "ไม่มีต้นทุน");
