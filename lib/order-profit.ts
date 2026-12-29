// What is left of one marketplace order. Everything is per order sent, averaged over the returns, and worked out in the browser.

export const FIELDS = {
  sale: "ยอดขายต่อออเดอร์ (บาท)",
  cost: "ต้นทุนสินค้าต่อออเดอร์ (บาท)",
  charge: "ค่าที่แพลตฟอร์มหัก (% ของยอดขาย)",
  ads: "ค่าโฆษณาต่อออเดอร์ (บาท)",
  shipping: "ค่าแพ็กและค่าส่งที่คุณจ่าย (บาท)",
  returns: "อัตราตีกลับหรือคืนสินค้า (%)",
} as const;
export type FieldId = keyof typeof FIELDS;
export type Values = Record<FieldId, string>;
export const FIELD_IDS = Object.keys(FIELDS) as FieldId[];
export const EMPTY: Values = { sale: "", cost: "", charge: "", ads: "", shipping: "", returns: "" };

/** Largest figure a baht field takes; a bigger one is a typing slip. */
export const MAX_BAHT = 10_000_000;
const PERCENT: readonly FieldId[] = ["charge", "returns"];

export const ASSUMPTIONS = [
  "อัตราตีกลับ คือ จากออเดอร์ที่ส่ง 100 ออเดอร์ มีกี่ออเดอร์ที่ตีกลับหรือคืนเงิน",
  "ออเดอร์ที่ตีกลับ: ไม่ได้เงินค่าสินค้าเลย แต่ค่าโฆษณา ค่าแพ็ก และค่าส่งที่จ่ายไปแล้ว เสียไปทั้งหมด",
  "ถือว่าแพลตฟอร์มไม่หักค่าจากออเดอร์ที่คืนเงิน และของกลับมาครบ ขายต่อได้ จึงไม่เสียต้นทุนสินค้า",
  "ถ้าของเสียหาย มีค่าส่งกลับ หรือแพลตฟอร์มไม่คืนค่าที่หัก เงินที่เหลือจริงจะน้อยกว่านี้",
  "ผลเป็นค่าเฉลี่ยต่อ 1 ออเดอร์ที่ส่ง ต้นทุนสินค้าและค่าที่ถูกหักจึงลดลงตามอัตราตีกลับ",
] as const;

/** "1,200.50", "๑๒๐๐" and "5%" (percent fields only) are numbers; anything else gets a reason in Thai; empty is null. */
export function readField(id: FieldId, text: string): { value: number } | { error: string } | null {
  const percent = PERCENT.includes(id);
  let plain = text.trim().replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - 0x0e50));
  if (percent) plain = plain.replace(/\s*%$/, "");
  if (!plain) return null;
  if (/^[-−]/.test(plain)) return { error: "ใส่เลขติดลบไม่ได้ ใส่ 0 ขึ้นไป" };
  if (!/^((\d+|\d{1,3}(,\d{3})+)(\.\d+)?|\.\d+)$/.test(plain)) return { error: "ใส่เป็นตัวเลขเท่านั้น" };
  const value = Number(plain.replaceAll(",", ""));
  if (percent && value > 100) return { error: "ใส่ได้ตั้งแต่ 0 ถึง 100" };
  if (!percent && value > MAX_BAHT) return { error: `ใส่ได้ไม่เกิน ${MAX_BAHT.toLocaleString("en-US")} บาท` };
  if (id === "sale" && value === 0) return { error: "ยอดขายต้องมากกว่า 0" };
  return { value };
}

export type CostId = "cost" | "charge" | "ads" | "shipping" | "returns";
export type Cost = { id: CostId; name: string; baht: number };
export type Result = {
  errors: Partial<Record<FieldId, string>>;
  missing: FieldId[];
  /** Null until all six figures can be read: an empty field counted as 0 would make the order look better than it is. */
  order: { left: number; state: "profit" | "even" | "loss"; costs: Cost[]; biggest: Cost[] } | null;
};

/** Satang, so that a float leftover is not shown as a profit or a loss. */
const satang = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function orderProfit(values: Values): Result {
  const errors: Result["errors"] = {};
  const missing: FieldId[] = [];
  const read = {} as Record<FieldId, number>;
  for (const id of FIELD_IDS) {
    const field = readField(id, values[id]);
    if (field === null) missing.push(id);
    else if ("error" in field) errors[id] = field.error;
    else read[id] = field.value;
  }
  if (missing.length || Object.keys(errors).length) return { errors, missing, order: null };

  const { sale, cost, charge, ads, shipping, returns } = read;
  const back = returns / 100;
  const kept = 1 - back;
  const costs: Cost[] = [
    { id: "cost", name: "ต้นทุนสินค้า", baht: cost * kept },
    { id: "charge", name: "ค่าที่แพลตฟอร์มหัก", baht: sale * (charge / 100) * kept },
    { id: "ads", name: "ค่าโฆษณา", baht: ads },
    { id: "shipping", name: "ค่าแพ็กและค่าส่ง", baht: shipping },
    { id: "returns", name: "ยอดขายที่หายเพราะตีกลับ", baht: sale * back },
  ];
  const left = satang(sale - costs.reduce((sum, item) => sum + item.baht, 0)) || 0; // no "-0"
  const rounded = costs.map((item) => ({ ...item, baht: satang(item.baht) }));
  const most = Math.max(...rounded.map((item) => item.baht));
  const state = left > 0 ? "profit" : left < 0 ? "loss" : "even";
  return { errors, missing, order: { left, state, costs: rounded, biggest: most > 0 ? rounded.filter((item) => item.baht === most) : [] } };
}

export const baht = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });
