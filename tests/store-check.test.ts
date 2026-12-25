import { describe, expect, it, vi } from "vitest";
import { scanPage, decodeEntities } from "@/lib/page-scan";
import { isAllowed, matchesPath, normalizePath, parseRobots } from "@/lib/robots";
import { rateLimit } from "@/lib/rate-limit";
import { checkStore, formatStoreReport, groupScore, storeVerdict, type PageInput } from "@/lib/store-check";
import { sampleReport } from "@/lib/store-sample";

const page = (html: string, extra: Partial<PageInput> = {}) => checkStore({ url: "https://shop.test/p", html, bytes: html.length, truncated: false, ms: 300, xRobots: "", robots: parseRobots(""), sitemap: "found", ...extra });
const state = (report: ReturnType<typeof page>, id: string) => report.items.find((item) => item.id === id)!.state;

const GOOD = `<html><head><title>แก้วเซรามิกทำมือ ส่งฟรี | บ้านดิน</title><meta name="description" content="${"แก้วเซรามิกทำมือ สั่งวันนี้ส่งพรุ่งนี้ ".repeat(3)}">
<meta name=viewport content="width=device-width"><meta property="og:title" content="a"><meta property="og:image" content="b">
<script type="application/ld+json">{"@graph":[{"@type":"Product","offers":{"@type":"Offer"}},{"@type":["FAQPage","x"]}]}</script>
<script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script><script>fbq('init')</script></head><body><h1><span>แก้ว</span>ทำมือ</h1><h2>ส่งกี่วัน ถึงไหม?</h2>
<img src=a alt="แก้วฟ้า"><p>${"รายละเอียดสินค้า ".repeat(50)} 390 บาท รีวิวจากลูกค้า จัดส่งทั่วไทย</p><a href="https://line.me/R/ti/p/@x">ทัก</a><button>หยิบใส่ตะกร้า</button></body></html>`;

describe("scanPage", () => {
  it("reads headings, links, buttons, schema and text, and leaves scripts and comments out of the text", () => {
    const scan = scanPage(`<!-- <h1>no</h1> --><TITLE>A &amp; B</TITLE><h1 title="x > y">Hi <b>there</b></h1><a href="/a?x=1&amp;y=2" aria-label="ตะกร้า"><img alt="cart"></a><button>ซื้อ</button><script>var a="<h1>no</h1>"</script><p>1 < 2</p>`);
    expect(scan).toMatchObject({ title: "A & B", h1: ["Hi there"], anchors: [{ href: "/a?x=1&y=2", text: "ตะกร้า cart" }], buttons: ["ซื้อ"], images: { total: 1, withAlt: 1 } });
    expect(scan.text).toContain("1 < 2");
    expect(scan.text).not.toContain("no");
  });
  it("counts broken schema and keeps text of an unclosed heading", () => {
    expect(scanPage(`<script type="application/ld+json">{oops</script><h1>Open`)).toMatchObject({ brokenSchema: 1, h1: ["Open"] });
  });
  it("stays fast on hostile pages", () => {
    const started = process.cpuUsage();
    for (const piece of ["<h1>", "<a href=\"", "<script>", "<!--", "<", "<a x=' ", "9", "</a", "<title>", "<img alt=", "<template>", "<template></template>"]) scanPage(piece.repeat(Math.floor(1_000_000 / piece.length)));
    // The time grows in line with the page: about 2 seconds alone, 7 on a busy machine with coverage on. Going back over the page would take minutes.
    expect(process.cpuUsage(started).user / 1000).toBeLessThan(20_000);
  }, 60_000);
  it("stays fast on a style with a very long run of spaces", () => {
    const started = process.cpuUsage();
    // 200 tags of 10,000 spaces fit in the 2 MB that is read; each took a tenth of a second for each rule.
    for (const style of [`visibility:hidden${" ".repeat(9_900)}x`, `display:none${"\n".repeat(9_900)}!x`]) scanPage(`<p style="${style}">a</p>`.repeat(200));
    expect(process.cpuUsage(started).user / 1000).toBeLessThan(3000);
    expect(scanPage('<button style="visibility :\n  hidden  ! important ;">x</button>').text).toBe(scanPage('<button style="visibility:hidden!important">x</button>').text);
  }, 60_000);
  it("decodes entities and leaves unknown ones", () => expect(decodeEntities("&#3585;&#x0E01;&nbsp;&bogus;&#9999999;")).toBe("กก &bogus;&#9999999;"));
});

