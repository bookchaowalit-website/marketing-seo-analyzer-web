import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { CheckError, runCheck, type CheckProblem } from "@/lib/run-check";

export const runtime = "nodejs";
export const maxDuration = 30;

const allow = rateLimit({ max: 10, windowMs: 60_000 });

const MESSAGES: Record<CheckProblem, [number, string]> = {
  "bad-url": [400, "ลิงก์นี้ไม่ถูกต้อง ลองใส่แบบ myshop.com หรือ https://myshop.com/product"],
  unreachable: [422, "เปิดเว็บนี้ไม่ได้ ตรวจตัวสะกด และดูว่าเว็บเปิดให้คนทั่วไปเข้าได้"],
  timeout: [422, "เว็บนี้ตอบช้าเกินไป ลองใหม่อีกครั้ง ถ้ายังช้าอยู่ นี่คือเรื่องแรกที่ควรแก้"],
  refused: [422, "เว็บนี้ไม่ยอมให้ระบบตรวจเข้า หรือกำลังมีปัญหา จึงยังให้คะแนนไม่ได้"],
  "not-found": [422, "ไม่พบหน้านี้ (404) ลองใช้ลิงก์หน้าแรกของร้าน"],
  "off-limits": [422, "หน้านี้พาไปเว็บอื่น หรือเว็บขอไม่ให้ระบบเปิดหน้านี้ จึงไม่ได้ตรวจ"],
  "not-html": [422, "ลิงก์นี้ไม่ใช่หน้าเว็บ ลองใช้ลิงก์หน้าแรกหรือหน้าสินค้า"],
};

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const visitor = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!allow(visitor)) return fail(429, "ตรวจถี่เกินไป รอ 1 นาทีแล้วลองใหม่");
  let url: unknown;
  let ourPick = false;
  try {
    const body = (await request.json()) as { url?: unknown; ourPick?: unknown } | null;
    url = body?.url;
    ourPick = body?.ourPick === true;
  } catch {
    url = undefined;
  }
  if (typeof url !== "string") return fail(...MESSAGES["bad-url"]);
  try {
    return NextResponse.json({ report: await runCheck(url, { ourPick }) }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof CheckError) return fail(...MESSAGES[error.problem]);
    throw error;
  }
}
