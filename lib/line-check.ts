// LINE's Reply API price rules from 1 February 2027 (2570), as announced for Thailand on 9 November 2026. When LINE
// changes the announcement, change these figures, CHECKED_ON and the tests together.
export const SOURCE_URL = "https://lineforbusiness.com/th/news/20261030-WJF";
/** Registration opened with this second announcement, on 21 December 2026. */
export const REGISTER_NEWS_URL = "https://lineforbusiness.com/th/news/20261221";
export const REGISTER_URL = "https://lin.ee/PAVvHiq";
export const CHECKED_ON = "25 ธ.ค. 2026";
export const FREE_MESSAGES = 25_000;
export const UNLIMITED_BAHT = 5_000;
/** Above this the month is close enough to the free limit that one busy week can pass it. */
export const NEAR_MESSAGES = 20_000;
/** The longest month, so an estimate from a daily figure is not too low. */
export const DAYS = 31;
/** Largest figure a field takes; a bigger one is a typing slip. */
export const MAX_COUNT = 10_000_000;

export const USES = [
  { id: "bot", name: "แชทบอทหรือ AI ตอบลูกค้า", affected: true },
  { id: "center", name: "ระบบรวมแชทหรือ CRM ที่ตอบผ่าน LINE", affected: true },
  { id: "automation", name: "ระบบจองคิว หรือระบบที่ต่อผ่าน n8n", affected: true },
  { id: "beacon", name: "LINE Beacon ที่ส่งข้อความตอบกลับ", affected: true },
  { id: "manager", name: "ข้อความตอบกลับอัตโนมัติที่ตั้งใน LINE OA Manager", affected: false },
] as const;
export type UseId = (typeof USES)[number]["id"];

export const FIELDS = {
  known: "ข้อความตอบกลับต่อเดือน",
  people: "ลูกค้าที่ทักมาต่อวัน (คน)",
  replies: "บอทตอบต่อลูกค้า 1 คน (ครั้ง)",
  groups: "จำนวนกลุ่มที่มีบอท",
  members: "สมาชิกต่อกลุ่ม (คน)",
  groupReplies: "บอทตอบต่อกลุ่มต่อวัน (ครั้ง)",
} as const;
export type FieldId = keyof typeof FIELDS;
export type Mode = "estimate" | "known";
export type Answers = { uses: UseId[]; mode: Mode; values: Record<FieldId, string> };

export const EMPTY: Answers = { uses: [], mode: "estimate", values: { known: "", people: "", replies: "", groups: "", members: "", groupReplies: "" } };
/** A made-up shop: its one group is what takes it past the free part. */
export const SAMPLE: Answers = { uses: ["bot"], mode: "estimate", values: { known: "", people: "120", replies: "6", groups: "1", members: "40", groupReplies: "10" } };

/** "1,200" and "๑๒๐๐" are 1200, an empty field is 0, and anything that is not a whole count is null. */
export function toCount(text: string): number | null {
  const plain = text.trim().replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - 0x0e50));
  if (!plain) return 0;
  if (!/^(\d+|\d{1,3}(,\d{3})+)$/.test(plain)) return null;
  const count = Number(plain.replaceAll(",", ""));
  return count <= MAX_COUNT ? count : null;
}

export const fieldsOf = (mode: Mode): FieldId[] => (mode === "known" ? ["known"] : ["people", "replies", "groups", "members", "groupReplies"]);

export type Verdict = "ask" | "none" | "free" | "near" | "over";
export type LineResult = {
  verdict: Verdict;
  direct: number;
  group: number;
  total: number;
  baht: number;
  /** Messages a month to cut before the free part is enough (0 when it already is). */
  excess: number;
  bad: FieldId[];
  /** Empty fields of a half-filled set: counting them as 0 would make the month look free. */
  missing: FieldId[];
  /** False for a known monthly total, which does not say how much of it is groups. */
  split: boolean;
};

/** Fields that only mean something together. */
const SETS: Record<Mode, FieldId[][]> = { known: [["known"]], estimate: [["people", "replies"], ["groups", "members", "groupReplies"]] };

export function checkLine({ uses, mode, values }: Answers): LineResult {
  const bad = fieldsOf(mode).filter((id) => toCount(values[id]) === null);
  const filled = (id: FieldId) => values[id].trim() !== "";
  const started = SETS[mode].filter((set) => set.some(filled));
  const missing = started.flat().filter((id) => !filled(id));
  const count = (id: FieldId) => toCount(values[id]) ?? 0;
  // LINE counts recipients: one per reply in a private chat, every member per reply in a group.
  const direct = mode === "known" ? count("known") : count("people") * count("replies") * DAYS;
  const group = mode === "known" ? 0 : count("groups") * count("members") * count("groupReplies") * DAYS;
  const total = direct + group;
  const base = { direct, group, total, baht: 0, excess: 0, bad, missing, split: mode === "estimate" };
  const affected = USES.some((use) => use.affected && uses.includes(use.id));
  if (uses.length && !affected) return { ...base, direct: 0, group: 0, total: 0, verdict: "none" };
  if (!affected || bad.length || missing.length || !started.length) return { ...base, verdict: "ask" };
  if (total > FREE_MESSAGES) return { ...base, verdict: "over", baht: UNLIMITED_BAHT, excess: total - FREE_MESSAGES };
  return { ...base, verdict: total > NEAR_MESSAGES ? "near" : "free" };
}

