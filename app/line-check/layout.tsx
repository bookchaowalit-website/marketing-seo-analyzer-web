import type { Metadata } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import { socialCard } from "@/lib/social-card";
import "../store-check/store-check.css";
import "./line-check.css";

const thai = Noto_Sans_Thai({ variable: "--font-thai", subsets: ["thai"], display: "swap" });
const card = socialCard("https://seo-analyzer.bookchaowalit.com");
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
  return <div lang="th" className={`${thai.variable} sc lc`}>{children}</div>;
}
