// Fetches one public web page that a stranger named. The visitor picks the URL, so every hop is checked: only http(s)
// on the default port, no credentials, and only public addresses. The check runs inside the socket's own DNS lookup,
// so the address that was checked is the address that is connected to (no DNS rebinding gap).
import { scanPage } from "@/lib/page-scan";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import type { Readable } from "node:stream";

export type FetchProblem = "bad-url" | "blocked" | "unreachable" | "timeout" | "redirects" | "off-limits";

export class SafeFetchError extends Error {
  constructor(readonly problem: FetchProblem) {
    super(problem);
  }
}

export type Fetched = { url: string; status: number; contentType: string; /** One line per X-Robots-Tag header: a crawler named in one header does not carry over to the next. */ xRobots: string; body: string; bytes: number; truncated: boolean; ms: number };

/** Tests swap this to reach a server on localhost; the route always uses the default. */
export type Policy = { allowAddress: (address: string) => boolean; allowPort: (port: string) => boolean };

export const USER_AGENT = "Mozilla/5.0 (compatible; StoreCheck/1.0; +https://seo-analyzer.bookchaowalit.com/store-check)";

const reserved = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) reserved.addSubnet(net, prefix, "ipv4");
// Inside 2000::/3: Teredo and other special use, documentation, 6to4 (which can wrap a private IPv4 address).
for (const [net, prefix] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) reserved.addSubnet(net, prefix, "ipv6");
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");

/** True only for an address on the public internet. IPv6 is an allow list, so mapped and NAT64 forms are refused. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !reserved.check(address, "ipv4");
  if (family === 6) return globalV6.check(address, "ipv6") && !reserved.check(address, "ipv6");
  return false;
}

export const PUBLIC_ONLY: Policy = { allowAddress: isPublicAddress, allowPort: (port) => port === "" };

/** Reads what a person types ("myshop.com") as a URL; throws `bad-url` when it cannot be a public web page. */
export function parseTarget(input: string): URL {
  const text = input.trim();
  if (text === "" || text.length > 2000) throw new SafeFetchError("bad-url");
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    throw new SafeFetchError("bad-url");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new SafeFetchError("bad-url");
  if (!url.hostname.includes(".") && !url.hostname.includes(":")) throw new SafeFetchError("bad-url");
  return url;
}

function guard(url: URL, policy: Policy) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new SafeFetchError("blocked");
  if (url.username || url.password || !policy.allowPort(url.port)) throw new SafeFetchError("blocked");
  // Node skips the lookup for a literal address, so it is checked here.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !policy.allowAddress(host)) throw new SafeFetchError("blocked");
}

function guardedLookup(policy: Policy): LookupFunction {
  return (hostname, options, callback) => {
    dnsLookup(hostname, { ...options, all: true }, (error, found) => {
      const addresses = found as LookupAddress[] | undefined;
      if (error || !addresses?.length) return callback(error ?? new SafeFetchError("unreachable"), "", 4);
      // One private answer is enough to refuse the name.
      if (!addresses.every((entry) => policy.allowAddress(entry.address))) return callback(new SafeFetchError("blocked"), "", 4);
      if (options.all) return callback(null, addresses);
      callback(null, addresses[0].address, addresses[0].family);
    });
  };
}

function open(url: URL, policy: Policy, signal: AbortSignal): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const send = url.protocol === "https:" ? httpsRequest : httpRequest;
    const req = send(url, {
      signal,
      agent: false,
      lookup: guardedLookup(policy),
      headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.5", "accept-language": "th,en;q=0.8", "accept-encoding": "gzip, br, deflate" },
    }, resolve);
    req.on("error", reject);
    req.end();
  });
}

function decoded(response: IncomingMessage): Readable {
  const encoding = (response.headers["content-encoding"] ?? "").trim().toLowerCase();
  const unzip = encoding === "gzip" || encoding === "x-gzip" ? createGunzip() : encoding === "br" ? createBrotliDecompress() : encoding === "deflate" ? createInflate() : null;
  if (!unzip) return response;
  response.on("error", (error) => unzip.destroy(error));
  return response.pipe(unzip);
}

