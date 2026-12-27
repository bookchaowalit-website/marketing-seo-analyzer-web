// HTML pages for the characterization test of scanPage (tests/page-scan.test.ts). Between them they reach every branch of
// the scan: each list it fills, each way a box opens or ends, and each reason a part of the page is not on the screen.
export type Fixture = { name: string; html: string; xhtml?: boolean };

const THAI_SHOP = `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>แก้วเซรามิกทำมือ &amp; จานชาม | บ้านดิน</title>
<meta name="description" content="แก้วเซรามิกทำมือ สั่งวันนี้ส่งพรุ่งนี้"><meta property="og:title" content="แก้ว"><link rel="canonical" href="https://shop.test/"><base href="https://shop.test/th/">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Product","name":"แก้ว","offers":{"@type":"Offer","price":"390","priceCurrency":"THB"}},{"@type":["FAQPage","https://schema.org/WebPage"]}]}</script>
<script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script><script>fbq('init','1');</script><script type="module">import "/x.js"</script>
<script type="application/json" id="data">{"price":390}</script><script type="text/template"><h1>no</h1></script></head>
<body><h1><span>แก้ว</span>ทำมือ</h1><h2>ส่งกี่วัน ถึงไหม?</h2><img src="a.jpg" alt="แก้วฟ้า"><img src="b.jpg" alt=""><img src="c.jpg">
<p>รายละเอียดสินค้า 390 บาท &nbsp;จัดส่งทั่วไทย &#3619;&#x0E35;&#3623;&#3636;&#3623; รีวิวจากลูกค้า</p>
<a href="https://line.me/R/ti/p/@x">ทัก LINE</a> <a href="/file.pdf" download>ดาวน์โหลด</a> <a role="button" aria-label="เมนู">☰</a>
<button type="submit">หยิบใส่ตะกร้า</button><input type="submit" value="สั่งซื้อ"><input type="image" alt="ค้นหา"><input type="button" value="x" disabled></body></html>`;

