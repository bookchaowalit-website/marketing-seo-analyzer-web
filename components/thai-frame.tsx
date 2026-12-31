import Link from "next/link";
import { TOP_HEIGHT_SCRIPT } from "./dashboard-shell";
import { CONTACT, SOURCE } from "@/lib/site";

/** The Dashboard shell's top bar and footer in Thai. The shell itself is a copy shared with other apps, so it stays as it is. */
export function ThaiTop({ name }: { name: string }) {
  return (
    <header className="ds-top">
      <script dangerouslySetInnerHTML={{ __html: TOP_HEIGHT_SCRIPT }} />
      <div className="ds-brand">{name}<small>ฟรี ไม่ต้องสมัคร</small></div>
      <nav aria-label="เมนูหลัก">
        <a href={CONTACT}>ติดต่อ</a>
      </nav>
    </header>
  );
}

export function ThaiFoot() {
  return (
    <footer className="ds-foot">
      <Link href="/store-check">ตรวจร้านออนไลน์</Link>
      <Link href="/line-check">เช็กบอท LINE</Link>
      <Link href="/profit-check">กำไรต่อออเดอร์</Link>
      <a href={CONTACT}>ติดต่อ</a>
      <a href="https://bookchaowalit.com/privacy">ความเป็นส่วนตัว</a>
      <a href={SOURCE}>ซอร์สโค้ด</a>
      <a href="https://monitor.bookchaowalit.com/">สถานะระบบ</a>
    </footer>
  );
}
