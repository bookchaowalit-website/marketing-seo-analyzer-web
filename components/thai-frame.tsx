import Link from "next/link";
import { TOP_HEIGHT_SCRIPT } from "./dashboard-shell";
import { SOURCE, serviceLink } from "@/lib/site";

/** The Dashboard shell's top bar and footer in Thai. The shell itself is a copy shared with other apps, so it stays as it is. */
export function ThaiTop({ name, tool, section }: { name: string; tool: "store-check" | "line-check"; section: "seo" | "chatbot" }) {
  return (
    <header className="ds-top">
      <script dangerouslySetInnerHTML={{ __html: TOP_HEIGHT_SCRIPT }} />
      <div className="ds-brand">{name}<small>ฟรี ไม่ต้องสมัคร</small></div>
      <nav aria-label="เมนูหลัก">
        <a href={serviceLink(tool, section, "menu")}>บริการและราคา</a>
      </nav>
    </header>
  );
}

export function ThaiFoot() {
  return (
    <footer className="ds-foot">
      <Link href="/store-check">ตรวจร้านออนไลน์</Link>
      <Link href="/line-check">เช็กบอท LINE</Link>
      <a href="https://bookchaowalit.com/th/contact">ติดต่อ</a>
      <a href="https://bookchaowalit.com/privacy">ความเป็นส่วนตัว</a>
      <a href={SOURCE}>ซอร์สโค้ด</a>
      <a href="https://monitor.bookchaowalit.com/">สถานะระบบ</a>
    </footer>
  );
}
