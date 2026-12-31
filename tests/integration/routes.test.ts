// The routes behind a real HTTP server, checking a made-up shop served by a second one.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as mcp } from "@/app/api/mcp/route";
import { POST as storeCheck } from "@/app/api/store-check/route";

// The shop runs on this machine, which the real rule refuses; only 127.0.0.1 is let through here.
vi.mock("@/lib/safe-fetch", async (original) => ({
  ...(await original<typeof import("@/lib/safe-fetch")>()),
  PUBLIC_ONLY: { allowAddress: (address: string) => address === "127.0.0.1", allowPort: () => true },
}));

const servers: Server[] = [];
async function listen(handler: (request: IncomingMessage, response: ServerResponse) => void) {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

const asked: string[] = [];
let shop = "";
let api = "";

beforeAll(async () => {
  shop = await listen((request, response) => {
    asked.push(request.url!);
    const send = (status: number, type: string, body: string) => response.writeHead(status, { "content-type": type }).end(body);
    if (request.url === "/old") return response.writeHead(301, { location: "/" }).end();
    if (request.url === "/robots.txt") return send(200, "text/plain", "User-agent: *\nAllow: /\n");
    if (request.url === "/sitemap.xml") return send(200, "application/xml", "<urlset></urlset>");
    if (request.url === "/") return send(200, "text/html; charset=utf-8", "<html lang=th><head><title>ร้านทดสอบ</title></head><body><h1>แก้วทำมือ</h1></body></html>");
    send(404, "text/plain", "no");
  });
  api = await listen(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const route = request.url === "/api/mcp" ? mcp : storeCheck;
    const answer = await route(new Request(`http://localhost${request.url}`, { method: "POST", headers: request.headers as Record<string, string>, body: Buffer.concat(chunks) }));
    response.writeHead(answer.status, Object.fromEntries(answer.headers)).end(Buffer.from(await answer.arrayBuffer()));
  });
});
afterAll(() => Promise.all(servers.map((server) => new Promise((done) => server.close(done)))));

const post = async (path: string, body: unknown) => {
  const response = await fetch(api + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: response.status, headers: response.headers, body: await response.json() };
};

describe("store check, from request to report", () => {
  it("follows the redirect, reads robots.txt and the sitemap, and scores the page it landed on", async () => {
    const { status, headers, body } = await post("/api/store-check", { url: `${shop}/old` });
    expect(status).toBe(200);
    expect(headers.get("cache-control")).toBe("no-store");
    expect(body.report.url).toBe(`${shop}/`);
    expect(asked).toEqual(["/old", "/", "/robots.txt", "/sitemap.xml"]);
    const sitemap = body.report.items.find((item: { id: string }) => item.id === "sitemap");
    expect(sitemap.state).toBe("pass");
  });

  it("answers a missing page as missing", async () => {
    const { status, body } = await post("/api/store-check", { url: `${shop}/gone` });
    expect(status).toBe(422);
    expect(body.error).toContain("404");
  });
});

describe("MCP over HTTP", () => {
  it("gives the same report for the sample it hands out as when that sample is sent back", async () => {
    const call = (name: string, args: object = {}) => post("/api/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
    const sample = (await call("get_sample")).body.result;
    const again = await call("analyze_html", { html: sample.html });
    expect(again.status).toBe(200);
    expect(again.body.result).toEqual(sample.report);
  });
});