describe("robots", () => {
  const robots = parseRobots("User-agent: a\nUser-agent: b\nDisallow: /private # note\nAllow: /private/ok\n\nUser-agent: *\nDisallow: /*.pdf$\nDisallow:\nbroken line\nSitemap: https://x/s.xml");
  it("follows the named group, the longest rule and the wildcard group", () => {
    expect([isAllowed(robots, "B", "/private/x"), isAllowed(robots, "a", "/private/ok"), isAllowed(robots, "a", "/f.pdf"), isAllowed(robots, "z", "/f.pdf"), isAllowed(robots, "z", "/f.pdf?x")]).toEqual([false, true, true, false, true]);
    expect(robots.sitemaps).toEqual(["https://x/s.xml"]);
    expect(isAllowed(parseRobots("User-agent: *\nDisallow: /a\nAllow: /a"), "x", "/a")).toBe(true);
  });
  it("shares one rule list between the crawlers of a group, so a hostile file cannot fill the memory", () => {
    const agents = Array.from({ length: 15_000 }, (_, index) => `User-agent: b${String(index).replace(/\d/g, (digit) => "abcdefghij"[Number(digit)])}`);
    const started = process.cpuUsage();
    const big = parseRobots([...agents, ...Array.from({ length: 15_000 }, (_, index) => `Disallow: /${index}`)].join("\n"));
    expect(big.groups.size).toBe(15_000);
    expect(new Set([...big.groups.values()].flatMap((lists) => [...lists])).size).toBe(1);
    expect([isAllowed(big, "bh", "/14999"), isAllowed(big, "bh", "/x")]).toEqual([false, true]);
    expect(process.cpuUsage(started).user / 1000).toBeLessThan(2000);
  });
  it.each(["Googlebot*", "Googlebot/2.1", "GOOGLEBOT"])("reads %s as Googlebot", (name) => expect(isAllowed(parseRobots(`User-agent: *\nAllow: /\nUser-agent: ${name}\nDisallow: /`), "Googlebot", "/")).toBe(false));
  it("adds up the groups that name the same crawler", () => {
    const split = parseRobots("User-agent: a\nDisallow: /x\nUser-agent: a\nUser-agent: b\nDisallow: /y");
    expect([isAllowed(split, "a", "/x"), isAllowed(split, "a", "/y"), isAllowed(split, "b", "/x"), isAllowed(split, "b", "/y")]).toEqual([false, false, true, false]);
  });
  it("matches Thai paths however either side spells them", () => {
    const path = new URL("https://shop.test/สินค้า/แก้ว").pathname;
    for (const rule of ["/สินค้า", encodeURI("/สินค้า"), encodeURI("/สินค้า").toLowerCase()]) expect(isAllowed(parseRobots(`User-agent: *\nDisallow: ${rule}`), "Googlebot", path), rule).toBe(false);
    expect(normalizePath("/%7ea%2fb c")).toBe("/~a%2Fb%20c");
  });
  it.each([["/a", "/abc", true], ["/a$", "/abc", false], ["/a*c$", "/abc", true], ["/a*b*d", "/a-b-c", false], ["/*x*y", "/1x2y3", true], ["/*x*y", "/1y2", false], ["/ab*b$", "/ab", false]])("matches %s on %s: %s", (rule, path, expected) => expect(matchesPath(rule, path)).toBe(expected));
});

