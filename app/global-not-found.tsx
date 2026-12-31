import type { Metadata } from "next";
import Link from "next/link";
import { archivo, thai, preloadFonts } from "./fonts";
import "./globals.css";
import "./(th)/thai.css";
import { ThaiFoot, ThaiTop } from "@/components/thai-frame";

export const metadata: Metadata = { title: "ไม่พบหน้านี้ | Bookchaowalit" };

/** With two root layouts there is no single one to wrap an unknown address, so this page brings its own <html> (next.config.ts, globalNotFound). */
export default function GlobalNotFound() {
  preloadFonts(archivo, thai);
  return (
    <html lang="th" className={`${archivo.variable} ${thai.variable}`}>
      <body className="sc">
        <div className="ds">
          <a className="ds-skip" href="#main">ข้ามไปเนื้อหา</a>
          <ThaiTop name="ตรวจเว็บ" tool="store-check" section="seo" />
          <main id="main" tabIndex={-1} className="ds-main">
            <div className="ds-head"><div><h1>ไม่พบหน้านี้</h1><p>ลิงก์อาจเปลี่ยนไปแล้ว ลองเริ่มจากเครื่องมือเหล่านี้</p></div></div>
            <section className="ds-panel" aria-label="เครื่องมือ">
              <ul className="sc-tools">
                <li><Link className="sc-link" href="/store-check">ตรวจร้านออนไลน์</Link><span>ใส่ลิงก์ร้าน แล้วดูว่าควรแก้อะไรก่อน</span></li>
                <li><Link className="sc-link" href="/line-check">เช็กบอท LINE</Link><span>ดูว่าบอทต้องจ่ายเพิ่มไหมตั้งแต่ 1 ก.พ. 2027</span></li>
                <li><Link className="sc-link" href="/" hrefLang="en">ตรวจ SEO จาก HTML</Link><span>สำหรับคนทำเว็บ หน้าภาษาอังกฤษ</span></li>
              </ul>
            </section>
          </main>
          <ThaiFoot />
        </div>
      </body>
    </html>
  );
}
