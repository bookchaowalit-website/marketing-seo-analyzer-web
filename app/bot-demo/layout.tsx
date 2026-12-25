import type { Metadata } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import { socialCard } from "@/lib/social-card";
import "../store-check/store-check.css";
import "./bot-demo.css";

const thai = Noto_Sans_Thai({ variable: "--font-thai", subsets: ["thai"], display: "swap" });
const card = socialCard("https://seo-analyzer.bookchaowalit.com");
const title = "ลองบอทตอบแชตร้านค้า | Bookchaowalit";
const description = "พิมพ์ถามบอทตัวอย่าง แก้คำตอบให้เป็นของร้านคุณ แล้วดูว่าบอทตอบอะไรเอง และส่งเรื่องไหนให้คน ไม่ต้องสมัคร";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/bot-demo" },
  openGraph: { type: "website", url: "/bot-demo", locale: "th_TH", title, description, ...card.openGraph },
  twitter: card.twitter,
};

export default function BotDemoLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div lang="th" className={`${thai.variable} sc bd`}>{children}</div>;
}
