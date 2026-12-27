import type { Metadata } from "next";
import { ORIGIN } from "@/lib/site";
import { LINE_IMAGE, socialCard } from "@/lib/social-card";
import "./line-check.css";

const card = socialCard(ORIGIN, LINE_IMAGE);
const title = "เช็กค่าใช้จ่ายบอท LINE ก่อน 1 ก.พ. 2027 | Bookchaowalit";
const description = "Reply API ของ LINE ฟรี 25,000 ข้อความต่อเดือน ใส่ตัวเลขร้านคุณ แล้วดูว่าเกินไหม ต้องจ่ายเท่าไร และควรลดตรงไหนก่อน ไม่ต้องสมัคร";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/line-check" },
  openGraph: { type: "website", url: "/line-check", locale: "th_TH", title, description, ...card.openGraph },
  twitter: card.twitter,
};

export default function LineCheckLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="lc">{children}</div>;
}
