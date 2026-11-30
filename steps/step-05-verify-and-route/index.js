import dotenv from "dotenv";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { routeTrends, verifyResponse } from "./guardrails.js";

dotenv.config({ path: "../../.env" });
dotenv.config();

const getText = (res) => res.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");

async function fetchWithVerify(client, surface, opts) {
  const plan = routeTrends(surface, opts);
  for (let attempt = 0; attempt < 2; attempt++) {
    const args = attempt === 0 ? plan.args : { ...plan.args, page_wait: 8000, ajax_wait: 5000 };
    const res = await client.callTool({ name: plan.tool, arguments: args }, undefined, { timeout: 120000 });
    const text = getText(res);
    const check = verifyResponse(surface, text);
    if (check.ok) return { attempt: attempt + 1, bytes: Buffer.byteLength(text, "utf8"), status: check.reason };
    console.warn(`Attempt ${attempt + 1} failed verification: ${check.reason}`);
  }
  throw new Error(`Verification failed after retry for ${surface}`);
}

try {
  routeTrends("explore", { geo: "US", query: "ai agents", tool: "crawl_markdown" });
} catch (err) {
  console.log("Router blocked bad call:", err.message);
}

const transport = new StdioClientTransport({
  command: "npx",
  args: ["-y", "@crawlbase/mcp"],
  env: { CRAWLBASE_TOKEN: process.env.CRAWLBASE_TOKEN ?? "", CRAWLBASE_JS_TOKEN: process.env.CRAWLBASE_JS_TOKEN ?? "" },
});
const client = new Client({ name: "trends-step-05", version: "1.0.0" }, { capabilities: {} });

try {
  await client.connect(transport);
  const result = await fetchWithVerify(client, "explore", { geo: "US", query: "ai agents" });
  console.log("Verified Explore crawl:", result);
} finally {
  await client.close();
}