export const FIXTURES: Fixture[] = [
  { name: "thai shop page", html: THAI_SHOP },
  { name: "thai page with a thai title and unclosed tags", html: `<title>ร้านกาแฟ</title><h1>กาแฟ<h2>เมนู<p>ลาเต้ 60 บาท<p>มอคค่า 70 บาท<ul><li>ร้อน<li>เย็น</ul><a href="/menu">ดูเมนู<a href="/map">แผนที่` },
  { name: "head, meta, link and base", html: `<HTML><HEAD><TITLE> A\n  B &lt;c&gt; </TITLE><title>second</title><META NAME=Description CONTENT='x > y'><link rel=stylesheet href=/a.css><base href=""><base href="/b/"></HEAD><BODY><IMG ALT=x></BODY>` },
  { name: "structured data: broken, prices, nested types", html: `<script type="application/ld+json">{oops</script><script type="application/ld+json">{"@type":"Product","offers":[{"@type":"Offer","lowPrice":"12.5"}]}</script><script type="application/ld+json">{"@type":"Offer","price":""}</script><script type="application/ld+json">[[[[[[[[[[[[[[{"@type":"Deep"}]]]]]]]]]]]]]]</script><script type="application/ld+json">null</script>` },
  { name: "scripts: src, inline, module, data, other types", html: `<script src="/a.js">ignored()</script><script>one()</script><script type="text/javascript">two()</script><script type="MODULE">three()</script><script type="text/babel">four()</script><script type="application/json">{"a":1}</script><script type="importmap">{}</script><script>var s = "</scr" + "ipt>";</script>` },
  { name: "headings, links and buttons with labels", html: `<h1 aria-label="Shop">Hello <b>wor</b>ld</h1><h2>One<h2>Two</h2><a href=" /x ">link <i>text</i></a><a>no href</a><a role=BUTTON>press</a><a role=button href="/y">a link</a><button>Buy <b>now</b></button><button disabled>Sold out</button><button aria-disabled="TRUE">Gone</button><a disabled href="/z">z</a>` },
  { name: "disabled fieldset with a legend", html: `<fieldset disabled><legend><button>in legend</button></legend><button>blocked</button><input type=submit value=blocked2><a href="/a">a link</a><legend><button>second legend</button></legend></fieldset><button>after</button><fieldset><button>plain</button></fieldset>` },
  { name: "loading placeholders", html: `<div id="__next"></div>`, },
  { name: "loading: nuxt, skeleton and aria-busy, and the hidden ones", html: `<div id="__nuxt"><!-- x --></div><div class="card Skeleton"></div><div aria-busy="true"></div><div hidden><div class="skeleton"></div></div><div style="display:none"><p aria-busy="true"></p></div><details><summary>more</summary><div class="skeleton"></div></details><div style="visibility:hidden"><div class="skeleton"></div><div style="visibility:visible" aria-busy="true"></div></div><svg class="skeleton"></svg>` },
  { name: "review wording", html: `<p>Review</p><p>Cart was easy to use</p><p>Review your cart</p><button>Review order</button><div>5 <b>Review</b>s</div><h2>Reviews</h2><span>my review <span>text</span></span>` },
  { name: "review label alone", html: `<button>Review cart</button><p>Review bag</p>` },
  { name: "paragraphs, lists, definition lists and headings close each other", html: `<p>a<div>b</div><p>c<ul><li>1<li>2<ul><li>x</ul><li>3</ul><dl><dt>t<dd>d<dt>t2</dl><h1>one<h2>two</h2><h3>three<h4>four</h4>` },
  { name: "tables", html: `<td>outside</td><table><caption>cap</caption><thead><tr><th>h<th>h2<tbody><tr><td>1<td>2<tr><td><table><tr><td>inner</table></td></tr></table><b><table><tr><td>x</b>y</table>z` },
  { name: "select, option, forms", html: `<form><select><option>a<option>b<optgroup label=g><option>c</select><select><select><textarea>t</textarea><input value=x></form><form><p>in<form>nested</form><button>b</button></form></form><select><option>x</p></form>` },
  { name: "misnested styling", html: `<b>bold <i>both</b> italic</i> plain <a href="/a">x<p>block</a>after</p><u>u<table><tr><td>cell</u></td></tr></table>more<b><b><b><b><b>deep</p>text</b>` },
  { name: "details, dialog, summary and hidden", html: `<details><summary>a</summary><button>hidden btn</button></details><details open><summary>b</summary>shown</details><dialog>closed</dialog><dialog open>opened</dialog><div hidden>h</div><div hidden style="display:block">shown</div><div style="display:none"><p>x</p></div><details><summary hidden>s</summary><summary>t</summary>u</details>` },
  { name: "template, math, svg, xmp, noscript", html: `<template><h1>t</h1><template>x</template><script>'<template>'</script></template><h1>visible</h1><math><mi>x</mi><div>page tag</div></math><svg><title>t</title><g><text>drawn</text></g></svg><xmp><b>shown as written</b></xmp><noscript><p>nojs</p></noscript><textarea><b>no tag</b></textarea><style>p{}</style><iframe>x</iframe>` },
  { name: "xhtml self-closing tags", html: `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title/><script src="a.js"/><meta name="a" content="b"/></head><body><h1/>after<a href="/x"/>text<button/><div/><p>x</p><svg/><xmp/>y</body></html>`, xhtml: true },
  { name: "same page read as html", html: `<h1/>after<a href="/x"/>text<script/>ignored</script><title/>`, xhtml: false },
  { name: "comments, entities, stray angle brackets and odd tags", html: `<!-- <h1>no</h1> -->a < b <3 &amp; &lt;&gt;&quot;&apos;&nbsp;&#65;&#x42;&#0;&#1114112;&bogus; <!DOCTYPE html><?php echo 1 ?><1>x</ >y</p>` },
  { name: "unterminated things", html: `<h1>Open<a href="x` },
  { name: "unterminated script", html: `<h1>a</h1><script>var x = 1;` },
  { name: "unterminated comment", html: `<p>a</p><!-- never ends <h1>x</h1>` },
  { name: "a long label", html: `<h1>${"ก".repeat(2500)}</h1><a href="/x">${"y ".repeat(1500)}</a><button>${"b".repeat(700)}</button>` },
  { name: "empty page", html: `` },
  { name: "only text", html: `สวัสดี ชาวโลก` },
];