/** Reads at most `maxBytes` after decompression, so a small compressed bomb cannot fill the memory. */
async function readCapped(response: IncomingMessage, maxBytes: number): Promise<{ data: Buffer; truncated: boolean }> {
  const chunks: Buffer[] = [];
  let size = 0;
  let truncated = false;
  try {
    for await (const chunk of decoded(response)) {
      const part = chunk as Buffer;
      if (size + part.length > maxBytes) {
        chunks.push(part.subarray(0, maxBytes - size));
        truncated = true;
        break;
      }
      chunks.push(part);
      size += part.length;
    }
  } finally {
    response.destroy();
  }
  return { data: Buffer.concat(chunks), truncated };
}

const CHARSET = /charset\s{0,20}=\s{0,20}["']?\s{0,20}([\w-]+)/i;

/** The standard name of an encoding, which has many ("ucs-2" is utf-16le); undefined when there is no such encoding. */
const encodingOf = (label: string) => {
  try {
    return new TextDecoder(label).encoding;
  } catch {
    return undefined;
  }
};

/** The page's own declaration, read by the page scanner so that scripts, comments and quoted text cannot pass for one.
 *  As in a browser, a tag's `charset` counts before its `http-equiv`, even when blank, and a tag naming no real encoding is skipped. */
function metaCharset(start: string): string | undefined {
  for (const meta of scanPage(start).metas) {
    const named = meta.charset !== undefined ? meta.charset.trim() : /^content-type$/i.test(meta["http-equiv"] ?? "") ? CHARSET.exec(meta.content ?? "")?.[1] : undefined;
    const encoding = named && encodingOf(named);
    if (encoding) return encoding.startsWith("utf-16") ? "utf-8" : encoding; // a tag that could be read is not in UTF-16
  }
}

/** The byte order mark at the very start, which browsers trust over the header and the page. */
function markCharset(data: Buffer): string | undefined {
  const start = data.subarray(0, 3).toString("hex");
  if (start === "efbbbf") return "utf-8";
  if (start.startsWith("fffe")) return "utf-16le";
  if (start.startsWith("feff")) return "utf-16be";
}

/** Decodes with the charset of the header or the page's own meta tag (older Thai shops still send TIS-620). */
export function decodeBody(data: Buffer, contentType: string): string {
  const named = markCharset(data) ?? CHARSET.exec(contentType)?.[1] ?? metaCharset(data.subarray(0, 2048).toString("latin1"));
  try {
    return new TextDecoder(named ?? "utf-8").decode(data);
  } catch {
    return new TextDecoder("utf-8").decode(data);
  }
}

const header = (value: string | string[] | undefined) => (Array.isArray(value) ? value.join(", ") : value ?? "");

export async function safeFetch(target: URL, options: { signal: AbortSignal; maxBytes: number; maxRedirects?: number; policy?: Policy; /** Asked about the address and every redirect before it is opened. */ mayOpen?: (url: URL) => boolean }): Promise<Fetched> {
  const { signal, maxBytes, maxRedirects = 5, policy = PUBLIC_ONLY, mayOpen } = options;
  let url = target;
  const started = performance.now(); // a visitor waits through every redirect too
  try {
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      guard(url, policy);
      if (mayOpen && !mayOpen(url)) throw new SafeFetchError("off-limits");
      const response = await open(url, policy, signal);
      const ms = Math.round(performance.now() - started);
      const status = response.statusCode ?? 0;
      const location = response.headers.location;
      if (status >= 300 && status < 400 && location) {
        response.destroy();
        url = new URL(location, url);
        continue;
      }
      const contentType = header(response.headers["content-type"]);
      const { data, truncated } = await readCapped(response, maxBytes);
      return { url: url.href, status, contentType, xRobots: (response.headersDistinct["x-robots-tag"] ?? []).join("\n"), body: decodeBody(data, contentType), bytes: data.length, truncated, ms };
    }
  } catch (error) {
    if (error instanceof SafeFetchError) throw error;
    throw new SafeFetchError(signal.aborted ? "timeout" : "unreachable");
  }
  throw new SafeFetchError("redirects");
}
