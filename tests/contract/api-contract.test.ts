// Every kind of answer of the two APIs, checked against schemas.json.
import Ajv from "ajv/dist/2020";
import { describe, expect, it, vi } from "vitest";
import { POST as mcp } from "@/app/api/mcp/route";
import { POST as storeCheck } from "@/app/api/store-check/route";
import schemas from "./schemas.json";

// The route's own path to a report, with a made-up page in place of the internet.
vi.mock("@/lib/run-check", async (original) => {
  const { sampleReport } = await import("@/lib/store-sample");
  return { ...(await original<typeof import("@/lib/run-check")>()), runCheck: async () => sampleReport() };
});

const ajv = new Ajv({ allowUnionTypes: true, strictRequired: false }).addSchema(schemas);
function matches(name: keyof typeof schemas.$defs, value: unknown) {
  const valid = ajv.validate(`seo-analyzer#/$defs/${name}`, value);
  expect(valid ? [] : ajv.errors).toEqual([]);
}
const post = async (route: (request: Request) => Promise<Response>, body: string) => (await route(new Request("http://localhost/api", { method: "POST", body }))).json();
const rpc = (method: string, params?: object) => post(mcp, JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }));

describe("/api/mcp contract", () => {
  it("initialize and tools/list", async () => {
    matches("initialize", await rpc("initialize"));
    matches("toolList", await rpc("tools/list"));
  });
  it("tool results", async () => {
    matches("analyzeResult", await rpc("tools/call", { name: "analyze_html", arguments: { html: "<title>x</title>" } }));
    matches("sampleResult", await rpc("tools/call", { name: "get_sample" }));
  });
  it("errors", async () => {
    matches("rpcError", await rpc("nope"));
    matches("rpcError", await rpc("tools/call", { name: "analyze_html" }));
    matches("rpcError", await post(mcp, "{"));
  });
});

describe("/api/store-check contract", () => {
  it("report and error", async () => {
    matches("storeResult", await post(storeCheck, JSON.stringify({ url: "shop.example" })));
    matches("storeError", await post(storeCheck, "{}"));
  });
});
