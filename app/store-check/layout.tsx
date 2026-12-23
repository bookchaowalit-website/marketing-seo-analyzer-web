import type { Metadata } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import { socialCard } from "@/lib/social-card";
import "./store-check.css";

const thai = Noto_Sans_Thai({ variable: "--font-thai", subsets: ["thai"], display: "swap" });
const card = socialCard("https://seo-analyzer.bookchaowalit.com");
const title = "ตรวจร้านออนไลน์ฟรี รู้ว่าต้องแก้อะไรก่อน | Bookchaowalit";
const description = "ใส่ลิงก์ร้าน รับคะแนนและ 3 เรื่องที่ควรแก้ก่อน ทั้งการค้นเจอบน Google การอ่านของ AI ความพร้อมขาย และการวัดผล ไม่ต้องสมัคร";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/store-check" },
  openGraph: { type: "website", url: "/store-check", locale: "th_TH", title, description, ...card.openGraph },
  twitter: card.twitter,
};

export default function StoreCheckLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div lang="th" className={`${thai.variable} sc`}>{children}</div>;
}
