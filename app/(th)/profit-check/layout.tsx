import type { Metadata } from "next";
import { ORIGIN } from "@/lib/site";
import { socialCard } from "@/lib/social-card";
import "../line-check/line-check.css"; // the same form and result, so the same classes

const card = socialCard(ORIGIN);
const title = "คำนวณกำไรต่อออเดอร์ ขายของออนไลน์ | Bookchaowalit";
const description = "ใส่ราคาขาย ต้นทุน ค่าธรรมเนียม ค่าโฆษณา ค่าส่ง และอัตราคืนสินค้า แล้วดูว่าเหลือกี่บาทต่อออเดอร์ และอะไรกินเงินมากที่สุด ไม่ต้องสมัคร";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/profit-check" },
  openGraph: { type: "website", url: "/profit-check", locale: "th_TH", title, description, ...card.openGraph },
  twitter: card.twitter,
};

export default function ProfitCheckLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="lc">{children}</div>;
}
