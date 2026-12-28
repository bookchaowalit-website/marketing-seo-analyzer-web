import type { Metadata } from "next";
import { ORIGIN } from "@/lib/site";
import { ORDER_IMAGE, socialCard } from "@/lib/social-card";
import "../line-check/line-check.css";
import "./order-profit.css";

const card = socialCard(ORIGIN, ORDER_IMAGE);
const title = "ขาย 1 ออเดอร์ เหลือเงินเท่าไร | Bookchaowalit";
const description = "สำหรับร้านบนมาร์เก็ตเพลส ใส่ยอดขาย ต้นทุน ค่าที่ถูกหัก ค่าโฆษณา ค่าส่ง และอัตราตีกลับ แล้วดูเงินที่เหลือต่อออเดอร์ ฟรี ไม่ต้องสมัคร";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/order-profit" },
  openGraph: { type: "website", url: "/order-profit", locale: "th_TH", title, description, ...card.openGraph },
  twitter: card.twitter,
};

/** Shares the LINE check's form look (`.lc`). */
export default function OrderProfitLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="lc">{children}</div>;
}
