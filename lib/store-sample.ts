import { parseRobots } from "@/lib/robots";
import { checkStore, type StoreReport } from "@/lib/store-check";

// A made-up shop with ordinary mistakes, so a visitor can see a result before typing their own link.
const HTML = `<html lang="th"><head><title>หน้าแรก</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta property="og:title" content="ร้านแก้วบ้านดิน"></head>
<body><h1>แก้วเซรามิกทำมือ จากเตาเผาเล็ก ๆ ของเรา</h1><img src="/1.jpg" alt="แก้วเซรามิกสีฟ้า"><img src="/2.jpg"><img src="/3.jpg">
<p>${"แก้วทุกใบปั้นด้วยมือ สีเคลือบต่างกันเล็กน้อย ใช้ได้กับเครื่องล้างจานและไมโครเวฟ เหมาะเป็นของขวัญ ".repeat(4)}</p>
<p>แก้วกาแฟ 350 มล. 390 บาท</p><a href="/shop">สั่งซื้อแก้ว</a><a href="/contact">ติดต่อเรา</a></body></html>`;

export function sampleReport(): StoreReport {
  return checkStore({ url: "https://shop.example/", html: HTML, bytes: HTML.length, truncated: false, ms: 640, xRobots: "", robots: parseRobots("User-agent: *\nDisallow: /cart"), sitemap: "missing" });
}
