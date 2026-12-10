import { describe, expect, it } from "vitest";
import { SAMPLE, altProblem, findDescription, isBlank, findH1, findTitle, formatReport, inspect, parseAttributes, verdict } from "@/lib/seo";

const check = (html: string, name: string) => inspect(html).checks.find((c) => c.name === name)!;
const failing = (html: string) => inspect(html).checks.filter((c) => c.applicable && !c.ok).map((c) => c.name);

describe("inspect on the sample", () => {
  it("does not score the sample 100: a short meta description and a generic image alt are flagged", () => {
    const report = inspect(SAMPLE);
    expect(report.score).toBe(75);
    expect(failing(SAMPLE)).toEqual(["Meta description", "Image alt is descriptive"]);
    expect(check(SAMPLE, "Meta description").tip).toContain("50+ characters");
    expect(check(SAMPLE, "Image alt is descriptive")).toMatchObject({ ok: false, detail: '0/1 descriptive: alt "image"' });
  });

  it("gives every failing applicable check a fix tip", () => {
    for (const html of [SAMPLE, "", "<h1>Hello</h1><img src=a.png alt=x>"]) {
      for (const c of inspect(html).checks) {
        if (c.applicable && !c.ok) expect(c.tip, c.name).toBeTruthy();
      }
    }
  });

  it("scores an empty snapshot 0: with no images the alt checks are not applicable (ok stays true for older MCP callers that filter on !ok)", () => {
    const report = inspect("");
    expect(report.score).toBe(0);
    expect(check("", "Title present").detail).toBe("missing");
    expect(check("", "Images have alt")).toEqual({ name: "Images have alt", ok: true, applicable: false, detail: "no images" });
    expect(check("", "Image alt is descriptive")).toMatchObject({ ok: true, applicable: false });
    expect(check("", "H1 is descriptive")).toMatchObject({ ok: true, applicable: false, detail: "no h1" });
  });

  it("leaves the alt checks out of the score when there are no images", () => {
    const noImages = SAMPLE.replace(/<img[^>]*>\n?/, "");
    // Six applicable checks, one failing (the short meta description): 5 of 6.
    expect(inspect(noImages).score).toBe(83);
    expect(formatReport("x", inspect(noImages))).toContain("N/A Images have alt — no images");
    expect(formatReport("x", inspect(noImages))).toContain("N/A Image alt is descriptive — no images");
  });

  it("knows a whitespace-only snapshot is blank", () => {
    expect(isBlank(" \n\t")).toBe(true);
    expect(isBlank("<p>x</p>")).toBe(false);
  });
});

describe("title", () => {
  it("reads a title with attributes or surrounding whitespace", () => {
    expect(findTitle('<title lang="en">\n  My page  \n</title>')).toBe("My page");
  });
});

describe("meta description", () => {
  it("keeps an apostrophe inside a double-quoted description", () => {
    expect(findDescription(`<meta name="description" content="Don't miss the launch notes for this week">`)).toBe("Don't miss the launch notes for this week");
  });

  it("measures the full description in the report, not the text up to the apostrophe", () => {
    const html = `<meta name="description" content="Don't miss the launch notes we wrote for this week's release">`;
    expect(check(html, "Meta description")).toMatchObject({ ok: true, detail: "60 chars" });
  });

  it("finds it in either attribute order and any case", () => {
    expect(findDescription('<META content="abc" NAME="Description">')).toBe("abc");
  });

  it("ignores other meta tags", () => {
    expect(findDescription('<meta name="og:description" content="x"><meta name="keywords" content="y">')).toBe("");
  });
});

describe("h1", () => {
  it("counts an h1 whose text sits in nested elements", () => {
    expect(findH1('<h1 class="hero"><span>Big</span> <em>idea</em></h1>')).toBe("Big idea");
    expect(check("<h1><span>Hi</span></h1>", "H1 present").ok).toBe(true);
  });

  it("flags a placeholder or very short h1 even though it is present", () => {
    expect(check("<h1>Hello</h1>", "H1 present").ok).toBe(true);
    expect(check("<h1>Hello</h1>", "H1 is descriptive")).toMatchObject({ ok: false, applicable: true, detail: "1 word, 5 chars" });
    expect(check("<h1>Our blog</h1>", "H1 is descriptive").ok).toBe(false); // two words
    expect(check("<h1>Lorem ipsum dolor sit amet</h1>", "H1 is descriptive").ok).toBe(false);
  });

  it("accepts a heading of three or more words and ten or more characters", () => {
    expect(check("<h1>Mugs for daily use</h1>", "H1 is descriptive").ok).toBe(true);
    expect(check("<h1>Ceramic mugs</h1>", "H1 is descriptive").ok).toBe(false);
  });

  it("does not double-count a missing h1: the descriptive check is not applicable", () => {
    expect(check("<p>text</p>", "H1 present").ok).toBe(false);
    expect(check("<p>text</p>", "H1 is descriptive")).toMatchObject({ applicable: false });
  });
});

