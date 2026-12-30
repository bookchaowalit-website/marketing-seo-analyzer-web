import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { decodeBody, isPublicAddress, parseTarget, safeFetch, type Policy } from "@/lib/safe-fetch";
import { CheckError, runCheck } from "@/lib/run-check";

const LOCAL: Policy = { allowAddress: () => true, allowPort: () => true };
let server: Server | undefined;
async function serve(listener: RequestListener) {
  server = createServer(listener);
  await new Promise<void>((done) => server!.listen(0, "127.0.0.1", done));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
afterEach(() => { server?.closeAllConnections(); server?.close(); server = undefined; });
const get = (url: string, extra = {}) => safeFetch(new URL(url), { signal: AbortSignal.timeout(3000), maxBytes: 10_000, policy: LOCAL, ...extra });
const problem = async (work: Promise<unknown>) => work.then(() => "none", (error: { problem?: string }) => error.problem);

describe("addresses", () => {
  it.each(["8.8.8.8", "104.16.1.1", "2606:4700::1111"])("allows public %s", (ip) => expect(isPublicAddress(ip)).toBe(true));
  it.each(["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.152.10", "169.254.169.254", "100.100.1.1", "0.0.0.0", "224.0.0.1", "255.255.255.255",
    "::1", "::", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:db8::1", "shop.com"])("refuses %s", (ip) => expect(isPublicAddress(ip)).toBe(false));
});

describe("parseTarget", () => {
  it("adds https to a bare name", () => expect(parseTarget(" myshop.com/a ").href).toBe("https://myshop.com/a"));
  it.each(["", "   ", "ftp://a.com", "javascript:alert(1)", "file:///etc/passwd", "localhost", "http://intranet", "http://", "a".repeat(2001)])("refuses %j", (text) => expect(() => parseTarget(text)).toThrow("bad-url"));
});

describe("safeFetch", () => {
  it("refuses private targets, odd ports and credentials with the default policy", async () => {
    const run = (url: string) => problem(safeFetch(new URL(url), { signal: AbortSignal.timeout(3000), maxBytes: 10 }));
    for (const url of ["http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://[::ffff:7f00:1]/", "http://169.254.169.254/latest", "https://example.com:8443/", "https://user:pw@example.com/"]) expect(await run(url), url).toBe("blocked");
  });

  it("refuses a name that resolves to a private address", async () => {
    expect(await problem(safeFetch(new URL("http://localhost/"), { signal: AbortSignal.timeout(3000), maxBytes: 10 }))).toBe("blocked");
  });

  it("checks every redirect, not only the first link", async () => {
    const base = await serve((_, res) => { res.writeHead(302, { location: "http://169.254.169.254/latest/meta-data" }).end(); });
    const onlyLocal: Policy = { allowAddress: (address) => address === "127.0.0.1", allowPort: () => true };
    expect(await problem(get(base, { policy: onlyLocal }))).toBe("blocked");
  });

  it("follows a redirect, unzips and reports the final address", async () => {
    const base = await serve((req, res) => {
      if (req.url === "/") return void res.writeHead(301, { location: "/th" }).end();
      res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip", "x-robots-tag": ["otherbot: nofollow", "noindex"] }).end(gzipSync("<p>สวัสดี</p>"));
    });
    expect(await get(base)).toMatchObject({ url: `${base}/th`, status: 200, body: "<p>สวัสดี</p>", xRobots: "otherbot: nofollow\nnoindex", truncated: false });
  });

  it("counts the wait before a redirect", async () => {
    const base = await serve((req, res) => {
      if (req.url === "/") setTimeout(() => res.writeHead(302, { location: "/th" }).end(), 150);
      else res.end("ok");
    });
    expect((await get(base)).ms).toBeGreaterThanOrEqual(140);
  });

  it("stops at the size cap even when a small file unzips large", async () => {
    const base = await serve((_, res) => { res.writeHead(200, { "content-encoding": "gzip" }).end(gzipSync(Buffer.alloc(5_000_000, 97))); });
    expect(await get(base)).toMatchObject({ bytes: 10_000, truncated: true });
  });

  it("names redirect loops, broken bodies, slow and dead servers", async () => {
    const base = await serve((req, res) => {
      if (req.url === "/loop") res.writeHead(302, { location: "/loop" }).end();
      else if (req.url === "/bad") res.writeHead(200, { "content-encoding": "gzip" }).end("not gzip");
    });
    expect(await problem(get(`${base}/loop`))).toBe("redirects");
    expect(await problem(get(`${base}/bad`))).toBe("unreachable");
    expect(await problem(get(`${base}/slow`, { signal: AbortSignal.timeout(80) }))).toBe("timeout");
    expect(await problem(get("http://127.0.0.1:1/"))).toBe("unreachable");
  });

  it("reads old Thai encodings and survives an unknown one", () => {
    const thai = Buffer.from([0xa1, 0xd2]); // กา
    expect(decodeBody(thai, "text/html; charset=windows-874")).toBe("กา");
    expect(decodeBody(Buffer.concat([Buffer.from('<meta charset="tis-620">'), thai]), "text/html")).toContain("กา");
    expect(decodeBody(Buffer.concat([Buffer.from('<meta charset = "tis-620">'), thai]), "text/html")).toContain("กา");
    expect(decodeBody(Buffer.from('<!-- old charset = "tis-620" --><p>charset=tis-620</p><meta charset="utf-8">ก'), "text/html")).toContain("ก");
    expect(decodeBody(Buffer.concat([Buffer.from('<p title="<!--"><meta data-note="a > b" charset="tis-620">'), thai]), "text/html")).toContain("กา");
    for (const before of [`<script>var a="<example '"</script>`, '<meta http-equiv="Content-Type" content="text/html; charset=tis-620">', '<meta charset=" ">', '<meta charset="tis-620" charset="utf-8">', '<meta charset=" " http-equiv="Content-Type" content="text/html; charset=utf-8">', '<meta http-equiv="Content-Type" content="text/html; charset=utf-8" charset="">', '<meta charset="thai">', '<meta http-equiv="Content-Type" content="text/html; charset=thai">']) {
      expect(decodeBody(Buffer.concat([Buffer.from(`${before}<meta charset="tis-620"><p title='x'>`), thai]), "text/html"), before).toContain("กา");
    }
    expect(decodeBody(Buffer.from('<meta name="description" content="Use > and charset=windows-874"><meta charset="utf-8">ก'), "text/html")).toContain("ก");
    for (const type of ["text/html", "text/html; charset=tis-620"]) expect(decodeBody(Buffer.from('\ufeff<meta charset="typo"><meta charset="tis-620">กา'), type), type).toContain("กา");
    for (const name of ["utf-16", "ucs-2", "unicode", "iso-10646-ucs-2", "unicodefffe"]) expect(decodeBody(Buffer.from(`<meta charset="typo"><meta charset="${name}">กา`), "text/html"), name).toContain("กา");
    expect(decodeBody(Buffer.from("\ufeffกา", "utf16le"), "text/html")).toBe("กา");
    expect(decodeBody(Buffer.from("\ufeffกา", "utf16le").swap16(), "text/html")).toBe("กา");
    expect(decodeBody(Buffer.from("ok"), "text/html; charset=nope")).toBe("ok");
  });
});

describe("runCheck", () => {
  const check = (url: string) => runCheck(url, { policy: LOCAL });
  const site = (files: Record<string, [number, string, string?]>) => serve((req, res) => {
    const [status, body, type = "text/html"] = files[req.url!] ?? [404, "no"];
    res.writeHead(status, { "content-type": type }).end(body);
  });
  const state = (report: Awaited<ReturnType<typeof runCheck>>, id: string) => report.items.find((item) => item.id === id)!.state;

  it("scores a page with its robots and sitemap", async () => {
    const report = await check(await site({ "/": [200, "<title>x</title>"], "/robots.txt": [200, "User-agent: Googlebot\nDisallow: /", "text/plain"], "/sitemap.xml": [200, "<urlset></urlset>", "text/xml"] }));
    expect([state(report, "indexable"), state(report, "sitemap"), state(report, "ai-access")]).toEqual(["fail", "pass", "pass"]);
  });

  it("reads /> as the end of a tag only on a page sent as XHTML", async () => {
    const html = '<fieldset disabled=""><mark /><legend><button>ซื้อเลย</button></legend></fieldset>';
    const base = await site({ "/x": [200, html, "application/xhtml+xml; charset=utf-8"], "/h": [200, html, "text/html; charset=utf-8"] });
    expect([state(await check(`${base}/x`), "action"), state(await check(`${base}/h`), "action")]).toEqual(["pass", "fail"]);
  });

  it("does not blame the shop for files it could not read", async () => {
    const report = await check(await site({ "/": [200, "<title>x</title>"], "/robots.txt": [500, ""], "/sitemap.xml": [500, ""] }));
    expect([state(report, "indexable"), state(report, "sitemap"), state(report, "ai-access")]).toEqual(["na", "na", "na"]);
  });

  it("does not count a bot check served as the sitemap against the shop", async () => {
    const report = await check(await site({ "/": [200, "<title>x</title>"], "/robots.txt": [200, "User-agent: *\nAllow: /", "text/plain"], "/sitemap.xml": [200, "<!doctype html><title>Just a moment...</title>"] }));
    expect(state(report, "sitemap")).toBe("na");
  });

  it("takes a sitemap named in robots.txt, and ignores an HTML page served as robots.txt", async () => {
    expect(state(await check(await site({ "/": [200, "<title>x</title>"], "/robots.txt": [200, "Sitemap: https://a.com/s.xml", "text/plain"] })), "sitemap")).toBe("pass");
    server?.close();
    expect(state(await check(await site({ "/": [200, "<title>x</title>"], "/robots.txt": [200, "Sitemap: /sitemap.xml", "text/plain"], "/sitemap.xml": [404, ""] })), "sitemap")).toBe("warn");
    expect(state(await check(await site({ "/": [200, "<title>x</title>"], "/robots.txt": [200, "<!doctype html><title>Just a moment...</title>"] })), "indexable")).toBe("na");
    const report = await check(await site({ "/": [200, "<title>x</title>"], "/robots.txt": [200, "<!doctype html>"], "/sitemap.xml": [200, "<html>"] }));
    expect([state(report, "indexable"), state(report, "sitemap")]).toEqual(["pass", "warn"]);
  });

  it("opens a page of our own pick only inside the shop and where robots.txt lets us, on every hop", async () => {
    const asked: string[] = [];
    let robots: [number, string] = [200, "User-agent: *\nDisallow: /closed"];
    const base = await serve((req, res) => {
      asked.push(req.url!);
      if (req.url === "/robots.txt") return void res.writeHead(robots[0], { "content-type": "text/plain" }).end(robots[1]);
      const to = { "/away": `http://localhost:${new URL(`http://${req.headers.host}`).port}/elsewhere`, "/hop": "/closed/x", "/moved": "/ok", "/buy": "/cart", "/list": "/list.pdf", "/me": "/index.php?route=account/login" }[req.url!];
      if (to) return void res.writeHead(302, { location: to }).end();
      res.writeHead(200, { "content-type": "text/html" }).end("<title>x</title>");
    });
    const pick = (path: string) => runCheck(base + path, { policy: LOCAL, ourPick: true });
    for (const path of ["/closed/a", "/away", "/hop", "/buy", "/list", "/me"]) expect(await problem(pick(path)), path).toBe("off-limits");
    for (const path of ["/closed/a", "/closed/x", "/elsewhere", "/cart", "/list.pdf", "/index.php?route=account/login"]) expect(asked).not.toContain(path);
    asked.length = 0;
    expect((await pick("/moved")).url).toBe(`${base}/ok`);
    expect(asked.filter((path) => path === "/robots.txt")).toHaveLength(1); // the rules that let us in are the ones we score with
    expect((await runCheck(`${base}/closed/a`, { policy: LOCAL })).url).toBe(`${base}/closed/a`); // the visitor's own link
    for (const start of ["User-agent: *\nDisallow: /closed\n", "<!doctype html>"]) {
      robots = [200, start + "#".repeat(500_000)]; // longer than we read
      expect(await problem(pick("/ok")), start).toBe("off-limits");
    }
    robots = [500, ""];
    expect(await problem(pick("/ok"))).toBe("off-limits");
  });

  it("explains pages it cannot score", async () => {
    const base = await site({ "/403": [403, "no"], "/wall": [200, "<html><title>Just a moment...</title>"], "/pdf": [200, "%PDF", "application/pdf"] });
    for (const [path, expected] of [["/gone", "not-found"], ["/403", "refused"], ["/wall", "refused"], ["/pdf", "not-html"]]) expect(await problem(check(base + path)), path).toBe(expected);
    expect(await problem(runCheck("nonsense"))).toBe("bad-url");
    // Private and dead addresses give the same answer.
    expect(await problem(runCheck("http://127.0.0.1/"))).toBe("unreachable");
    expect(new CheckError("refused").problem).toBe("refused");
  });
});
