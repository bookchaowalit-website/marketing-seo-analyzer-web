// Store check: what a shop owner should fix on one page so that people find it, trust it and buy. Pure scoring over a page
// that was already fetched; every result comes from the HTML the server sent, never from a guess about rankings or sales.
import { isAllowed, type Robots } from "@/lib/robots";
import { scanPage } from "@/lib/page-scan";
import { pickPages } from "@/lib/site-pages";
import { parseAttributes } from "@/lib/seo";

export type State = "pass" | "warn" | "fail" | "na";
export type Group = "found" | "ai" | "buy" | "measure";
export type Item = { id: string; group: Group; name: string; state: State; weight: number; detail: string; why: string; fix: string };
export type StoreReport = { url: string; score: number; groups: { id: Group; name: string; score: number | null }[]; items: Item[]; top: string[]; truncated: boolean; /** Other pages of the same shop that can be checked next. */ more: string[] };

/** `robots`: null when the file could not be read; an absent file is an empty rule set. `xhtml`: sent as XHTML, where "/>" ends any tag. */
export type PageInput = { url: string; html: string; xhtml?: boolean; bytes: number; truncated: boolean; ms: number; xRobots: string; robots: Robots | null; sitemap: "declared" | "found" | "missing" | "unknown" };

export const GROUPS: { id: Group; name: string; about: string }[] = [
  { id: "found", name: "ค้นเจอบน Google", about: "Google เปิดหน้านี้ได้และรู้ว่าขายอะไร" },
  { id: "ai", name: "พร้อมให้ AI อ่าน", about: "AI ที่ลูกค้าใช้หาของ อ่านข้อมูลร้านได้" },
  { id: "buy", name: "ชวนให้ซื้อ", about: "คนที่เข้ามาแล้วกล้าซื้อและทักได้ทันที" },
  { id: "measure", name: "วัดผลได้", about: "รู้ว่าลูกค้ามาจากไหน เงินโฆษณาไม่หายเปล่า" },
];