export const TITLE: Record<Verdict, string> = {
  ask: "ตอบสองข้อนี้ แล้วผลจะขึ้นตรงนี้",
  none: "ไม่กระทบ ใช้ต่อได้ตามเดิม",
  free: "อยู่ในส่วนฟรี แต่ยังต้องลงทะเบียน",
  near: "ยังฟรี แต่ใกล้เต็มแล้ว",
  over: "เกินส่วนฟรี ต้องลดหรือจ่ายเพิ่ม",
};

const n = (value: number) => value.toLocaleString("en-US");
const REGISTER = "ลงทะเบียนใช้ Reply API กับ LINE แต่เนิ่น ๆ เพราะต้องรอตรวจ อยู่ในส่วนฟรีไม่ต้องซื้อแพ็กเกจ ถ้ามีเอเจนซีดูแลบัญชีอยู่ ให้ติดต่อเอเจนซีนั้น";
/** The figures only hold for bots that answer with the Reply API; the visitor often does not know which one theirs uses. */
export const ASSUMES = "คิดจากบอทที่ตอบด้วย Reply API ถ้าบอทส่งแบบ Push API ข้อความจะไปนับในโควตาแพ็กเกจ LINE OA แทน ไม่แน่ใจให้ถามคนทำบอท";
const MEASURE = "ดูตัวเลขจริงใน LINE OA Manager เมนู Insight แล้วเลือก Message";

/** What to do next, most useful first. */
export function steps(result: LineResult): string[] {
  const { verdict, group, direct, excess, total } = result;
  if (verdict === "ask") return [];
  if (verdict === "none") return ["ไม่ต้องทำอะไรเพิ่ม", "ถ้าวันหน้าต่อแชทบอท ระบบรวมแชท หรือ n8n ให้กลับมาเช็กใหม่"];
  if (verdict === "free") return [REGISTER, MEASURE];
  if (verdict === "near") return [REGISTER, `${MEASURE} ทุกสัปดาห์ เพราะเหลือที่ว่างอีก ${n(FREE_MESSAGES - total)} ข้อความ`, "เตรียมวิธีลดข้อความไว้ก่อนถึงช่วงขายดี"];
  const cut = Math.ceil((excess / total) * 100);
  return [
    `ลดอย่างน้อย ${n(excess)} ข้อความต่อเดือน หรือราว ${cut}% ถ้าอยากอยู่ในส่วนฟรี`,
    ...(group > 0 ? [`เริ่มจากในกลุ่ม ให้บอทตอบเฉพาะตอนถูกเรียก เพราะตอบ 1 ครั้งนับเท่าจำนวนสมาชิก ตอนนี้กลุ่มใช้ไป ${n(group)} ข้อความ`] : []),
    ...(direct > 0 ? ["คำถามที่คำตอบเหมือนเดิมทุกครั้ง ย้ายไปตั้งเป็นข้อความอัตโนมัติใน LINE OA Manager ซึ่งไม่นับรวม", "รวมคำตอบสั้น ๆ หลายครั้งให้เหลือครั้งเดียว"] : []),
    `ถ้าลดไม่ได้ แพ็กเกจไม่จำกัดราคา ${n(UNLIMITED_BAHT)} บาทต่อเดือน สมัครผ่าน Sellsuki หรือเอเจนซีที่ดูแลบัญชีอยู่`,
    REGISTER,
  ];
}

export function formatLineReport(result: LineResult, sample: boolean): string {
  const lines = [`ผลเช็ก Reply API ของ LINE${sample ? " (ตัวอย่าง)" : ""}`, TITLE[result.verdict]];
  const answered = result.verdict !== "ask" && result.verdict !== "none";
  if (answered) lines.push(`ข้อความต่อเดือน: ${n(result.total)}${result.split ? ` (แชทส่วนตัว ${n(result.direct)}, กลุ่ม ${n(result.group)})` : ""}`, `ค่าใช้จ่ายที่คาด: ${n(result.baht)} บาทต่อเดือน`, ASSUMES);
  lines.push(...steps(result).map((step, index) => `${index + 1}. ${step}`), ...(answered ? [`ลงทะเบียนกับ LINE (บัญชีที่ไม่มีเอเจนซีดูแล): ${REGISTER_URL}`] : []), `ที่มา: ${SOURCE_URL} (ตรวจเมื่อ ${CHECKED_ON})`);
  return lines.join("\n");
}