describe("checkStore", () => {
  it("gives a complete shop page full marks", () => {
    const report = page(GOOD);
    expect(report.items.filter((item) => item.state !== "pass").map((item) => item.id)).toEqual([]);
    expect([report.score, report.top]).toEqual([100, []]);
  });
  it("fails an empty page and puts the heaviest fixes first", () => {
    const report = page("<html></html>");
    expect(report.score).toBeLessThan(55);
    expect(report.top).toEqual(["title", "text", "contact"]);
    expect(state(report, "alt")).toBe("na");
  });
  it("puts a hidden page first", () => {
    for (const report of [page(GOOD + '<meta name="robots" content="NOINDEX, follow">'), page(GOOD, { xRobots: "noindex" }), page(GOOD, { xRobots: "googlebot: noindex" }), page(GOOD, { robots: parseRobots("User-agent: *\nDisallow: /") })]) {
      expect(state(report, "indexable")).toBe("fail");
      expect(report.top[0]).toBe("indexable");
    }
    for (const xRobots of ["googlebot: nofollow, noindex", "otherbot: nofollow, googlebot: none", "otherbot: nofollow\nnoindex", "max-snippet: 20, noindex"]) expect(state(page(GOOD, { xRobots }), "indexable"), xRobots).toBe("fail");
    for (const xRobots of ["otherbot: noindex", "otherbot: nofollow, noindex", "googlebot-news: noindex", "googlebot: nofollow, otherbot: noindex", "max-image-preview: none"]) expect(state(page(GOOD, { xRobots }), "indexable"), xRobots).toBe("pass");
  });
  it("reads the date after which Google drops the page", () => {
    const rule = (date: string) => `unavailable_after: ${date}`;
    for (const date of ["2020-08-25", "25 Jun 2010 15:00:00 PST", "Friday, 25-Aug-2017 15:00:00 PST"]) {
      expect(state(page(`${GOOD}<meta name="robots" content="${rule(date)}, nofollow">`), "indexable"), date).toBe("fail");
      for (const xRobots of [rule(date), `googlebot: ${rule(date)}`]) expect(state(page(GOOD, { xRobots }), "indexable"), xRobots).toBe("fail");
      expect(state(page(GOOD, { xRobots: `otherbot: ${rule(date)}` }), "indexable"), date).toBe("pass");
    }
    for (const date of ["2999-01-01", "someday"]) expect(state(page(GOOD, { xRobots: rule(date) }), "indexable"), date).toBe("pass");
  });
  it("skips everything in nested templates", () => {
    expect(state(page(`<template><template>a</template><meta name="robots" content="noindex"></template>${GOOD}`), "indexable")).toBe("pass");
    expect(scanPage("<template><template></template><h1>a</h1>").h1).toEqual([]);
    expect(scanPage("<h1>a<template>x<!-- <template> --><script>'<template>'</script><h1>no</h1></template>b</h1><h1>c</h1></template>").h1).toEqual(["ab", "c"]);
  });
  it("tells a visitor counter from Tag Manager and ads tags", () => {
    const analytics = (script: string) => state(page(script), "analytics");
    expect(analytics('<script src="https://www.googletagmanager.com/gtm.js?id=GTM-1"></script>')).toBe("na");
    expect(analytics('<script src="https://www.googletagmanager.com/gtag/js?id=AW-1"></script><script>gtag("config","AW-1")</script>')).toBe("warn");
    for (const script of ['<script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>', "<script>gtag('config', 'G-1')</script>"]) expect(analytics(script), script).toBe("pass");
  });
  it("stays fast on a hostile robots tag and says in the copied report when only a part was read", () => {
    const started = process.cpuUsage();
    page(`<meta name="robots" content="${" ".repeat(19_000)}x">`.repeat(90));
    expect(process.cpuUsage(started).user / 1000).toBeLessThan(1500);
    expect(formatStoreReport(page(GOOD, { truncated: true }))).toContain("2 MB แรก");
  });
  it("names the AI services that are shut out", () => {
    expect(page(GOOD, { robots: parseRobots("User-agent: OAI-SearchBot\nDisallow: /") }).items.find((item) => item.id === "ai-access")).toMatchObject({ state: "warn", detail: "ปิดกั้นอยู่: ChatGPT" });
  });
  it("judges the middle cases as warnings", () => {
    const report = page(`<title>ร้าน</title><meta name="description" content="สั้น"><script type="application/ld+json">{"@type":"WebSite"}</script><script src="https://www.googletagmanager.com/gtm.js"></script><meta property="og:image" content="b"><img alt=""><img alt="b"><img alt="c"><img><p>${"ก".repeat(300)}</p><a href="mailto:a@b.c">เมล</a>`, { ms: 2000, sitemap: "missing" });
    for (const id of ["title", "description", "schema", "share", "alt", "text", "contact", "speed", "sitemap", "price", "reviews", "policy", "answers"]) expect(state(report, id), id).toBe("warn");
    expect(state(report, "pixel")).toBe("na");
    expect(state(page(`<title>${"ก".repeat(80)}</title><script type="application/ld+json">{</script>`, { ms: 5000, sitemap: "unknown", robots: null, truncated: true }), "speed")).toBe("fail");
    expect(state(page("", { truncated: true }), "speed")).toBe("warn");
  });
  it("only counts chat links that lead to a chat", () => {
    expect(state(page('<a href="https://notline.me/x">x</a>'), "contact")).toBe("fail");
    expect(state(page('<a href="https://lin.ee/x">x</a>'), "contact")).toBe("pass");
  });
  it("looks at the link's own address, not at its parameters", () => {
    const contact = (href: string) => state(page(`<a href="${href}">x</a>`), "contact");
    for (const href of ["https://other.test/?next=https://line.me/R/ti/p/@x", "tel:", "https://line.me/", "https://social-plugins.line.me/lineit/share?url=x", "http://["]) expect(contact(href), href).toBe("fail");
    for (const href of ["tel:+66812345678", "tel:1112", "//line.me/R/ti/p/@x", "https://WA.me/66812345678", "https://m.me/shop"]) expect(contact(href), href).toBe("pass");
  });
  it("counts only what can be pressed as a buy button", () => {
    const action = (html: string) => state(page(html), "action");
    for (const html of ["<a>ซื้อเลย</a>", '<input type="text" value="ซื้อเลย">', '<input type="submit">', '<a href="/guide">วิธีสั่งซื้อ</a>', '<a href="/buy" aria-disabled="true">ซื้อเลย</a>', "<button disabled>ซื้อเลย</button>", '<button aria-disabled="true">ซื้อเลย</button>', '<input type="submit" value="ซื้อเลย" disabled>']) expect(action(html), html).toBe("fail");
    for (const html of ['<a href="/buy">ซื้อเลย</a>', '<a role="button">ซื้อเลย</a>', '<input type="submit" value="ซื้อเลย">', '<input type="image" alt="ซื้อเลย">']) expect(action(html), html).toBe("pass");
  });
  it("does not count a buy button its fieldset switches off", () => {
    const action = (html: string) => state(page(html), "action");
    const buy = "<button>ซื้อเลย</button>";
    for (const html of [
      `<fieldset disabled>${buy}</fieldset>`,
      '<fieldset disabled><input type="submit" value="ซื้อเลย"></fieldset>',
      `<fieldset disabled><fieldset>${buy}</fieldset></fieldset>`,
      `<fieldset disabled><fieldset></fieldset>${buy}</fieldset>`,
      `<fieldset disabled><legend>สี</legend>${buy}</fieldset>`,
      `<fieldset disabled><legend>สี</legend><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><fieldset><legend>${buy}</legend></fieldset></fieldset>`,
      `<fieldset disabled><legend><fieldset disabled>${buy}</fieldset></legend></fieldset>`,
      `<fieldset disabled><div><legend>${buy}</legend></div></fieldset>`,
      `<fieldset disabled><shop-options><legend>${buy}</legend></shop-options></fieldset>`,
      `<fieldset disabled><table><tr><td><td>${buy}</table></fieldset>`,
      `<table><tr><td><fieldset disabled><theme-box>${buy}</theme-box></fieldset></table>`,
      `<fieldset disabled><p><legend>${buy}</legend></p></fieldset>`,
      `<fieldset disabled><div></div></section>${buy}</fieldset>`,
      `<form><fieldset disabled></form>${buy}`,
      `<fieldset disabled><a><b>SKU</a><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><div><b>สี</div><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><p><strong>สี<xmp>x</xmp><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><legend><dialog open></legend>${buy}</dialog></legend></fieldset>`, // checked in Chromium 149: neither <dialog> nor <search> holds back </legend>, as a <div> does
      `<fieldset disabled><legend><search></legend>${buy}</search></legend></fieldset>`,
      `<div><fieldset disabled><select></div>${buy}`,
      `<math><mtext><fieldset disabled data-id=a/>${buy}</fieldset></mtext></math>`,
      `<fieldset disabled><form><p><abbr></form><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><form><p><a></form><legend>${buy}</legend></fieldset>`,
      `<div><math></div><fieldset disabled>${buy}</fieldset>`,
      `<fieldset disabled><mark><legend>${buy}</legend></mark></fieldset>`,
      `<fieldset disabled><form><p><strong></form><legend>${buy}</legend></fieldset>`,
      `<xmp>${buy}</xmp>`,
      `<template><script data-path=/>"</template>"</script>${buy}</template>`,
      `<xmp data-example=foo/>${buy}</xmp>`,
      `<noembed>${buy}</noembed><noframes>${buy}</noframes>`,
      `<fieldset disabled><form><li><strong></form><legend>${buy}</legend></fieldset>`,
      `<legend><fieldset disabled></legend>${buy}`,
      `<li><ul><fieldset disabled></li>${buy}`,
      `<div><table><tr><td><fieldset disabled></div>${buy}`,
    ]) expect(action(html), html).toBe("fail");
    for (const html of [
      `<fieldset>${buy}</fieldset>`,
      `<fieldset disabled></fieldset>${buy}`,
      `</fieldset><fieldset disabled><legend></fieldset>${buy}`,
      `<fieldset disabled><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><legend><fieldset disabled></fieldset>${buy}</legend></fieldset>`,
      `<fieldset disabled><div><legend>สี</legend></div><legend>${buy}</legend></fieldset>`,
      `<div><fieldset disabled></div>${buy}`,
      `<div><fieldset disabled><legend></div>${buy}`,
      `<fieldset disabled><form><fieldset></form></fieldset><legend>${buy}</legend></fieldset>`,
      `<div><td><fieldset disabled></div>${buy}`,
      `<div><table><tr></div><td><fieldset disabled></tr>${buy}`,
      `<fieldset disabled><select><option>S<option>M</select><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><form><rt></form><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><div><b></div><b></b></b><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><div><b>สี</div></b><legend>${buy}</legend></fieldset>`,
      `<table><tr><td><b><td><fieldset disabled><legend>${buy}</legend></table>`,
      `<fieldset disabled><li><li>x</li><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><a><abbr>SKU</a><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><select><option>S<textarea></textarea></fieldset>${buy}`,
      `<fieldset disabled><select><option>S<input><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><select><option>S<select><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><math data-icon/><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><math class="a=b"/><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><table><caption><b>สี</caption></table><legend>${buy}</legend></fieldset>`,
      `<table><caption><fieldset disabled><tr><td>${buy}</table>`,
      `<fieldset disabled><math><div></div><legend>${buy}</legend></math></fieldset>`,
      `<svg class="cart"/>${buy}`,
      `<svg width=24 height=24/><!--${"x".repeat(3000)}--><div>${buy}</div>`,
      `<script src="/shop.js" /><p>${buy}</p>`,
      `<fieldset disabled><svg height=24/><path d="M0"/></svg><legend>${buy}</legend></fieldset>`,
      `<math><xmp>x</math>${buy}`,
      `<fieldset disabled><math><abbr/></math><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><math /><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><math><mspace/></math><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><image src="badge.png"><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><form><p>สี</form><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><form><li><p>สี</form><legend>${buy}</legend></fieldset>`,
      `<xmp><fieldset disabled></xmp>${buy}`,
      `<noembed><fieldset disabled></noembed><noframes><fieldset disabled></noframes>${buy}`,
      `<fieldset disabled><p>สี<xmp></p></xmp><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><form><li></form><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><b><i></b></i><legend>${buy}</legend></fieldset>`,
      `<form><fieldset disabled><form><legend>${buy}</legend></form></fieldset></form>`,
      `<fieldset disabled><shop-options><legend>สี</legend></shop-options><legend>${buy}</legend></fieldset>`,
      `<table><tr><td><fieldset disabled><td>${buy}</table>`,
      `<table><tr><td><fieldset disabled><tr><td>${buy}</table>`,
      `<script>"</script-example><fieldset disabled>"</script>${buy}`,
      `<fieldset disabled><legend><div></legend>${buy}</fieldset>`,
      `<button><fieldset disabled></button>${buy}`,
      `<button><fieldset disabled>${buy}`,
      `<h2><fieldset disabled></h3>${buy}`,
      `<fieldset disabled><h2><h3></h3><legend>${buy}</legend></fieldset>`,
      `<fieldset disabled><p>สี<div></div><legend>${buy}</legend></fieldset>`,
      `<fieldset.cart-shop disabled>${buy}</fieldset.cart-shop>`,
      `<ul><li><blockquote><ul></blockquote><fieldset disabled></li>${buy}`,
      `<table><tr><td><fieldset disabled></td><td>${buy}</td></tr></table>`,
      `<table><tr><td><div><fieldset disabled></div>${buy}</td></tr></table>`,
      '<fieldset disabled><a href="/buy">ซื้อเลย</a></fieldset>',
      `<template><fieldset disabled></template>${buy}`,
    ]) expect(action(html), html).toBe("pass");
  });
  it("lets any tag end with /> on a page sent as XHTML, and only there", () => {
    const buy = "<button>ซื้อเลย</button>";
    for (const html of [`<fieldset disabled=""><mark /><legend>${buy}</legend></fieldset>`, `<xmp />${buy}`, `<fieldset disabled="" />${buy}`, `<template />${buy}`, `<template><script src="/a.js" /></template>${buy}`]) {
      expect([state(page(html, { xhtml: true }), "action"), state(page(html), "action")], html).toEqual(["pass", "fail"]);
    }
    expect(state(page('<a href="/buy" /><p>ซื้อเลย</p>', { xhtml: true }), "action")).toBe("fail");
    expect(state(page("<xmp>&#3647;390</xmp>", { xhtml: true }), "price")).toBe("pass");
  });
  it("reads the example code of an <xmp> as text on the page", () => {
    expect(state(page("<xmp><b>390 บาท</b></xmp>"), "price")).toBe("pass");
    expect(state(page('<xmp><b title="&#3647;390"></b></xmp>'), "price")).not.toBe("pass"); // shown as written, not as ฿390
    expect(state(page("<noframes>390 บาท</noframes>"), "price")).not.toBe("pass");
  });
  it.each([
    ["unclosed boxes and stray end tags", "<div></ul><fieldset disabled><span></section>".repeat(20_000)],
    ["styling ended around open boxes", "<b>".repeat(100_000) + "<div></b>".repeat(50_000)],
    ["styling ended by its box", `<div>${"<b>".repeat(100_000)}</div>`],
    ["the same plain tag in and out of a box", `${"<b><abbr>".repeat(50_000)}<div>${"<abbr>".repeat(50_000)}${"</b>".repeat(50_000)}`],
  ])("reads a page of %s in one pass", (_, html) => {
    const started = process.cpuUsage(); // work done, so a busy machine does not count against it
    expect(state(page(html), "action")).toBe("fail");
    expect(process.cpuUsage(started).user / 1000).toBeLessThan(3000); // well under a second, many times that if it goes back over the page
  });
  it("still reads the button and price at the end of a very long page", () => {
    const report = page(`<h1>ร้าน<p>${"รายละเอียด ".repeat(50_000)}</p><button>ซื้อเลย</button><p>390 บาท</p>`);
    expect([state(report, "action"), state(report, "price")]).toEqual(["pass", "pass"]);
  });
  it("reads Thai shop habits: 1,990.- prices, cart icons and buy-back menus", () => {
    expect(state(page("<p>1,990.-</p>"), "price")).toBe("pass");
    for (const label of ["0 ตะกร้าสินค้า", "รับซื้อนาฬิกา"]) expect(state(page(`<a href="/x">${label}</a>`), "action"), label).toBe("fail");
    expect(state(page('<a href="/x">ใส่ตะกร้า</a>'), "action")).toBe("pass");
    expect(state(page('<meta name="viewport" content="initial-scale=1,user-scalable=yes">'), "mobile")).toBe("pass");
    expect(state(page('<meta name="viewport" content="initial-scale=1.0">'), "mobile")).toBe("pass");
    for (const content of ["width=1024", "initial-scale=1.5"]) expect(state(page(`<meta name="viewport" content="${content}">`), "mobile"), content).toBe("fail");
  });
  it("needs a figure before it says the price is there", () => {
    const offer = (fields: string) => state(page(`<script type="application/ld+json">{"@type":"Product","offers":{"@type":"Offer"${fields}}}</script>`), "price");
    expect([offer(""), offer(',"price":""'), offer(',"price":null')]).toEqual(["warn", "warn", "warn"]);
    expect([offer(',"price":390'), offer(',"lowPrice":"390.00"'), offer(',"priceSpecification":[{"price":"390"}]')]).toEqual(["pass", "pass", "pass"]);
  });
  it("leaves items that do not count out of the score", () => {
    expect(groupScore([])).toBeNull();
    expect([storeVerdict(90), storeVerdict(60), storeVerdict(10)].every(Boolean)).toBe(true);
  });
  it("writes a report that says the sample is not a real shop", () => {
    const text = formatStoreReport(sampleReport(), true);
    expect(text).toContain("ไม่ใช่ร้านจริง");
    expect(text).toContain("แก้ก่อน");
    expect(formatStoreReport(page(GOOD))).not.toContain("แก้ก่อน");
  });
});