describe("image alt", () => {
  it("does not count data-alt or title as alt text", () => {
    expect(check('<img src="a.png" data-alt="x"><img src="b.png" alt="">', "Images have alt").detail).toBe("1/2");
  });

  it("passes alt=\"\" as decorative, with or without role or aria-hidden", () => {
    for (const html of ['<img src="a.png" alt="">', '<img src="a.png" alt="" role="presentation">', '<img src="a.png" alt="" aria-hidden="true">']) {
      expect(check(html, "Images have alt").ok).toBe(true);
      expect(check(html, "Image alt is descriptive")).toMatchObject({ ok: true, applicable: false, detail: "no alt text to judge" });
    }
  });

  it("fails alt=\"x\" as too short, and flags generic alt text", () => {
    expect(check('<img src="a.png" alt="x">', "Image alt is descriptive")).toMatchObject({ ok: false, applicable: true, detail: '0/1 descriptive: alt "x"' });
    expect(altProblem("ab")).toBe('alt "ab"');
    expect(altProblem("Image")).toBe('alt "Image"');
    expect(altProblem("photo")).toBe('alt "photo"');
  });

  it("accepts descriptive alt text, including a short word such as logo", () => {
    expect(altProblem("logo")).toBeNull();
    expect(altProblem("Blue ceramic mug on a wooden table")).toBeNull();
  });

  it("fails only the Images have alt check when an image has no alt attribute", () => {
    const page = '<title>Handmade Ceramic Mugs | Studio Bookchaowalit</title>\n<meta name="description" content="Handmade ceramic mugs, made to order in small batches.">\n<h1>Handmade ceramic mugs for everyday use</h1>\n<a href="/shop">Shop mugs</a>\n';
    const html = `${page}<img src="b.png">`;
    expect(failing(html)).toEqual(["Images have alt"]);
    expect(check(html, "Image alt is descriptive")).toMatchObject({ ok: true, applicable: false, detail: "no alt text to judge" });
  });

  it("judges only images with alt text: the detail counts those, and lists the weak ones", () => {
    const html = '<img src="a.png" alt="x"><img src="b.png"><img src="c.png" alt="Oak desk with a lamp"><img src="d.png" alt="">';
    expect(check(html, "Image alt is descriptive")).toMatchObject({ ok: false, detail: '1/2 descriptive: alt "x"' });
    expect(check(html, "Images have alt").detail).toBe("3/4");
  });
});

describe("helpers", () => {
  it("parses quoted, unquoted and bare attributes", () => {
    expect(parseAttributes('<img src=a.png alt="x y" hidden>')).toEqual({ src: "a.png", alt: "x y", hidden: "" });
  });

  it("names the verdict bands", () => {
    expect(verdict(80)).toBe("Healthy signal");
    expect(verdict(50)).toBe("Needs attention");
    expect(verdict(49)).toBe("Incomplete signal");
  });

  it("formats a copyable report, with a fix line under each failing check", () => {
    const text = formatReport("https://x.test", inspect(SAMPLE));
    expect(text.split("\n")[0]).toBe("https://x.test");
    expect(text).toContain("SEO snapshot score: 75/100");
    expect(text).toContain("PASS H1 present — Handmade ceramic mugs for everyday use");
    expect(text).toContain('FAIL Image alt is descriptive — 0/1 descriptive: alt "image"\n    Fix: Describe what each image shows');
    expect(text).not.toContain("Fix: Add a <title>");
    expect(formatReport("https://x.test", inspect(SAMPLE), true).split("\n")[1]).toBe("SEO snapshot score: 75/100 (scored on the built-in sample HTML, not on this URL)");
  });
});
