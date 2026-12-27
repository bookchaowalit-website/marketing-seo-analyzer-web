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

type Box = { name: string; adds: number; hides: number; folds?: boolean; unseen?: boolean; hasLegend: boolean; ended?: string[] };
/** Text of an open heading, link or button; one of each can be open at a time. */
type Label = { parts: string[]; size: number; href: string; download: boolean; isButton: boolean };
type LabelName = "h1" | "h2" | "a" | "button";
/** One tag of the page, found by the scan loop. */
type Tag = { name: string; selfClosed: boolean; empty: boolean; raw: boolean };

/** `xhtml`: the page was sent as XHTML, where "/>" ends any tag. */
export function scanPage(html: string, xhtml = false): PageScan {
  return new PageScanner(html, xhtml).run();
}

class PageScanner {
  private readonly lower: string;
  private readonly scan: PageScan = { title: "", h1: [], h2: [], metas: [], links: [], images: { total: 0, withAlt: 0 }, anchors: [], buttons: [], schemaTypes: [], brokenSchema: 0, schemaPrice: false, scripts: "", code: "", data: "", loading: false, saysReview: false, text: "" };
  private readonly types = new Set<string>();
  private readonly scripts: string[] = [];
  private readonly code: string[] = [];
  private readonly data: string[] = [];
  private readonly text: string[] = [];
  private templates = 0; // open <template>s: what is inside is not on the page
  // Open boxes, outermost first. A disabled <fieldset> switches off the buttons inside it, except those in its first
  // <legend> child; each box remembers what it added to `blocking`, to take it back when it or a box around it ends.
  private readonly boxes: Box[] = [];
  private ended: string[] = []; // styling to open again; what waited outside a cell is kept with the cell
  private readonly places = new Map<string, number[]>(); // where in `boxes` each name was opened, so no end tag searches the list
  private readonly strong: number[] = []; // where the boxes are that hold back a weak end tag
  private readonly edges: number[] = []; // where the boxes are that no end tag reaches out of
  private blocking = 0;
  private hiding = 0; // open boxes that are not on the screen
  private readonly labels: Partial<Record<LabelName, Label>> = {};
  // One heading, paragraph or button at a time: tags may split a word, and "Review" may stand above "Cart was easy to use".
  private line: string[] = [];
  private formula = false; // inside a <math>
  private at = 0;