describe("rateLimit", () => {
  it("allows the first few, then waits for the window, and forgets old visitors", () => {
    const allow = rateLimit({ max: 2, windowMs: 100, maxKeys: 2 });
    expect([allow("a", 0), allow("a", 1), allow("a", 2), allow("a", 101)]).toEqual([true, true, false, true]);
    expect([allow("b", 101), allow("c", 102), allow("d", 500)]).toEqual([true, true, true]);
  });
  it("keeps counting recent visitors when the memory is full", () => {
    const allow = rateLimit({ max: 1, windowMs: 100, maxKeys: 2 });
    expect([allow("old", 0), allow("busy", 1), allow("new", 2), allow("busy", 3), allow("old", 4)]).toEqual([true, true, true, false, true]);
  });
});

describe("POST /api/store-check", () => {
  it("answers in Thai for bad input, refused targets and too many tries", async () => {
    vi.resetModules();
    const { POST } = await import("@/app/api/store-check/route");
    const send = (body: string, ip = "1.1.1.1") => POST(new Request("http://x/api/store-check", { method: "POST", body, headers: { "x-forwarded-for": `${ip}, 9.9.9.9` } }));
    expect((await send("{")).status).toBe(400);
    expect((await send("null")).status).toBe(400);
    const refused = await send('{"url":"http://127.0.0.1/"}');
    expect([refused.status, (await refused.json()).error]).toEqual([422, expect.stringContaining("เปิดเว็บนี้ไม่ได้")]);
    for (let index = 0; index < 7; index += 1) await send("{");
    expect((await send("{")).status).toBe(429);
    expect((await send("{", "2.2.2.2")).status).toBe(400);
  });
});