const AI_CRAWLERS = [["OAI-SearchBot", "ChatGPT"], ["PerplexityBot", "Perplexity"], ["Claude-SearchBot", "Claude"]] as const;
const SHOP_TYPES = /^(Product|ProductGroup|Offer|AggregateOffer|Organization|OnlineStore|OnlineBusiness|Store|LocalBusiness|Restaurant|.*Store)$/;
/** The same chats written inside a script, for shops whose chat button is added by a widget. */
const CHAT_IN_SCRIPT = /^https?:\/\/(?:line\.me\/(?:R\/)?(?:ti\/p\/)[@~%\w]|page\.line\.me\/[@\w]|lin\.ee\/\w|m\.me\/\w|(?:www\.)?messenger\.com\/t\/\w|wa\.me\/\d|api\.whatsapp\.com\/send\/?\?(?:[^#]*&)?phone=\d)/i;
const CHAT_HOST = /(?:^|\.)(?:line\.me|lin\.ee|m\.me|messenger\.com|wa\.me|whatsapp\.com)$/;
const SHARE_PATH = /\/share\b|^\/R\/msg\b/i;
// "รับซื้อ" (we buy) and a bare cart icon are not an invitation to buy.
const BUY = /ช[้็]อปเลย|(?<!รับ)ซื้อ|(?:ใส่|ลง)ตะกร้า|หยิบใส่|จอง|ใบเสนอราคา|นัดหมาย|ปรึกษา|ทักแชท|แอดไลน์|สมัคร|add to (?:cart|bag)|buy now|shop now|order now|checkout|book now|get a quote/i;
// A guide about buying ("วิธีสั่งซื้อ", order terms, order history) does not start a purchase.
// Joining the staff or a newsletter is not buying, though "สมัครเรียน" and "สมัครงานสัมมนา" (an event) are.
const JOIN_FREE = /สมัคร(?:รับข่าวสาร|รับจดหมายข่าว|(?:เป็น)?(?:สมาชิก|ใหม่)\s*(?:ฟรี|free)(?!\s*(?:ค่า|จัดส่ง|ส่ง)))/gi;
/** A job, unless the button names a price to pay: "สมัครงาน Expo 500 บาท". */
const JOB = /สมัครงาน(?=กับ|ที่|ตำแหน่ง|ออนไลน์|พนักงาน|[^ก-๙]|$)(?!\s+(?:สัมมนา|อบรม|เสวนา|ประชุม|วิ่ง|แข่ง|แสดง|แฟร์|อีเวนต์|เวิร์ก))/g;
const WAGE = /เงินเดือน|รายได้|ค่าแรง|ค่าจ้าง/;
// An amount right after one of these words is a gift or a discount, not the price of joining: "สมัครสมาชิก รับคูปอง 100 บาท".
const GIFT = /(?:คูปอง|ลด(?:ทันที|เพิ่ม)?|โบนัส|(?<!บัตร)เครดิต|แต้ม|เงินคืน|รับ(?:ทันที|เงิน)?)\s*(?:มูลค่า|สูงสุด|อีก)?\s*(?:[฿$€£¥]|THB|USD)?\s*\d[\d,.]*\s*(?:บาท|ดอลลาร์|(?:[฿$€£¥]|THB|USD)(?!\s*\d))?/gi;
// A club may be free or paid. Only a price on the button itself tells; otherwise the report says it cannot know.
const JOIN_CLUB = /สมัคร(?:เป็น)?(?:สมาชิก|ใหม่)/g;
// "สั่งซื้อ" alone is too often part of a guide.
const BUY_IN_SCRIPT = /(?:ใส่|ลง)(?:ใน)?ตะกร้า|\badd to (?:cart|bag)\b|\bbuy now\b/gi;
const GUIDE = /วิธี|ขั้นตอน|เงื่อนไข|นโยบาย|ประวัติ|how to|policy|terms|history/i;
const PRICE = /(?:฿|\bTHB)\s?\d|\d\s?(?:บาท|฿|THB\b)|\d\.-|[$€£¥]\s?\d|\d\s?(?:[$€£¥]|USD\b|ดอลลาร์)|\bUSD\s?\d/i;
const POLICY = /คืนสินค้า|คืนเงิน|เปลี่ยนสินค้า|จัดส่ง|การส่งสินค้า|รับประกัน|refund|return|shipping|delivery|warranty/i;
const REVIEW = /รีวิว|เสียงจากลูกค้า|ความเห็นลูกค้า|ความคิดเห็นจากลูกค้า|testimonial/i;

const clip = (text: string, size = 90) => (text.length > size ? `${text.slice(0, size)}…` : text);
// "max-image-preview: none" is about pictures, not about hiding the page.
const blocksIndex = (value: string) => /\b(?:noindex|none)\b(?<!:\s*(?:noindex|none))/i.test(value);
const RULE_WITH_VALUE = /^(?:max-snippet|max-image-preview|max-video-preview|unavailable_after)$/i;

/** The X-Robots-Tag rules that Google follows. In "otherbot: nofollow, noindex" both rules belong to otherbot. */
function googleHeaderRules(xRobots: string): string {
  return xRobots.split("\n").flatMap((line) => {
    let forGoogle = true;
    return line.split(",").flatMap((part) => {
      const scope = /^\s*([\w-]+)\s*:(.*)$/.exec(part);
      const named = scope !== null && !RULE_WITH_VALUE.test(scope[1]);
      if (named) forGoogle = scope[1].toLowerCase() === "googlebot";
      return forGoogle ? [named ? scope[2] : part] : [];
    });
  }).join(",");
}

/** A phone link with a number, or a link whose own address (not one of its parameters) is a chat; "share to LINE" is not one. */
function opensChat(href: string, base: URL): boolean {
  if (/^tel:/i.test(href)) return href.replace(/\D/g, "").length >= 3;
  if (!URL.canParse(href, base)) return false;
  const link = new URL(href, base);
  return CHAT_HOST.test(link.hostname) && !/^(?:access|social-plugins)\.line\.me$/.test(link.hostname) && link.pathname !== "/" && !SHARE_PATH.test(link.pathname);
}

/** "unavailable_after: <date>" hides the page from Google once the date has passed; a date nobody can read hides nothing. */
function hasExpired(rules: string): boolean {
  return [...rules.matchAll(/unavailable_after\s*:\s*([^,]*(?:,\s*\d[^,]*)?)/gi)].some(([, date]) => Date.parse(date.trim()) < Date.now());
}

/** One that never ends stays, since it may only be text. */
const withoutHtmlComments = (html: string) => html.split("<!--").map((part, index) => (index > 0 && part.includes("-->") ? part.slice(part.indexOf("-->") + 3) : part)).join(" ");

/** A pattern that is used at once, as in "if (on) /x/.test(y)": after ")" a "/" may also divide. */
const USED_PATTERN = /^\/(?:\[(?:\\.|[^\]\\\n])+\]|\\.|[^/\\[\n])+\/[a-z]*\s*\.\s*(?:test|exec)\b/;

/** Leaves out the comments of a script, in one pass. Quoted text and patterns stay as they are. */
function withoutComments(source: string): string {
  const code = source.replace(/\r\n?/g, "\n");
  const kept: string[] = [];
  let quote = ""; // what ends the text or the /pattern/ we are in
  let inSet = false; // in the [set] of a pattern, where "/" does not end it
  let before = ""; // the last sign that is not a space
  const templates: number[] = []; // open "{" inside each `${...}` we are in
  let from = 0;
  for (let at = 0; at < code.length; at += 1) {
    const char = code[at];
    if (quote) {
      if (char === "\\") at += 1;
      else if (quote === "`" && char === "$" && code[at + 1] === "{") {
        templates.push(0);
        [quote, before] = ["", "{"];
        at += 1;
      }
      else if (char === "\n" ? quote !== "`" : char === quote && !inSet) [quote, inSet, before] = ["", false, char];
      else if (quote === "/") inSet = char === "[" || (inSet && char !== "]");
      continue;
    }
    const next = code[at + 1];
    if ((char === "/" && (next === "*" || next === "/")) || (char === "<" && code.startsWith("<!--", at))) {
      const end = code.indexOf(next === "*" ? "*/" : "\n", at + 2);
      kept.push(code.slice(from, at), " ");
      from = end < 0 ? code.length : next === "*" ? end + 2 : end;
      at = from - 1;
    } else if (char === '"' || char === "'" || char === "`" || (char === "/" && (before === "" || ("(,=:[!&|?{};+>".includes(before) && !/\+\+\s*$/.test(code.slice(Math.max(0, at - 12), at))) || /\b(?:return|typeof|case|throw|else|do|in|of|void|delete)\s*$/.test(code.slice(Math.max(0, at - 12), at)) || (before === ")" && USED_PATTERN.test(code.slice(at, at + 200)))))) quote = char;
    else if (char === "}" && templates.at(-1) === 0) {
      templates.pop();
      quote = "`";
    } else if (char.trim()) {
      before = char;
      if (templates.length > 0 && (char === "{" || char === "}")) templates[templates.length - 1] += char === "{" ? 1 : -1;
    }
  }
  return kept.join("") + code.slice(from);
}

export function groupScore(items: Item[]): number | null {
  const counted = items.filter((item) => item.state !== "na");
  const total = counted.reduce((sum, item) => sum + item.weight, 0);
  if (total === 0) return null;
  return Math.round((counted.reduce((sum, item) => sum + item.weight * (item.state === "pass" ? 1 : item.state === "warn" ? 0.5 : 0), 0) / total) * 100);
}

export function checkStore(page: PageInput): StoreReport {
  const scan = scanPage(page.html, page.xhtml);
  const url = new URL(page.url);
  const path = url.pathname + url.search;
  const meta = (key: string) => scan.metas.find((tag) => (tag.name ?? tag.property ?? "").toLowerCase() === key)?.content?.trim() ?? "";
  const items: Item[] = [];
  const add = (group: Group, id: string, weight: number, name: string, [state, detail]: [State, string], why: string, fix: string) => items.push({ id, group, weight, name, state, detail, why, fix });

  const metaRobots = scan.metas.filter((tag) => /^(robots|googlebot)$/i.test(tag.name ?? "")).map((tag) => tag.content ?? "").join(",");
  const googleOpen = page.robots ? isAllowed(page.robots, "Googlebot", path) : null;
  const headerRobots = googleHeaderRules(page.xRobots);
  const hidden = blocksIndex(metaRobots) || blocksIndex(headerRobots);
  const expired = hasExpired(metaRobots) || hasExpired(headerRobots);
  add("found", "indexable", 10, "Google เปิดหน้านี้ได้",
    hidden ? ["fail", "หน้านี้สั่งห้าม Google แสดงผล (noindex)"] : expired ? ["fail", "เลยวันที่ตั้งไว้ให้ Google เลิกแสดงหน้านี้แล้ว (unavailable_after)"] : googleOpen === false ? ["fail", "robots.txt ห้าม Google เข้าหน้านี้"] : googleOpen === null ? ["na", "อ่าน robots.txt ไม่ได้ จึงยังสรุปไม่ได้"] : ["pass", "ไม่พบคำสั่งห้าม"],
    "ถ้าปิดไว้ หน้านี้จะไม่ขึ้นบน Google แม้ทำอย่างอื่นดีหมด", "เอาคำสั่ง noindex, วันหมดอายุ (unavailable_after) หรือบรรทัด Disallow ที่ปิดหน้านี้ออก แล้วขอให้ Google เก็บหน้าใหม่ใน Search Console");

  const title = scan.title;
  add("found", "title", 7, "ชื่อหน้าบอกว่าขายอะไร",
    !title ? ["fail", "ไม่มีชื่อหน้า"] : title.length < 15 ? ["warn", `สั้นไป: “${title}”`] : title.length > 70 ? ["warn", `ยาว ${title.length} ตัวอักษร อาจถูกตัด: “${clip(title)}”`] : ["pass", `“${title}”`],
    "เป็นข้อความตัวใหญ่ที่คนเห็นและกดบน Google", "เขียนชื่อหน้าราว 15–70 ตัวอักษร: สินค้าหลัก + จุดเด่น + ชื่อร้าน");

  const description = meta("description");
  add("found", "description", 4, "คำโปรยใต้ชื่อหน้า",
    !description ? ["fail", "ไม่มีคำโปรย"] : description.length < 50 ? ["warn", `สั้นไป (${description.length} ตัวอักษร)`] : ["pass", clip(description)],
    "ช่วยให้คนเลือกกดร้านคุณแทนร้านข้าง ๆ", "เขียน 1–2 ประโยค บอกสินค้า จุดต่าง และเหตุผลที่ควรกดเข้ามา (Google อาจเลือกข้อความอื่นมาแสดงเองได้)");

  const h1 = scan.h1.filter(Boolean);
  add("found", "h1", 4, "หัวข้อหลักของหน้า", h1.length === 0 ? ["fail", "ไม่มีหัวข้อหลักที่เป็นตัวหนังสือ"] : ["pass", `“${clip(h1[0])}”`],
    "บอกทั้งคนและ Google ทันทีว่าหน้านี้เรื่องอะไร", "ใส่หัวข้อ (H1) เป็นตัวหนังสือจริง ไม่ใช่ตัวหนังสือในรูป");

  const { total, withAlt } = scan.images;
  add("found", "alt", 3, "คำอธิบายรูป", total === 0 ? ["na", "ไม่พบรูปในหน้า"] : [withAlt === total ? "pass" : withAlt / total >= 0.7 ? "warn" : "fail", `มีแล้ว ${withAlt} จาก ${total} รูป`],
    "ทำให้รูปสินค้ามีโอกาสขึ้นใน Google รูปภาพ และช่วยคนที่มองไม่เห็นรูป", "ใส่คำอธิบายสั้น ๆ (alt) ให้รูปสินค้าทุกรูป เช่น “แก้วเซรามิกสีฟ้า 350 มล.”");

  add("found", "sitemap", 3, "แผนผังเว็บให้ Google", page.sitemap === "declared" ? ["pass", "ระบุไว้ใน robots.txt"] : page.sitemap === "found" ? ["pass", "พบที่ /sitemap.xml"] : page.sitemap === "missing" ? ["warn", "ไม่พบในที่ที่ใช้กันทั่วไป"] : ["na", "ตรวจไม่ได้ในรอบนี้"],
    "ช่วยให้ Google เจอสินค้าใหม่ครบและเร็วขึ้น", "เปิดใช้ sitemap ในระบบร้าน แล้วส่งลิงก์ใน Search Console");

  const closed = page.robots ? AI_CRAWLERS.filter(([bot]) => !isAllowed(page.robots!, bot, path)).map(([, name]) => name) : [];
  add("ai", "ai-access", 5, "AI เข้ามาอ่านได้",
    !page.robots ? ["na", "อ่าน robots.txt ไม่ได้ จึงยังสรุปไม่ได้"] : closed.length === 0 ? ["pass", "ไม่ได้ปิดกั้น ChatGPT, Perplexity และ Claude"] : [closed.length === AI_CRAWLERS.length ? "fail" : "warn", `ปิดกั้นอยู่: ${closed.join(", ")}`],
    "ลูกค้าเริ่มถาม AI ก่อนซื้อ ถ้าปิดไว้ AI จะอ้างอิงร้านคุณได้ยาก", `อนุญาต ${AI_CRAWLERS.map(([bot]) => bot).join(", ")} ใน robots.txt (คนละตัวกับบอตที่เก็บข้อมูลไปฝึก AI)`);

  add("ai", "text", 6, "ข้อมูลอ่านได้โดยไม่ต้องรอสคริปต์", scan.text.length >= 600 ? ["pass", `มีข้อความราว ${scan.text.length.toLocaleString("en-US")} ตัวอักษร`] : [scan.text.length >= 200 ? "warn" : "fail", `มีข้อความแค่ ${scan.text.length} ตัวอักษร`],
    "บอตหลายตัวไม่เปิดสคริปต์ จึงเห็นเฉพาะข้อความที่ส่งมากับหน้าแรก", "ใส่ชื่อสินค้า ราคา และคำอธิบายเป็นตัวหนังสือในหน้า หรือให้ผู้ทำเว็บส่งเนื้อหามาจากเซิร์ฟเวอร์");

  const shopTypes = scan.schemaTypes.filter((type) => SHOP_TYPES.test(type));
  const broken = scan.brokenSchema ? ` และอีก ${scan.brokenSchema} ชุดเขียนผิดรูปแบบ จึงอ่านไม่ได้` : "";
  add("ai", "schema", 5, "ป้ายข้อมูลร้านและสินค้า",
    shopTypes.length ? [broken ? "warn" : "pass", `พบ ${shopTypes.slice(0, 4).join(", ")}${broken}`] : scan.schemaTypes.length ? ["warn", `มีแต่ ${clip(scan.schemaTypes.slice(0, 4).join(", "))} ยังไม่มีข้อมูลร้านหรือสินค้า${broken}`] : ["fail", scan.brokenSchema ? "มีแต่เขียนผิดรูปแบบ จึงอ่านไม่ได้" : "ไม่พบ"],
    "บอกเครื่องตรง ๆ ว่าอะไรคือราคา สต็อก และชื่อร้าน ทำให้ Google แสดงราคาในผลค้นหาได้", "เพิ่ม structured data แบบ Product ในหน้าสินค้า และ Organization หรือ LocalBusiness ในหน้าแรก");

  const questions = scan.h2.filter((heading) => /[?？]|ไหม|อย่างไร|ยังไง|เท่าไ|คำถามที่พบบ่อย|\bfaq\b/i.test(heading)).length;
  add("ai", "answers", 2, "มีคำตอบที่ลูกค้าถามบ่อย", questions || scan.schemaTypes.includes("FAQPage") || /คำถามที่พบบ่อย|\bFAQs?\b/i.test(scan.text) ? ["pass", "พบส่วนถาม–ตอบ"] : ["warn", "ไม่พบส่วนถาม–ตอบในหน้านี้"],
    "คำตอบสั้นและตรงคำถาม ทั้งคนและ AI หยิบไปใช้ได้ง่าย", "เพิ่มคำถามจริงจากแชท 3–5 ข้อ เช่น ส่งกี่วัน เปลี่ยนไซซ์ได้ไหม พร้อมคำตอบสั้น ๆ");

  const links = scan.anchors.filter((anchor) => anchor.href !== ""); // without an address there is nothing to press
  const code = scan.code.split("\f").map(withoutComments); // one script at a time
  const scripts = `${code.join("\n")}\n${scan.data}`.replaceAll("\\/", "/").replace(/\\u([\da-f]{4})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)));
  const drawnLater = scan.loading; // what is missing from the HTML may still be on the screen
  const later = "ไม่พบในโค้ดที่ส่งมาตอนแรก อาจโหลดทีหลังด้วยสคริปต์ ถ้าเห็นบนหน้าจอแล้ว ข้ามข้อนี้ได้";
  const chat = links.some((link) => opensChat(link.href, url));
  // Whole addresses: a share link may carry a chat address inside. An address in a script does not prove there is a button.
  const chatInScript = (scripts.match(/(?<![^"'`\s(])https?:\/\/[^\s"'`<>]+/gi) ?? []).some((link) => CHAT_IN_SCRIPT.test(link) && opensChat(link, url));
  const contact = links.some((link) => /^mailto:[^?]*@/i.test(link.href) || /ติดต่อ|contact/i.test(link.text));
  add("buy", "contact", 6, "ทักหรือโทรได้ในคลิกเดียว", chat ? ["pass", "พบลิงก์แชทหรือเบอร์ที่กดได้"] : chatInScript ? ["warn", "พบที่อยู่แชทในสคริปต์ แต่ยืนยันไม่ได้ว่ามีปุ่มให้กด ถ้าเห็นปุ่มบนหน้าจอแล้ว ข้ามข้อนี้ได้"] : contact ? ["warn", "มีหน้าติดต่อหรืออีเมล แต่ไม่พบลิงก์แชทหรือเบอร์ที่กดได้"] : drawnLater ? ["warn", later] : ["fail", "ไม่พบช่องทางติดต่อที่กดได้"],
    "ลูกค้าไทยจำนวนมากอยากถามก่อนซื้อ ยิ่งทักยากยิ่งหาย", "ใส่ปุ่ม LINE, Messenger หรือเบอร์โทรที่กดได้ ให้เห็นโดยไม่ต้องเลื่อนหา");

  const labels = [...scan.buttons, ...links.map((link) => link.text)].filter((text) => text.length <= 60 && !GUIDE.test(text)).map((text) => (PRICE.test(text) && !WAGE.test(text) ? text : text.replace(JOB, "")).replace(JOIN_FREE, ""));
  const action = labels.find((text) => BUY.test(PRICE.test(text.replace(GIFT, " ")) ? text : text.replace(JOIN_CLUB, "")));
  const club = labels.find((text) => text.search(JOIN_CLUB) >= 0);
  const buyInScript = [...scripts.matchAll(BUY_IN_SCRIPT)].some(({ index }) => {
    const before = scripts.slice(Math.max(0, index - 120), index).replace(/<\/?(?:strong|b|em|i|u|span|mark|small)\b[^<>]*>/gi, "").replace(/(?<=\p{L}\s)\\?["'`]$/u, ""); // How to "Add to cart"
    return !GUIDE.test(before.split(/(?<!\\)["'`]|[<>\n]/).pop() ?? ""); // a guide, not a button
  });
  add("buy", "action", 6, "ปุ่มชวนซื้อหรือจอง", action ? ["pass", `พบ “${action}”`] : drawnLater || buyInScript ? ["warn", later] : club ? ["warn", `พบแต่ “${club.trim()}” ถ้าเป็นการสมัครแบบเสียเงิน ข้ามข้อนี้ได้ ถ้าไม่ใช่ ควรมีปุ่มซื้อหรือจอง`] : ["fail", "ไม่พบปุ่มที่ชวนให้ทำขั้นต่อไป"],
    "คนที่สนใจแล้วต้องรู้ทันทีว่ากดตรงไหนต่อ", "ใส่ปุ่มหลักหนึ่งปุ่มที่บอกชัด เช่น “สั่งซื้อ” “จองคิว” หรือ “ขอใบเสนอราคา”");

  const price = PRICE.test(scan.text.replace(GIFT, " ")) || scan.schemaPrice;
  add("buy", "price", 4, "เห็นราคา", price ? ["pass", "พบราคาในหน้า"] : ["warn", drawnLater ? later : "ไม่พบราคาในหน้านี้"],
    "ไม่เห็นราคา หลายคนจะไปเทียบร้านอื่นก่อน", "ใส่ราคา หรืออย่างน้อย “เริ่มต้น … บาท” (ถ้าหน้านี้ไม่ใช่หน้าขาย ให้ลองตรวจลิงก์หน้าสินค้าแทน)");

  const review = REVIEW.test(scan.text) || scan.saysReview || scan.schemaTypes.some((type) => /^(AggregateRating|Review)$/.test(type));
  add("buy", "reviews", 4, "มีรีวิวจากลูกค้า", review ? ["pass", "พบส่วนที่พูดถึงรีวิว"] : ["warn", "ไม่พบรีวิวในหน้านี้"],
    "คนที่ยังไม่รู้จักร้าน เชื่อคำของลูกค้าคนอื่นมากกว่าคำโฆษณา", "วางรีวิวจริง 2–3 ข้อความใกล้ปุ่มซื้อ (ใช้รีวิวจริงที่ลูกค้าอนุญาตเท่านั้น)");

  const policy = scan.anchors.some((anchor) => POLICY.test(anchor.text) || POLICY.test(anchor.href)) || POLICY.test(scan.text);
  add("buy", "policy", 3, "บอกเรื่องส่งและคืนของ", policy ? ["pass", "พบข้อมูลการส่ง คืน หรือรับประกัน"] : ["warn", "ไม่พบในหน้านี้"],
    "ตอบข้อกังวลก่อนจ่ายเงิน: กี่วันถึง เสียหายทำยังไง", "ใส่ระยะเวลาส่งและเงื่อนไขคืนของสั้น ๆ พร้อมลิงก์ไปหน้านโยบาย");

  const viewport = meta("viewport");
  const fitsPhone = (content: string) => /width\s*=\s*device-width/i.test(content) || Number(/initial-scale\s*=\s*([\d.]+)/i.exec(content)?.[1]) === 1;
  // A script may write one tag for phones and one for computers. A fixed value that does not fit a phone does not help; one the script works out may.
  const tags = fitsPhone(viewport) ? [] : (code.map((script) => withoutHtmlComments(script.replaceAll("\\", ""))).join("\n").match(/<meta\s(?:"[^"]{0,500}"|'[^']{0,500}'|[^>"']){0,500}>/gi) ?? []).filter((tag) => /viewport/i.test(tag)).slice(0, 50);
  const maybePhone = tags.map((tag) => parseAttributes(tag)).some((tag) => {
    if (tag.name?.toLowerCase() !== "viewport") return false;
    const content = tag.content ?? "";
    return fitsPhone(content) || /\$\{|["'`]\s*\+|\+\s*["'`]/.test(content) || /(?:^|[\s,;])width\s*=\s*(?:[2-4]\d\d|500)(?![\d.])/i.test(content);
  });
  add("buy", "mobile", 6, "ตั้งค่าให้พอดีจอมือถือ", fitsPhone(viewport) ? ["pass", "ตั้งค่าแล้ว"] : maybePhone ? ["na", "ตั้งด้วยสคริปต์ จึงมองจากภายนอกไม่ชัด"] : ["fail", "ยังไม่ได้ตั้งค่า หน้าอาจย่อจนอ่านยาก"],
    "ลูกค้าส่วนใหญ่เปิดจากมือถือ", "เพิ่มแท็ก viewport แล้วลองเปิดหน้าจริงบนมือถือ");

  const tagManager = /googletagmanager\.com\/gtm|\bGTM-\w/i.test(scan.scripts);
  const heavy = page.truncated || page.bytes > 1_000_000;
  add("buy", "speed", 3, "หน้าเริ่มตอบเร็ว", page.ms > 4000 ? ["fail", `เริ่มตอบใน ${(page.ms / 1000).toFixed(1)} วินาที`] : page.ms > 1500 || heavy ? ["warn", heavy ? "โค้ดหน้าเว็บใหญ่กว่า 1 MB" : `เริ่มตอบใน ${(page.ms / 1000).toFixed(1)} วินาที`] : ["pass", `เริ่มตอบใน ${(page.ms / 1000).toFixed(1)} วินาที`],
    "ยิ่งรอนาน คนยิ่งปิดหน้า", "เปิดใช้แคชหรือย้ายไปโฮสต์ที่เร็วกว่า แล้ววัดละเอียดด้วย PageSpeed Insights (ค่านี้วัดครั้งเดียวจากเซิร์ฟเวอร์ของเรา ไม่ใช่จากมือถือลูกค้า)");

  // Tag Manager and an ads tag (AW-) load from the same address as Analytics, so the ID (G-, UA-) decides.
  const analytics = /google-analytics\.com|gtag\/js\?[^\s"']{0,200}\bid=(?:G|UA)-|\bgtag\s*\(\s*["']config["']\s*,\s*["'](?:G|UA)-|plausible\.io|posthog|matomo|clarity\.ms/i.test(scan.scripts);
  add("measure", "analytics", 5, "นับคนเข้าเว็บ", analytics ? ["pass", "พบตัวนับคนเข้าเว็บ"] : tagManager ? ["na", "ใช้ Tag Manager จึงมองจากภายนอกไม่เห็น"] : ["warn", "ไม่พบในโค้ดหน้าแรก (อาจโหลดทีหลัง)"],
    "ไม่มีตัวเลข ก็ไม่รู้ว่าอะไรได้ผล", "ติดตั้ง Google Analytics 4 แล้วตั้งให้นับการซื้อหรือการกดทัก");

  const pixels = [/connect\.facebook\.net|\bfbq\s*\(/i.test(scan.scripts) && "Meta", /analytics\.tiktok\.com|\bttq\./i.test(scan.scripts) && "TikTok", /\bAW-\d/.test(scan.scripts) && "Google Ads"].filter(Boolean);
  add("measure", "pixel", 3, "ตัววัดผลโฆษณา", pixels.length ? ["pass", `พบ ${pixels.join(", ")}`] : tagManager ? ["na", "ใช้ Tag Manager จึงมองจากภายนอกไม่เห็น"] : ["warn", "ไม่พบของ Meta, TikTok หรือ Google Ads (อาจโหลดทีหลัง)"],
    "ถ้ายิงโฆษณา ตัวนี้บอกว่าเงินก้อนไหนขายได้จริง", "ถ้ายิงโฆษณาอยู่ ให้ติดตั้ง Pixel ของช่องทางนั้น ถ้าไม่ได้ยิง ข้ามข้อนี้ได้");

  const card = [meta("og:title") && "ชื่อ", meta("og:image") && "รูป"].filter(Boolean);
  add("measure", "share", 3, "แชร์ลิงก์แล้วสวย", card.length === 2 ? ["pass", "มีทั้งชื่อและรูปตอนแชร์"] : card.length ? ["warn", `มีแค่${card[0]}`] : ["fail", "ไม่มีชื่อและรูปสำหรับตอนแชร์"],
    "ลิงก์ที่ส่งใน LINE หรือ Facebook ที่มีรูป ชวนกดกว่า", "ตั้งชื่อและรูปตอนแชร์ (og:title, og:image) ขนาด 1200×630");

  const loss = (item: Item) => (item.state === "fail" ? item.weight : item.state === "warn" ? item.weight / 2 : 0);
  return {
    url: page.url,
    score: groupScore(items) ?? 0,
    groups: GROUPS.map(({ id, name }) => ({ id, name, score: groupScore(items.filter((item) => item.group === id)) })),
    items,
    top: items.filter((item) => loss(item) > 0).sort((a, b) => loss(b) - loss(a)).slice(0, 3).map((item) => item.id),
    truncated: page.truncated,
    more: pickPages(scan.anchors, page.url, page.robots, scan.base),
  };
}

export function storeVerdict(score: number): string {
  return score >= 80 ? "พื้นฐานดี เหลือเก็บรายละเอียด" : score >= 55 ? "ใช้ได้ แต่ยังมีจุดที่เสียลูกค้า" : "ควรรีบแก้พื้นฐานก่อนลงเงินโฆษณา";
}

export const STATE_LABEL: Record<State, string> = { pass: "ผ่าน", warn: "ควรปรับ", fail: "ต้องแก้", na: "ไม่นับ" };

export function formatStoreReport(report: StoreReport, sample = false): string {
  const line = (item: Item) => `- [${STATE_LABEL[item.state]}] ${item.name}: ${item.detail}${item.state === "fail" || item.state === "warn" ? `\n  วิธีแก้: ${item.fix}` : ""}`;
  const top = report.top.map((id, index) => `${index + 1}. ${report.items.find((item) => item.id === id)!.name}`);
  return [
    `ผลตรวจร้านออนไลน์${sample ? " (ร้านตัวอย่าง ไม่ใช่ร้านจริง)" : ""}: ${report.url}`,
    `คะแนน ${report.score}/100 — ${storeVerdict(report.score)}`,
    ...(report.truncated ? ["หน้านี้ใหญ่มาก จึงตรวจเฉพาะ 2 MB แรก ข้อที่ว่าไม่พบอาจอยู่ท้ายหน้า"] : []),
    ...(top.length ? ["", "แก้ก่อน", ...top] : []),
    ...GROUPS.flatMap((group) => ["", group.name, ...report.items.filter((item) => item.group === group.id).map(line)]),
  ].join("\n");
}