  constructor(private readonly html: string, private readonly xhtml: boolean) {
    this.lower = html.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());
  }

  run(): PageScan {
    while (this.at < this.html.length && this.step()) continue;
    for (const name of Object.keys(this.labels)) this.close(name);
    this.endLine();
    const { scan } = this;
    scan.schemaTypes = [...this.types];
    scan.scripts = this.scripts.join("\n");
    scan.code = this.code.join("\n\f\n"); // a page break tells one script from the next
    scan.data = this.data.join("\n");
    scan.text = oneLine(this.text.join(""));
    return scan;
  }

  // ---- The open boxes -------------------------------------------------------------------------------------------

  private lastPlace(name: string): number {
    const opened = this.places.get(name) ?? [];
    while (opened.length > 0 && this.boxes[opened[opened.length - 1]]?.name !== name) opened.pop(); // ended since
    return opened.at(-1) ?? -1;
  }

  private endFrom(place: number, forGood = -1) {
    const styles: string[] = [];
    let cell: string[] | undefined;
    for (const [index, box] of this.boxes.splice(place).entries()) {
      this.blocking -= box.adds;
      this.hiding -= box.hides;
      if (!cell && STYLING.test(box.name) && place + index !== forGood) styles.push(box.name);
      cell ??= box.ended;
    }
    const all = cell ? cell.concat(styles) : styles.concat(this.ended);
    const alike = new Map<string, number>();
    this.ended = [];
    for (const name of all.reverse()) {
      const count = (alike.get(name) ?? 0) + 1;
      alike.set(name, count);
      if (count <= 3) this.ended.push(name); // a browser opens only the last three alike
    }
    this.ended.reverse();
    while (this.strong.length > 0 && this.strong[this.strong.length - 1] >= place) this.strong.pop();
    while (this.edges.length > 0 && this.edges[this.edges.length - 1] >= place) this.edges.pop();
  }

  private push(name: string, adds = 0) {
    if (!this.places.has(name)) this.places.set(name, []);
    this.places.get(name)?.push(this.boxes.length);
    if (STRONG.test(name)) this.strong.push(this.boxes.length);
    if (EDGE.test(name)) this.edges.push(this.boxes.length);
    this.boxes.push({ unseen: this.boxes.at(-1)?.unseen, name, adds, hides: 0, hasLegend: false, ended: APART.test(name) ? this.ended.splice(0) : undefined });
  }

  /** Opens the ended styling again, before text or a tag that goes inside it. */
  private reopen() {
    if (this.ended.length === 0 || /^(table|thead|tbody|tfoot|tr)$/.test(this.boxes.at(-1)?.name ?? "")) return;
    for (const name of this.ended.splice(0)) this.push(name);
  }

  /** Ends the plain boxes from `place` up to the next strong one. */
  private endPlain(place: number) {
    let end = place;
    while (end < place + 500 && !STRONG.test(this.boxes[end].name)) end += 1; // no further, so a hostile page cannot make every end tag search it all
    for (let at = end - 1; at >= place; at -= 1) {
      const box = this.boxes[at];
      if (box.name === "" || STYLING.test(box.name)) continue;
      this.blocking -= box.adds;
      this.hiding -= box.hides;
      Object.assign(box, { name: "", adds: 0, hides: 0 });
    }
  }

  private openBox(name: string, disabled: boolean) {
    if (TABLE_PART.test(name)) {
      if (this.lastPlace("table") < 0) return; // a cell outside a table is ignored
      const above = name === "tr" ? ["table", "thead", "tbody", "tfoot"] : /^t[dh]$/.test(name) ? ["table", "thead", "tbody", "tfoot", "tr"] : ["table"];
      this.endFrom(Math.max(...above.map((part) => this.lastPlace(part))) + 1); // a new cell or row ends the one before it
    }
    if (name === "form" && this.lastPlace("form") >= 0) return; // so is a form inside a form
    if (name === "select" && this.lastPlace(name) > Math.max(this.lastPlace("table"), this.lastPlace("td"), this.lastPlace("th"))) return this.closeBox(name); // a list inside a list only ends it
    if (/^(li|dd|dt)$/.test(name)) {
      for (const place of this.strong.slice(-50).reverse()) { // a new item ends the one before it, but not out of an inner list
        const box = this.boxes[place].name;
        if (name === "li" ? box === "li" : /^d[dt]$/.test(box)) {
          this.endFrom(place);
          break;
        }
        if (!/^(address|div|p)$/.test(box)) break;
      }
    }
    if (CLOSES_P.test(name) && this.lastPlace("p") > this.lastPlace("button")) this.closeBox("p"); // a paragraph holds no other box
    if (NOT_BOX.test(name) || DRAWN.test(name)) return NO_STYLE.test(name) || name === "hr" ? undefined : this.reopen();
    if (name === "a" || name === "nobr") this.closeBox(name); // a link holds no other link
    if (/^opt(ion|group)$/.test(name) && this.boxes.at(-1)?.name === "option") this.endFrom(this.boxes.length - 1); // nor a choice another choice
    if (HEADINGS.includes(name) && HEADINGS.includes(this.boxes.at(-1)?.name ?? "")) this.endFrom(this.boxes.length - 1); // nor a heading another heading
    if (!NO_STYLE.test(name) && (!CLOSES_P.test(name) || name === "xmp")) this.reopen();
    const parent = this.boxes.at(-1);
    let adds = name === "fieldset" && disabled ? 1 : 0;
    if (name === "legend" && parent?.name === "fieldset" && !parent.hasLegend) {
      parent.hasLegend = true;
      adds = -parent.adds;
    }
    this.blocking += adds;
    this.push(name, adds);
  }

  private closeBox(name: string) {
    const { boxes, strong, edges, ended } = this;
    if (STYLING.test(name) && ended.includes(name)) return void ended.splice(ended.lastIndexOf(name), 1);
    const place = HEADINGS.includes(name) ? Math.max(...HEADINGS.map((heading) => this.lastPlace(heading))) : this.lastPlace(name); // any heading's end tag ends the open one
    // As in a browser, an end tag does not reach out of a table, its cell or a list of choices, </li> not out of an inner list, and a weak one does not end a stronger box.
    const cell = name === "table" ? -1 : TABLE_PART.test(name) ? this.lastPlace("table") : edges.at(-1) ?? -1;
    const held = !STRONG.test(name) && !STYLING.test(name) && name !== "dialog" && name !== "search" ? strong.at(-1) ?? -1 : -1;
    const list = name === "li" ? Math.max(this.lastPlace("ul"), this.lastPlace("ol")) : -1;
    if (place < 0 || place < cell || place < held || place < list) return;
    if (name === "form") while (/^(li|dd|dt|p|option|optgroup|rb|rp|rt|rtc)$/.test(boxes.at(-1)?.name ?? "")) this.endFrom(boxes.length - 1); // these need no end tag
    if (STYLING.test(name) && place > (strong.at(-1) ?? -1)) {
      this.endFrom(place, place);
    } else if (name === "form" || STYLING.test(name)) {
      this.hiding -= boxes[place].hides;
      Object.assign(boxes[place], { name: "", hides: 0 });
      if (name === "form") strong.splice(strong.lastIndexOf(place), 1);
      else this.endPlain(place + 1);
    } else {
      this.endFrom(place);
    }
    while (boxes.at(-1)?.name === "") boxes.pop();
  }

  // ---- Text, and the labels of headings, links and buttons ------------------------------------------------------

  private close(name: string) {
    if (name !== "h1" && name !== "h2" && name !== "a" && name !== "button") return;
    const current = this.labels[name];
    if (!current) return;
    delete this.labels[name];
    const { scan } = this;
    const value = oneLine(current.parts.join("")).slice(0, 500);
    if (current.isButton) scan.buttons.push(value);
    else if (name === "a") scan.anchors.push({ href: current.href, text: value, ...(current.download && { download: true }) });
    else if (name === "button") scan.buttons.push(value);
    else scan[name].push(value);
  }

  private endLine() {
    const words = this.line.join("");
    this.line = [];
    if (/\breviews?\b/i.test(words) && !(words.length < 200 && /^\s*review\s+(?:your\s+)?(?:cart|bag|order)\s*$/i.test(words))) this.scan.saysReview = true;
  }

  private addText(source: string, asWritten = false) {
    if (source === "" || this.templates > 0) return;
    const piece = asWritten ? source : decodeEntities(source);
    this.text.push(piece);
    this.line.push(piece);
    for (const current of Object.values(this.labels)) {
      if (current.size >= MAX_LABEL) continue;
      const part = piece.replace(/\s+/g, " ").slice(0, MAX_LABEL - current.size);
      current.size += part.length;
      current.parts.push(part);
    }
  }

  // ---- One tag at a time ----------------------------------------------------------------------------------------

  /** Reads up to and including the next tag; false when the page ends there. */
  private step(): boolean {
    const { html, lower } = this;
    const start = html.indexOf("<", this.at);
    if (start !== this.at && this.templates === 0) this.reopen();
    this.addText(html.slice(this.at, start < 0 ? html.length : start));
    if (start < 0) return false;
    if (html.startsWith("<!--", start)) {
      const end = html.indexOf("-->", start + 4);
      if (end < 0) return false;
      this.at = end + 3;
      return true;
    }
    const closing = html[start + 1] === "/";
    const name = /^[a-z][^\s/>]*/.exec(lower.slice(start + (closing ? 2 : 1), start + 64))?.[0];
    if (!name && html[start + 1] !== "!" && html[start + 1] !== "?") {
      this.addText("<");
      this.at = start + 1;
      return true;
    }
    const end = tagEnd(html, start + 1);
    if (end < 0) return false;
    this.at = end + 1;
    if (!name) return true;
    if (BLOCK.test(name)) {
      if (this.templates === 0) this.endLine();
      this.addText(" ");
    }
    const selfClosed = html[end - 1] === "/";
    const empty = this.xhtml && selfClosed;
    const raw = RAW.has(name) && !((this.xhtml || this.formula) && /^(xmp|noembed|noframes)$/.test(name)); // these three are plain tags outside HTML
    if (name === "template" && !empty) this.templates = Math.max(0, this.templates + (closing ? -1 : 1));
    if (closing) {
      this.endTag(name);
      return true;
    }
    const tag: Tag = { name, selfClosed, empty, raw };
    if (this.templates > 0) return this.skipInTemplate(tag);
    return this.startTag(tag, parseAttributes(html.slice(start, Math.min(end + 1, start + 20_000))));
  }

  private endTag(name: string) {
    if (this.templates > 0) return;
    if (name === "math" || name === "p" || name === "br" || this.lastPlace(name) >= 0) this.formula = false; // so does the end of a box around it
    this.close(name);
    this.closeBox(name);
  }

  /** A start tag inside a <template>: only the end of its script's text is looked for. */
  private skipInTemplate({ name, empty, raw }: Tag): boolean {
    if (!raw || empty) return true;
    const stop = rawEnd(this.lower, name, this.at); // a script's text may look like tags
    if (stop < 0) return false;
    this.at = stop;
    return true;
  }

  private startTag(tag: Tag, attributes: Record<string, string>): boolean {
    const { name, selfClosed, empty, raw } = tag;
    if (name === "math") this.formula = !selfClosed;
    else if (LEAVES_MATH.test(name) || (MATH_TEXT.test(name) && !selfClosed)) this.formula = false;
    const emptyApp = /^__(next|nuxt)$/.test(attributes.id ?? "") && /^(?:\s|<!--[^>]*-->)*<\//.test(this.html.slice(this.at, this.at + 200));
    const display = styleValue(attributes.style, DISPLAY);
    const hidden = display === "none" || (/^(dialog|details)$/.test(name) && !("open" in attributes)) || ("hidden" in attributes && display === undefined); // kept for later, such as for a search
    if (name === "button") this.closeBox(name); // a button holds no other button
    if (name === "input" || name === "textarea") this.closeBox("select"); // nor a list of choices a field; newer Chromium keeps a <textarea> in it, but where browsers differ a buy button counts
    const disabled = this.isDisabled(name, attributes);
    const unseen = this.trackBox(tag, attributes, hidden, display);
    // A hidden <body> does not count as hidden: a script that has not run yet will show it, or nobody could use the page.
    if ((!raw || name === "svg") && !/^(link|meta|input)$/.test(name) && !hidden && !unseen && this.hiding === 0 && (emptyApp || attributes["aria-busy"] === "true" || /skeleton/i.test(attributes.class ?? ""))) this.scan.loading = true;
    if (this.collect(name, attributes, disabled)) return true;
    if (empty) this.close(name);
    if (!raw || empty || (selfClosed && name !== "xmp")) return true; // HTML ends only an <svg/> there, but reading on loses less than stopping
    return this.rawContent(name, attributes);
  }

  /** A sold-out "Buy now" cannot be pressed. */
  private isDisabled(name: string, attributes: Record<string, string>): boolean {
    return (name !== "a" && "disabled" in attributes) || (this.blocking > 0 && (name === "button" || name === "input")) || attributes["aria-disabled"]?.toLowerCase() === "true";
  }

  /** Opens the box of a start tag and works out whether it, or what is in it, is on the screen; true when `visibility` hides it. */
  private trackBox({ name, empty, raw }: Tag, attributes: Record<string, string>, hidden: boolean, display: string | undefined): boolean {
    const { boxes } = this;
    const boxBefore = boxes.at(-1);
    if (name === "svg") this.reopen();
    else if (!this.formula && !empty && (!raw || name === "xmp")) this.openBox(name, "disabled" in attributes);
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
      this.hiding += 1;
    } else if (box && unfolded) {
      box.hides = -1; // the one part of a closed <details> on the screen
      this.hiding -= 1;
    }
    return unseen;
  }

  /** What a tag adds to the page's lists; true when nothing else is to be done with it. */
  private collect(name: string, attributes: Record<string, string>, disabled: boolean): boolean {
    const { scan } = this;
    if (name === "meta") scan.metas.push(attributes);
    else if (name === "link") scan.links.push(attributes);
    else if (name === "base" && attributes.href !== undefined) scan.base ??= decodeEntities(attributes.href); // an empty one counts too: it keeps the page's own address
    else if (name === "img") {
      scan.images.total += 1;
      if ("alt" in attributes) scan.images.withAlt += 1;
      if (attributes.alt) this.addText(` ${attributes.alt} `);
    } else if (name === "input") {
      const type = (attributes.type ?? "").toLowerCase();
      const label = type === "submit" || type === "button" ? attributes.value : type === "image" ? attributes.alt : "";
      if (label && !disabled) scan.buttons.push(tidy(label).slice(0, 500));
    } else if (name === "h1" || name === "h2" || name === "a" || name === "button") {
      return this.openLabel(name, attributes, disabled);
    }
    return false;
  }

  /** Starts the text kept for a heading, link or button; true for a disabled button, which has none. */
  private openLabel(name: LabelName, attributes: Record<string, string>, disabled: boolean): boolean {
    this.close(name);
    if (disabled && name === "button") return true;
    const href = disabled ? "" : decodeEntities(attributes.href ?? "").trim();
    this.labels[name] = { parts: attributes["aria-label"] ? [`${decodeEntities(attributes["aria-label"])} `] : [], size: 0, href, download: "download" in attributes, isButton: name === "a" && href === "" && !disabled && attributes.role?.toLowerCase() === "button" };
    return false;
  }

  /** The text of a script, style, title and the like, which is not read as tags; false when the page ends in it. */
  private rawContent(name: string, attributes: Record<string, string>): boolean {
    const stop = rawEnd(this.lower, name, this.at);
    const content = this.html.slice(this.at, stop < 0 ? this.html.length : stop);
    if (name === "xmp") this.addText(content, true);
    if (name === "title" && !this.scan.title) this.scan.title = tidy(content);
    if (name === "script") this.script(attributes, content);
    if (stop < 0) return false;
    this.at = stop;
    return true;
  }

  private script(attributes: Record<string, string>, content: string) {
    const type = attributes.type ?? "";
    if (type.toLowerCase().includes("ld+json")) {
      try {
        const parsed: unknown = JSON.parse(content);
        collectTypes(parsed, this.types);
        this.scan.schemaPrice ||= hasPrice(parsed);
      } catch {
        this.scan.brokenSchema += 1;
      }
      return;
    }
    this.scripts.push(attributes.src ?? content); // what stands inside a script with an address does not run
    if (!("src" in attributes) && /^\s*(?:module|(?:text|application)\/(?:x-)?(?:java|ecma)script(?:1\.[0-5])?)?\s*$/i.test(type)) this.code.push(content);
    else if (/json\s*$/i.test(type)) this.data.push(content);
  }
}