// Every case here is a wrong answer the check gave on a real Thai shop.
describe("what real shops do", () => {
  const detail = (html: string, id: string) => page(html).items.find((item) => item.id === id)!.detail;
  it("does not take joining a members' club or the staff for buying", () => {
    for (const text of ["สมัครสมาชิก", "สมัครใหม่", "เข้าสู่ระบบ / สมัครสมาชิก", "สมัครสมาชิกแพ็กเกจพรีเมียม", "สมัครสมาชิก รับส่วนลด 100 บาท", "สมัครสมาชิก รับคูปอง $100", "สมัครสมาชิก ส่งฟรีทุกออเดอร์"]) expect(state(page(`<p>ชำระครั้งเดียว 499 บาท</p><a href="/x">${text}</a>`), "action"), text).toBe("warn");
    for (const text of ["สมัครงาน", "สมัครงานกับเรา", "สมัครงาน ตำแหน่งพนักงานขาย", "สมัครงาน เงินเดือน 15,000 บาท", "สมัครรับข่าวสาร", "สมัครสมาชิกฟรี", "สมัครสมาชิกฟรี รับคูปอง 100 บาท"]) expect(state(page(`<a href="/x">${text}</a>`), "action"), text).toBe("fail");
    for (const text of ["สมัครเรียน", "ช้อปเลย", "ช็อปเลย", "สมัครสมาชิกและสั่งซื้อ", "สมัครสมาชิก ฿199/เดือน", "สมัครงานสัมมนา 500 บาท", "สมัครงานแสดงสินค้า ฿500", "สมัครงาน สัมมนา ฿500", "สมัครงาน Expo 500 บาท"]) expect(state(page(`<a href="/x"> ${text} </a>`), "action"), text).toBe("pass");
    for (const label of ["สมัครสมาชิก $19", "สมัครสมาชิก $19/เดือน", "สมัครสมาชิก 199 บาท ส่งฟรี", "สมัครสมาชิกสำหรับนักเรียน 199 บาท", "สมัครสมาชิกด้วยบัตรเครดิต 199 บาท", "สมัครสมาชิกรายปี ลดเหลือ 999 บาท", "สมัครสมาชิก ฟรีค่าจัดส่ง 199 บาท/เดือน", "สมัครสมาชิกสำหรับผู้รับบำนาญ 199 บาท", "สมัครสมาชิก ลดทันที 200 บาท เหลือ 999 บาท/ปี", "สมัครสมาชิก 199 บาท รับคูปอง 100 บาท"]) expect(state(page(`<button>${label}</button>`), "action"), label).toBe("pass");
    for (const html of ['<a href="/x">Shopping bag</a>', '<a href="/x">Shop</a>']) expect(state(page(html), "action"), html).toBe("fail"); // a menu entry, not an invitation
  });
  it("does not take a cart to look over for customer reviews", () => {
    for (const html of ["<h6>Review Cart</h6><p>Review your order</p>", "<button>Review <span>cart</span></button>"]) expect(state(page(html), "reviews"), html).toBe("warn");
    for (const html of ["<p>128 reviews</p>", "<h2>Customer reviews</h2><button>Order now</button>", "<h2>Customer review</h2><button>Order now</button>", "<h2>Review</h2><p>Order was easy.</p>", "<h2>Review</h2><p>Cart was easy to use</p>", "<h6>Review Cart</h6><h2>Reviews</h2>", "<h2>Customer <strong>Re</strong>views</h2>", "<p>4.8 (12 reviews)</p>", "<h2>Re<template><p>x</p></template>views</h2>", "<h2>Customer reviews</h2><button><span>Next</span><span>Review cart</span></button>", "<h2>Our reviews</h2><!-- <b>Review cart</b> --><script>x = '<b>Review cart</b>'</script>"]) expect(state(page(html), "reviews"), html).toBe("pass");
  });
  it("says a chat address in a script may have a button, but not a share, login or policy address", () => {
    const script = (url: string) => page(`<script>var c={"value":${JSON.stringify(url).replaceAll("/", "\\/")}}</script>`);
    for (const url of ["https://m.me/shop", "https://www.messenger.com/t/shop", "https://line.me/R/ti/p/@shop", "https://page.line.me/shop", "https://lin.ee/abc", "https://wa.me/6681", "https://api.whatsapp.com/send?phone=6681"]) expect(state(script(url), "contact"), url).toBe("warn");
    for (const url of ["https://m.me/", "https://line.me/en/terms/policy/", "https://line.me/R/msg/text/?a", "/share?text=contact:https://lin.ee/abc", "/share?url=https://line.me/R/ti/p/@shop", "https://social-plugins.line.me/lineit/share?url=https://line.me/R/ti/p/@shop", "https://access.line.me/oauth2/v2.1/authorize"]) expect(state(script(url), "contact"), url).toBe("fail");
    expect(state(page('<a href="https://access.line.me/oauth2/v2.1/authorize">LINE</a>'), "contact")).toBe("fail");
  });
  it("says it cannot be sure when part of the page is still to load", () => {
    for (const html of ['<div id="__next"></div>', '<div id="__nuxt"><!----></div>', `<div id="__nuxt"> </div><footer>${"ที่อยู่ร้าน ".repeat(50)}</footer>`, `<div id="__next">${"ร้านแก้ว ".repeat(50)}<span class="MuiSkeleton-root"></span></div>`, '<ul aria-busy="true"></ul>']) {
      expect([state(page(html), "action"), state(page(html), "contact"), state(page(html), "price")], html).toEqual(["warn", "warn", "warn"]);
      expect(detail(html, "action")).toContain("อาจโหลดทีหลัง");
    }
    const full = `<div id="__next">${"ร้านแก้ว ".repeat(50)}</div>`;
    expect(state(page(`${full}<div hidden><p>x</div><p class="skeleton"></p>`), "action")).toBe("warn");
    expect(state(page(`${full}<div style="--panel-display: none"><p class="skeleton"></p></div>`), "action")).toBe("warn");
    expect(state(page(`<script>var t = ["How to", "Add to cart"]</script>`), "action")).toBe("warn");
    for (const html of ['<svg class="skeleton"></svg>', '<svg aria-busy="true"/>', '<body style="display:none"><p class="skeleton"></p></body>']) expect(state(page(full + html), "action"), html).toBe("warn");
    for (const gone of ['<div style="display:none;display:block"><i class="skeleton"></i></div>', "<form hidden></form>", "<b hidden>x</b>", "<div hidden><form hidden></form></div>", "<form hidden><b hidden></form></b>"]) expect(state(page(`${full}${gone}<div class="skeleton"></div>`), "action"), gone).toBe("warn");
    expect(state(page(`${full}<details><summary aria-busy="true">x</summary></details>`), "action")).toBe("warn");
    for (const html of ["<button>สมัครสมาชิก $19</button>", "<p>รับคูปอง 100 บาท เสื้อ 590 บาท</p>", "<p>ลดราคา 590 บาท</p>", "<p>รับคูปอง ฿100</p><p>฿599</p>", "<p>รับคูปอง $5</p><p>$20</p>"]) expect(state(page(html), "price"), html).toBe("pass");
    expect(state(page("<button>สมัครสมาชิก รับคูปอง $100</button>"), "price")).toBe("warn");
    expect(state(page(`${full}<div style="visibility:hidden"><p style="visibility:visible"><i class="skeleton"></i></p></div>`), "action")).toBe("warn");
    expect(state(page(`${full}<div style="display:none; display:block flow"><i class="skeleton"></i></div>`), "action")).toBe("warn");
    expect(state(page(`${full}<form><form hidden><div class="skeleton"></div></form></form>`), "action")).toBe("warn");
    for (const rest of ["", '<div style="visibility:hidden"><p><b>x</p><p><i class="skeleton"></i></p></div>', "<script>const x = 1</script><script>/[']/.test(v); // Buy now</script>", '<p style="display&#58;none" aria-busy="true">x</p>', `<p style='--label:"/*"; display:none' aria-busy="true">x</p>`, '<p style="display:none /* keep *all* hidden */" aria-busy="true">x</p>', "<script>let n = i++ / 2; // it's add to cart</script>", '<p style="visibility:hidden!important; visibility:visible" aria-busy="true">x</p>', `<p style="display:none; background:url('data:image/svg+xml;display:block;x')" aria-busy="true">x</p>`, "<script><!-- buy now\n</script>", '<section style="visibility:hidden"><p><span class="skeleton"></span></p></section>', '<script>x = "How to <strong>Add to cart</strong>"</script>', '<p style="display:none;display:" aria-busy="true">x</p>', "<script>if (on) /[']/.test(v); // buy now\nhalf = (a + b) / 2; // it's add to cart</script>", '<p style="display:none; display:invalid" aria-busy="true">x</p>', "<script>x = `a ${ {b: 1}.b /* buy now */ } it's`; // add to cart</script>", "<script>f = () => /[']/; // buy now</script>", '<details><summary hidden>x</summary><summary aria-busy="true">y</summary></details>', '<details><summary>x</summary><summary aria-busy="true">y</summary></details>', "<script>function f() { return /[']/ } // add to cart</script>", '<details hidden><summary aria-busy="true">x</summary></details>', '<div hidden><details><summary><i class="skeleton"></i></summary></details></div>', '<script type="text/plain">Add to cart</script>', '<script src="/a.js">"Buy now", "https://lin.ee/abc"</script>', `<script>const re = /['"/]/g; // buy now\nconst half = a / b; // add to cart</script>`, '<link rel="stylesheet" class="skeleton-css">', '<input type="hidden" class="skeleton">', "<script>/** add to cart * https://lin.ee/abc */ x = 'a'; // buy now</script>", '<details><summary>ค้นหา</summary><p class="skeleton"></p></details>', "<script>\n// TODO: add to cart, https://lin.ee/abc\n/* buy now */</script>", '<div hidden><div id="__next"></div></div>', '<dialog><p class="skeleton"></p></dialog>', '<div style="display: /* later */ none"><p class="skeleton"></p></div>', '<div hidden class="skeleton"></div>', '<div class="skeleton" style="display: none"></div>', '<section hidden><div><p class="skeleton"></p></div></section>', '<div style="display:none"><b><i aria-busy="true"></i></b></div>',
      '<script type="application/json">{"q":"วิธีสั่งซื้อ: โทรเข้าร้าน","r":"วิธีเพิ่มสินค้าลงในตะกร้า","s":"How to add to cart","t":"How to \\"Add to cart\\""}</script>', '<script type="text/x-template" class="product-skeleton"><b></b></script>', `<script>const guide = 'How to "Add to cart"';</script>`]) {
      expect([state(page(full + rest), "action"), state(page(full + rest), "contact")], rest).toEqual(["fail", "fail"]);
    }
    expect(state(page('<script>var t={"add":"\\u0e43\\u0e2a\\u0e48\\u0e15\\u0e30\\u0e01\\u0e23\\u0e49\\u0e32"}</script>'), "action")).toBe("warn");
    for (const html of ["<p>ร้าน</p>", '<!-- <div id="__next"> --><p>ร้าน</p>']) expect(state(page(html), "action"), html).toBe("fail");
  });
  it("does not blame a shop that sets the phone width with a script", () => {
    expect(state(page(`<script>document.write('<meta name="viewport" content="width=375">')</script>`), "mobile")).toBe("na");
    expect(state(page(`<script>f.innerHTML='<input name="viewport-mode"><meta name="viewport-x"><meta data-name="viewport">'</script>`), "mobile")).toBe("fail");
    expect(state(page(`<script>phone ? w('<meta name="viewport" content="width=375">') : w('<meta name="viewport" content="width=1280">')</script>`), "mobile")).toBe("na");
    for (const content of ["width=1280", "initial-scale=1.5", ""]) expect(state(page(`<script>w('<meta name="viewport" content="${content}">')</script>`), "mobile"), content).toBe("fail");
    expect(state(page(`<script>w('<meta name="description" content="Returns > 30 days"><meta name="viewport" content="width=device-width">')</script>`), "mobile")).toBe("na");
    expect(state(page(`<script>var a = "/*", b = "https://lin.ee/abc"; // x\n</script>`), "contact")).toBe("warn");
    expect(state(page('<script>// old\rvar b = "https://lin.ee/abc";</script>'), "contact")).toBe("warn");
    expect(state(page(`<script>a = "<!--"</script><script>w('<meta name="viewport" content="width=device-width">')</script><script>b = "-->"</script>`), "mobile")).toBe("na");
    for (const code of [`w('<meta name="viewport" content="width=1">')`, `w('<meta name="viewport" content="width=unknown?">')`, `w('<!-- <meta name="viewport" content="width=device-width"> -->')`, `w('<meta name="viewport" content="width=0">')`, `w('<meta name="viewport" content="width=bogus!">')`, `switch (x) { default:// w('<meta name="viewport" content="width=device-width">')\n}`, `w('<meta name="viewport" content="width=device-width"')`, `/** @example * <meta name="viewport" content="width=device-width"> **/`, `// w('<meta name="viewport" content="width=device-width">')`, `/* w('<meta name="viewport" content="width=device-width">') */`]) expect(state(page(`<script>\n${code}\n</script>`), "mobile"), code).toBe("fail");
    expect(state(page(`<meta name="viewport" content="width=1280"><script>if (phone) m.outerHTML = '<meta name="viewport" content="width=device-width">'</script>`), "mobile")).toBe("na");
    expect(state(page(`<script>w('<meta name="viewport" content="' + (screen.width > 500 ? "width=1280" : "width=375") + '">')</script>`), "mobile")).toBe("na");
    expect(state(page('<script>w(`<meta data-note="A > B" name="viewport" content="width=${w > 500 ? 500 : w}">`)</script>'), "mobile")).toBe("na");
    for (const kind of ['type="application/json"', 'type="text/javascript-template"', 'src="/a.js"']) expect(state(page(`<script ${kind}>"<meta name='viewport' content='width=device-width'>"</script>`), "mobile"), kind).toBe("fail");
    for (const kind of ['type="text/javascript"', 'type="text/javascript1.5"', "type=module", 'type=""']) expect(state(page(`<script ${kind}>"<meta name='viewport' content='width=device-width'>"</script>`), "mobile"), kind).toBe("na");
    expect(state(page(`<script>w('<meta name = "viewport" content="width=375">'); w("<meta name=\\"viewport\\" content=\\"width=1280\\">")</script>`), "mobile")).toBe("na");
    expect(state(page(`<script>w('<meta name="viewport" content="' + c + '">')</script>`), "mobile")).toBe("na");
    expect(state(page('<meta name="viewport" content="width=1280"><script>x="<meta name=\'viewport\'"</script>'), "mobile")).toBe("fail");
  });
  it("names structured data that is broken next to some that works", () => {
    const half = '<script type="application/ld+json">{"@type":"Organization"}</script><script type="application/ld+json">{"@type":"Product",}</script>';
    expect(state(page(half), "schema")).toBe("warn");
    expect(detail(half, "schema")).toMatch(/พบ Organization.*1 ชุดเขียนผิดรูปแบบ/);
    expect(detail('<script type="application/ld+json">{"@type":"Organization",}</script><script type="application/ld+json">{"@type":"VideoObject"}</script>', "schema")).toContain("1 ชุดเขียนผิดรูปแบบ");
  });
});
