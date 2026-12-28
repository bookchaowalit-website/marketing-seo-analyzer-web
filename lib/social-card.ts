/** Shared 1200x630 social card (public/og.png, made with the `art` CLI card template). The Thai tools have one each. */
export const OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: "SEO Check: Paste an HTML snapshot and read six basic on-page SEO checks." } as const;

export const STORE_IMAGE = { ...OG_IMAGE, url: "/og-store-check.png", alt: "ตรวจร้านออนไลน์ฟรี ใส่ลิงก์ร้าน รับคะแนนและเรื่องที่ควรแก้ก่อน" } as const;
export const LINE_IMAGE = { ...OG_IMAGE, url: "/og-line-check.png", alt: "เช็กบอท LINE ฟรี ตั้งแต่ 1 ก.พ. 2027 ตอบกลับฟรีเดือนละ 25,000 ข้อความ" } as const;
export const ORDER_IMAGE = { ...OG_IMAGE, url: "/og-order-profit.png", alt: "ขาย 1 ออเดอร์ เหลือเงินเท่าไร เครื่องคิดฟรีสำหรับร้านบนมาร์เก็ตเพลส" } as const;
type Picture = { url: string; width: number; height: number; alt: string };

/** Crawlers cannot fetch an image from a loopback or plain-http origin, so those builds announce no image card. */
export function isShareableOrigin(url: string): boolean {
  const { protocol, hostname } = new URL(url);
  const loopback = hostname === "localhost" || hostname.endsWith(".localhost") || hostname === "[::1]" || /^127\./.test(hostname) || hostname === "0.0.0.0";
  return protocol === "https:" && !loopback;
}

/** Image fields the root openGraph / twitter metadata spreads in (a small text card when the origin is not shareable). */
export function socialCard(origin: string, image: Picture = OG_IMAGE) {
  return isShareableOrigin(origin)
    ? { openGraph: { images: [image] }, twitter: { card: "summary_large_image" as const, images: [{ url: image.url, alt: image.alt }] } }
    : { openGraph: { images: [] }, twitter: { card: "summary" as const, images: [] } };  // clear any image the layout already had
}
