// One forward pass over a page's HTML. The page comes from a stranger, so nothing here may go back over the text:
// an unclosed tag or script ends the scan, as it does in a browser.
import { parseAttributes } from "@/lib/seo";

export type PageScan = {
  title: string;
  h1: string[];
  h2: string[];
  metas: Record<string, string>[];
  links: Record<string, string>[];
  images: { total: number; withAlt: number };
  anchors: { href: string; text: string; /** The link saves a file. */ download?: true }[];
  /** The first <base href>, which every link on the page starts from. */
  base?: string;
  buttons: string[];
  schemaTypes: string[];
  brokenSchema: number;
  /** The structured data holds a price with a figure, not just an offer without one. */
  schemaPrice: boolean;
  scripts: string;
  /** The scripts the browser runs, without the data and templates kept in script tags. */
  code: string;
  /** JSON kept in script tags, which scripts often draw the page from. */
  data: string;
  /** Grey boxes that hold the place of something still to load, or the empty box that Next.js or Nuxt draws the page in. */
  loading: boolean;
  /** Some text says "review", other than a label such as "Review cart", which is a step of paying. */
  saysReview: boolean;
  text: string;
};

/** What is inside is not read as tags; the text of an <xmp> (an old way to show code) is on the page, the others' is not. */
const RAW = new Set(["script", "style", "title", "textarea", "noscript", "svg", "iframe", "xmp", "noembed", "noframes"]);
const BLOCK = /^(p|div|li|ul|ol|br|tr|td|th|h[1-6]|section|article|header|footer|nav|main|button|a|xmp)$/;
/** Not followed as open boxes: tags with no content, the page's own frame, and table columns. */
const NOT_BOX = /^(area|base|basefont|bgsound|br|col|embed|frame|hr|image|img|input|keygen|link|meta|param|source|track|wbr|html|head|body|frameset|template|colgroup)$/;
const HEADINGS = ["h1", "h2", "h3", "h4", "h5", "h6"];
const TABLE_PART = /^(caption|thead|tbody|tfoot|tr|td|th)$/;
/** Their start tags end an open paragraph. */
const CLOSES_P = /^(fieldset|form|div|ul|ol|li|dl|dt|dd|table|section|article|aside|header|footer|main|nav|search|hgroup|details|dialog|figure|figcaption|summary|blockquote|address|menu|dir|pre|listing|xmp|center|p|h[1-6]|hr)$/;
/** Any other box, such as <span>, <abbr> or a site's own <shop-options>, is weak: its end tag does nothing while one of these is open inside it. */
const STRONG = /^(fieldset|form|div|ul|ol|li|dl|dt|dd|table|caption|thead|tbody|tfoot|tr|td|th|section|article|aside|header|footer|main|nav|hgroup|details|figure|figcaption|summary|blockquote|address|menu|dir|pre|listing|xmp|center|button|p|h[1-6]|object|marquee|applet|select)$/;
/** Text styling. When the box around it ends first, a browser opens it again at the next text, so that it goes on. */
const STYLING = /^(a|nobr|b|strong|i|em|u|s|small|big|font|code|strike|tt)$/;
/** Tags that do not open ended styling again, besides those of CLOSES_P. */
const NO_STYLE = /^(base|basefont|bgsound|link|meta|param|source|track|col|colgroup|caption|frame|frameset|html|head|body|template|thead|tbody|tfoot|tr|td|th|rb|rp|rt|rtc|script|style|title|textarea|noscript|iframe|noembed|noframes)$/;
/** Styling neither goes on into these nor comes out of them. */
const APART = /^(caption|td|th|object|marquee|applet)$/;
/** An end tag inside one of these does not reach out of it. */
const EDGE = /^(table|caption|td|th|select|object|marquee|applet)$/;
/** Tags of formulas (MathML) and pictures (SVG), not followed as open boxes either: they hold no fieldset, and a page tag such as <div> ends them. */
const DRAWN = /^(math|mi|mn|mo|ms|mtext|mspace|mrow|mfrac|msqrt|mroot|mstyle|merror|mpadded|mphantom|menclose|msub|msup|msubsup|munder|mover|munderover|mmultiscripts|mprescripts|mtable|mtr|mtd|maction|none|semantics|annotation|annotation-xml|g|defs|use|symbol|path|rect|circle|ellipse|line|polyline|polygon|text|tspan|textpath|clippath|mask|pattern|marker|lineargradient|radialgradient|stop|filter|fe(?!ncedframe)[a-z]+|animate|animatetransform|animatemotion|mpath|set|view|foreignobject|desc|metadata)$/;
/** Page tags that end a formula they are found in; any other tag there is part of the formula. */
const LEAVES_MATH = /^(b|big|blockquote|body|br|center|code|dd|div|dl|dt|em|embed|h[1-6]|head|hr|i|img|li|listing|menu|meta|nobr|ol|p|pre|ruby|s|small|span|strong|strike|sub|sup|table|tt|u|ul|var)$/;
/** Parts of a formula that hold page tags again. */
const MATH_TEXT = /^(mi|mn|mo|ms|mtext|annotation-xml)$/;
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
/** Most text kept for one heading, link or button, so unclosed ones cannot each hold the whole page. */
const MAX_LABEL = 2000;

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (whole, name: string) => {
    if (name[0] !== "#") return ENTITIES[name.toLowerCase()] ?? whole;
    const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();
const tidy = (text: string) => oneLine(decodeEntities(text));

const DISPLAY = /(?:^|;)\s*display\s*:\s*(none|contents|inherit|initial|revert(?:-layer)?|unset|list-item|inline|(?:inline-)?(?:block|flex|grid|table)|table-[a-z-]+|flow-root|ruby|(?:block|inline)\s+(?:flow|flow-root|flex|grid|table))\s*(!\s*important)?\s*(?=;|$)/gi;
const VISIBILITY = /(?:^|;)\s*visibility\s*:\s*(visible|hidden|collapse|inherit|initial|unset)\s*(!\s*important)?\s*(?=;|$)/gi;

/** What a style attribute sets: the last valid value, or the last one marked important. Text inside quotes and brackets sets nothing. */
function styleValue(style: string | undefined, rule: RegExp): string | undefined {
  // One space for many, or the rules would go back over a long run of them from every place in it.
  const found = [...decodeEntities(style ?? "").replace(/\s+/g, " ").replace(/\/\*[\s\S]*?(?:\*\/|$)|"[^"]*"|'[^']*'/g, (part) => (part.startsWith("/") ? " " : "x")).replace(/\([^()]*\)/g, "x").matchAll(rule)];
  return (found.findLast((match) => match[2]) ?? found.at(-1))?.[1].toLowerCase();
}

/** Index of the tag's closing ">", skipping any inside quoted attribute values; -1 when the page ends first. */
function tagEnd(html: string, from: number): number {
  let quote = "";
  for (let at = from; at < html.length; at += 1) {
    const char = html[at];
    if (quote) {
      if (char === quote) quote = "";
    } else if (char === ">") return at;
    else if ((char === '"' || char === "'") && /[=\s]/.test(html[at - 1])) quote = char;
  }
  return -1;
}

/** Index of the raw element's own end tag; "</script-x>" inside a script is not one. */
function rawEnd(lower: string, name: string, from: number): number {
  const tag = `</${name}`;
  let at = lower.indexOf(tag, from);
  while (at >= 0 && !/[\s/>]/.test(lower[at + tag.length] ?? "")) at = lower.indexOf(tag, at + tag.length);
  return at;
}

function collectTypes(node: unknown, into: Set<string>, depth = 0) {
  if (depth > 12 || node === null || typeof node !== "object") return;
  if (Array.isArray(node)) return node.forEach((item) => collectTypes(item, into, depth + 1));
  const record = node as Record<string, unknown>;
  for (const type of [record["@type"]].flat()) if (typeof type === "string") into.add(type.replace(/^https?:\/\/schema\.org\//, ""));
  for (const value of Object.values(record)) collectTypes(value, into, depth + 1);
}

function hasPrice(node: unknown, depth = 0): boolean {
  if (depth > 12 || node === null || typeof node !== "object") return false;
  return Object.entries(node).some(([key, value]) => (/^(?:price|lowPrice|highPrice)$/.test(key) && /^(?:number|string)$/.test(typeof value) && /\d/.test(String(value))) || hasPrice(value, depth + 1));
}

/** `xhtml`: the page was sent as XHTML, where "/>" ends any tag. */
export function scanPage(html: string, xhtml = false): PageScan {
  const lower = html.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());
  const scan: PageScan = { title: "", h1: [], h2: [], metas: [], links: [], images: { total: 0, withAlt: 0 }, anchors: [], buttons: [], schemaTypes: [], brokenSchema: 0, schemaPrice: false, scripts: "", code: "", data: "", loading: false, saysReview: false, text: "" };
  const types = new Set<string>();
  const scripts: string[] = [];
  const code: string[] = [];
  const data: string[] = [];
  const text: string[] = [];
  let templates = 0; // open <template>s: what is inside is not on the page
  // Open boxes, outermost first. A disabled <fieldset> switches off the buttons inside it, except those in its first
  // <legend> child; each box remembers what it added to `blocking`, to take it back when it or a box around it ends.
  const boxes: { name: string; adds: number; hides: number; folds?: boolean; unseen?: boolean; hasLegend: boolean; ended?: string[] }[] = [];
  let ended: string[] = []; // styling to open again; what waited outside a cell is kept with the cell
  const places = new Map<string, number[]>(); // where in `boxes` each name was opened, so no end tag searches the list
  const lastPlace = (name: string) => {
    const opened = places.get(name) ?? [];
    while (opened.length > 0 && boxes[opened[opened.length - 1]]?.name !== name) opened.pop(); // ended since
    return opened.at(-1) ?? -1;
  };
  const strong: number[] = []; // where the boxes are that hold back a weak end tag
  const edges: number[] = []; // where the boxes are that no end tag reaches out of
  let blocking = 0;
  let hiding = 0; // open boxes that are not on the screen
  const endFrom = (place: number, forGood = -1) => {
    const styles: string[] = [];
    let cell: string[] | undefined;
    for (const [index, box] of boxes.splice(place).entries()) {
      blocking -= box.adds;
      hiding -= box.hides;
      if (!cell && STYLING.test(box.name) && place + index !== forGood) styles.push(box.name);
      cell ??= box.ended;
    }
    const all = cell ? cell.concat(styles) : styles.concat(ended);
    const alike = new Map<string, number>();
    ended = [];
    for (const name of all.reverse()) {
      const count = (alike.get(name) ?? 0) + 1;
      alike.set(name, count);
      if (count <= 3) ended.push(name); // a browser opens only the last three alike
    }
    ended.reverse();
    while (strong.length > 0 && strong[strong.length - 1] >= place) strong.pop();
    while (edges.length > 0 && edges[edges.length - 1] >= place) edges.pop();
  };
  const push = (name: string, adds = 0) => {
    if (!places.has(name)) places.set(name, []);
    places.get(name)?.push(boxes.length);
    if (STRONG.test(name)) strong.push(boxes.length);
    if (EDGE.test(name)) edges.push(boxes.length);
    boxes.push({ unseen: boxes.at(-1)?.unseen, name, adds, hides: 0, hasLegend: false, ended: APART.test(name) ? ended.splice(0) : undefined });
  };
  /** Opens the ended styling again, before text or a tag that goes inside it. */
  const reopen = () => {
    if (ended.length === 0 || /^(table|thead|tbody|tfoot|tr)$/.test(boxes.at(-1)?.name ?? "")) return;
    for (const name of ended.splice(0)) push(name);
  };
  /** Ends the plain boxes from `place` up to the next strong one. */
  const endPlain = (place: number) => {
    let end = place;
    while (end < place + 500 && !STRONG.test(boxes[end].name)) end += 1; // no further, so a hostile page cannot make every end tag search it all
    for (let at = end - 1; at >= place; at -= 1) {
      const box = boxes[at];
      if (box.name === "" || STYLING.test(box.name)) continue;
      blocking -= box.adds;
      hiding -= box.hides;
      Object.assign(box, { name: "", adds: 0, hides: 0 });
    }
  };
  const openBox = (name: string, disabled: boolean) => {
    if (TABLE_PART.test(name)) {
      if (lastPlace("table") < 0) return; // a cell outside a table is ignored
      const above = name === "tr" ? ["table", "thead", "tbody", "tfoot"] : /^t[dh]$/.test(name) ? ["table", "thead", "tbody", "tfoot", "tr"] : ["table"];
      endFrom(Math.max(...above.map(lastPlace)) + 1); // a new cell or row ends the one before it
    }
    if (name === "form" && lastPlace("form") >= 0) return; // so is a form inside a form
    if (name === "select" && lastPlace(name) > Math.max(lastPlace("table"), lastPlace("td"), lastPlace("th"))) return closeBox(name); // a list inside a list only ends it
    if (/^(li|dd|dt)$/.test(name)) {
      for (const place of strong.slice(-50).reverse()) { // a new item ends the one before it, but not out of an inner list
        const box = boxes[place].name;
        if (name === "li" ? box === "li" : /^d[dt]$/.test(box)) {
          endFrom(place);
          break;
        }
        if (!/^(address|div|p)$/.test(box)) break;
      }
    }
    if (CLOSES_P.test(name) && lastPlace("p") > lastPlace("button")) closeBox("p"); // a paragraph holds no other box
    if (NOT_BOX.test(name) || DRAWN.test(name)) return NO_STYLE.test(name) || name === "hr" ? undefined : reopen();
    if (name === "a" || name === "nobr") closeBox(name); // a link holds no other link
    if (/^opt(ion|group)$/.test(name) && boxes.at(-1)?.name === "option") endFrom(boxes.length - 1); // nor a choice another choice
    if (HEADINGS.includes(name) && HEADINGS.includes(boxes.at(-1)?.name ?? "")) endFrom(boxes.length - 1); // nor a heading another heading
    if (!NO_STYLE.test(name) && (!CLOSES_P.test(name) || name === "xmp")) reopen();
    const parent = boxes.at(-1);
    let adds = name === "fieldset" && disabled ? 1 : 0;
    if (name === "legend" && parent?.name === "fieldset" && !parent.hasLegend) {
      parent.hasLegend = true;
      adds = -parent.adds;
    }
    blocking += adds;
    push(name, adds);
  };
  const closeBox = (name: string) => {
    if (STYLING.test(name) && ended.includes(name)) return void ended.splice(ended.lastIndexOf(name), 1);
    const place = HEADINGS.includes(name) ? Math.max(...HEADINGS.map(lastPlace)) : lastPlace(name); // any heading's end tag ends the open one
    // As in a browser, an end tag does not reach out of a table, its cell or a list of choices, </li> not out of an inner list, and a weak one does not end a stronger box.
    const cell = name === "table" ? -1 : TABLE_PART.test(name) ? lastPlace("table") : edges.at(-1) ?? -1;
    const held = !STRONG.test(name) && !STYLING.test(name) && name !== "dialog" && name !== "search" ? strong.at(-1) ?? -1 : -1;
    const list = name === "li" ? Math.max(lastPlace("ul"), lastPlace("ol")) : -1;
    if (place < 0 || place < cell || place < held || place < list) return;
    if (name === "form") while (/^(li|dd|dt|p|option|optgroup|rb|rp|rt|rtc)$/.test(boxes.at(-1)?.name ?? "")) endFrom(boxes.length - 1); // these need no end tag
    if (STYLING.test(name) && place > (strong.at(-1) ?? -1)) {
      endFrom(place, place);
    } else if (name === "form" || STYLING.test(name)) {
      hiding -= boxes[place].hides;
      Object.assign(boxes[place], { name: "", hides: 0 });
      if (name === "form") strong.splice(strong.lastIndexOf(place), 1);
      else endPlain(place + 1);
    } else {
      endFrom(place);
    }
    while (boxes.at(-1)?.name === "") boxes.pop();
  };
  // Text of the open heading, link or button; one of each can be open at a time.
  const open: Partial<Record<"h1" | "h2" | "a" | "button", { parts: string[]; size: number; href: string; download: boolean; isButton: boolean }>> = {};
  const close = (name: string) => {
    if (name !== "h1" && name !== "h2" && name !== "a" && name !== "button") return;
    const current = open[name];
    if (!current) return;
    delete open[name];
    const value = oneLine(current.parts.join("")).slice(0, 500);
    if (current.isButton) scan.buttons.push(value);
    else if (name === "a") scan.anchors.push({ href: current.href, text: value, ...(current.download && { download: true }) });
    else if (name === "button") scan.buttons.push(value);
    else scan[name].push(value);
  };
  // One heading, paragraph or button at a time: tags may split a word, and "Review" may stand above "Cart was easy to use".
  let line: string[] = [];
  const endLine = () => {
    const words = line.join("");
    line = [];
    if (/\breviews?\b/i.test(words) && !(words.length < 200 && /^\s*review\s+(?:your\s+)?(?:cart|bag|order)\s*$/i.test(words))) scan.saysReview = true;
  };
  const addText = (source: string, asWritten = false) => {
    if (source === "" || templates > 0) return;
    const piece = asWritten ? source : decodeEntities(source);
    text.push(piece);
    line.push(piece);
    for (const current of Object.values(open)) {
      if (current.size >= MAX_LABEL) continue;
      const part = piece.replace(/\s+/g, " ").slice(0, MAX_LABEL - current.size);
      current.size += part.length;
      current.parts.push(part);
    }
  };

  let formula = false; // inside a <math>
  let at = 0;
  while (at < html.length) {
    const start = html.indexOf("<", at);
    if (start !== at && templates === 0) reopen();
    addText(html.slice(at, start < 0 ? html.length : start));
    if (start < 0) break;
    if (html.startsWith("<!--", start)) {
      const end = html.indexOf("-->", start + 4);
      if (end < 0) break;
      at = end + 3;
      continue;
    }
    const closing = html[start + 1] === "/";
    const name = /^[a-z][^\s/>]*/.exec(lower.slice(start + (closing ? 2 : 1), start + 64))?.[0];
    if (!name && html[start + 1] !== "!" && html[start + 1] !== "?") {
      addText("<");
      at = start + 1;
      continue;
    }
    const end = tagEnd(html, start + 1);
    if (end < 0) break;
    at = end + 1;
    if (!name) continue;
    if (BLOCK.test(name)) {
      if (templates === 0) endLine();
      addText(" ");
    }
    const selfClosed = html[end - 1] === "/";
    const empty = xhtml && selfClosed;
    const raw = RAW.has(name) && !((xhtml || formula) && /^(xmp|noembed|noframes)$/.test(name)); // these three are plain tags outside HTML
    if (name === "template" && !empty) templates = Math.max(0, templates + (closing ? -1 : 1));
    if (closing) {
      if (templates > 0) continue;
      if (name === "math" || name === "p" || name === "br" || lastPlace(name) >= 0) formula = false; // so does the end of a box around it
      close(name);
      closeBox(name);
      continue;
    }
    if (templates > 0) {
      if (!raw || empty) continue;
      const stop = rawEnd(lower, name, at); // a script's text may look like tags
      if (stop < 0) break;
      at = stop;
      continue;
    }
    const attributes = parseAttributes(html.slice(start, Math.min(end + 1, start + 20_000)));
    if (name === "math") formula = !selfClosed;
    else if (LEAVES_MATH.test(name) || (MATH_TEXT.test(name) && !selfClosed)) formula = false;
    const emptyApp = /^__(next|nuxt)$/.test(attributes.id ?? "") && /^(?:\s|<!--[^>]*-->)*<\//.test(html.slice(at, at + 200));
    const display = styleValue(attributes.style, DISPLAY);
    const hidden = display === "none" || (/^(dialog|details)$/.test(name) && !("open" in attributes)) || ("hidden" in attributes && display === undefined); // kept for later, such as for a search
    if (name === "button") closeBox(name); // a button holds no other button
    if (name === "input" || name === "textarea") closeBox("select"); // nor a list of choices a field; newer Chromium keeps a <textarea> in it, but where browsers differ a buy button counts
    const disabled = (name !== "a" && "disabled" in attributes) || (blocking > 0 && (name === "button" || name === "input")) || attributes["aria-disabled"]?.toLowerCase() === "true"; // a sold-out "Buy now" cannot be pressed
    const boxBefore = boxes.at(-1);
    if (name === "svg") reopen();
    else if (!formula && !empty && (!raw || name === "xmp")) openBox(name, "disabled" in attributes);
    const box = boxes.at(-1);
    // A part inside may show itself again, so each box takes this from the one around it.
    const visibility = styleValue(attributes.style, VISIBILITY);
    const opened = !empty && box?.name === name && box !== boxBefore;
    const unseen = visibility && !/^(inherit|unset)$/.test(visibility) ? /^(hidden|collapse)$/.test(visibility) : box?.unseen === true;
    if (opened) box.unseen = unseen; // boxes inside start from this
    const details = name === "summary" && box?.name === name ? boxes.at(-2) : undefined;
    const unfolded = details?.folds === true;
    if (details) details.folds = false; // only the first <summary> shows, or none when that one is hidden
    if (hidden && opened && box.hides === 0) {
      box.hides = 1;
      box.folds = name === "details" && display !== "none" && !("hidden" in attributes);
      hiding += 1;
    } else if (box && unfolded) {
      box.hides = -1; // the one part of a closed <details> on the screen
      hiding -= 1;
    }
    // A hidden <body> does not count as hidden: a script that has not run yet will show it, or nobody could use the page.
    if ((!raw || name === "svg") && !/^(link|meta|input)$/.test(name) && !hidden && !unseen && hiding === 0 && (emptyApp || attributes["aria-busy"] === "true" || /skeleton/i.test(attributes.class ?? ""))) scan.loading = true;
    if (name === "meta") scan.metas.push(attributes);
    else if (name === "link") scan.links.push(attributes);
    else if (name === "base" && attributes.href !== undefined) scan.base ??= decodeEntities(attributes.href); // an empty one counts too: it keeps the page's own address
    else if (name === "img") {
      scan.images.total += 1;
      if ("alt" in attributes) scan.images.withAlt += 1;
      if (attributes.alt) addText(` ${attributes.alt} `);
    } else if (name === "input") {
      const type = (attributes.type ?? "").toLowerCase();
      const label = type === "submit" || type === "button" ? attributes.value : type === "image" ? attributes.alt : "";
      if (label && !disabled) scan.buttons.push(tidy(label).slice(0, 500));
    } else if (name === "h1" || name === "h2" || name === "a" || name === "button") {
      close(name);
      if (disabled && name === "button") continue;
      const href = disabled ? "" : decodeEntities(attributes.href ?? "").trim();
      open[name] = { parts: attributes["aria-label"] ? [`${decodeEntities(attributes["aria-label"])} `] : [], size: 0, href, download: "download" in attributes, isButton: name === "a" && href === "" && !disabled && attributes.role?.toLowerCase() === "button" };
    }
    if (empty) close(name);
    if (!raw || empty || (selfClosed && name !== "xmp")) continue; // HTML ends only an <svg/> there, but reading on loses less than stopping
    const stop = rawEnd(lower, name, at);
    const content = html.slice(at, stop < 0 ? html.length : stop);
    if (name === "xmp") addText(content, true);
    if (name === "title" && !scan.title) scan.title = tidy(content);
    if (name === "script") {
      if ((attributes.type ?? "").toLowerCase().includes("ld+json")) {
        try {
          const data: unknown = JSON.parse(content);
          collectTypes(data, types);
          scan.schemaPrice ||= hasPrice(data);
        } catch {
          scan.brokenSchema += 1;
        }
      } else {
        scripts.push(attributes.src ?? content); // what stands inside a script with an address does not run
        if (!("src" in attributes) && /^\s*(?:module|(?:text|application)\/(?:x-)?(?:java|ecma)script(?:1\.[0-5])?)?\s*$/i.test(attributes.type ?? "")) code.push(content);
        else if (/json\s*$/i.test(attributes.type ?? "")) data.push(content);
      }
    }
    if (stop < 0) break;
    at = stop;
  }
  for (const name of Object.keys(open)) close(name);
  endLine();
  scan.schemaTypes = [...types];
  scan.scripts = scripts.join("\n");
  scan.code = code.join("\n\f\n"); // a page break tells one script from the next
  scan.data = data.join("\n");
  scan.text = oneLine(text.join(""));
  return scan;
}
