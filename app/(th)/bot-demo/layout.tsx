import type { Metadata } from "next";
import { ORIGIN } from "@/lib/site";
import { socialCard } from "@/lib/social-card";
import "./bot-demo.css";

const card = socialCard(ORIGIN);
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
  return <div className="bd">{children}</div>;
}
