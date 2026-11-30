import dotenv from "dotenv";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

dotenv.config({ path: "../../.env", quiet: true });
dotenv.config({ quiet: true });

const scrub = (s) => s.replace(/([?&]token=)[^&\s]+/gi, "$1[REDACTED]");
const getText = (res) => res.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");

const transport = new StdioClientTransport({
  command: "npx",
  args: ["-y", "@crawlbase/mcp"],
  env: { CRAWLBASE_TOKEN: process.env.CRAWLBASE_TOKEN ?? "", CRAWLBASE_JS_TOKEN: process.env.CRAWLBASE_JS_TOKEN ?? "" },
});
const client = new Client({ name: "trends-step-03", version: "1.0.0" }, { capabilities: {} });

try {
  await client.connect(transport);
  const stored = await client.callTool(
    { name: "crawl", arguments: { url: "https://trends.google.com/trending?geo=US", page_wait: 5000, ajax_wait: 3000, country: "US", store: true } },
    undefined,
    { timeout: 120000 }
  );
  const meta = getText(stored);
  const rid = meta.match(/rid=([A-Za-z0-9_-]+)/)?.[1];
  const useJs = /Token:\s*js/i.test(meta);
  console.log(`Stored response bytes: ${Buffer.byteLength(meta, "utf8")}, rid: ${rid}`);
  console.log(scrub(meta));

  const doc = await client.callTool({ name: "storage_get", arguments: { rid, as: "markdown", use_js_token: useJs } });
  const md = getText(doc);
  const start = md.lastIndexOf("Past 24 hours");
  const tableSlice = (start >= 0 ? md.slice(start) : md).slice(0, 3500);
  console.log(`Full markdown: ${Buffer.byteLength(md, "utf8")} bytes | Table slice: ${Buffer.byteLength(tableSlice, "utf8")} bytes`);
  console.log(tableSlice.slice(0, 800));
  if (rid) await client.callTool({ name: "storage_delete", arguments: { rid, use_js_token: useJs } });
} finally {
  await client.close();
}
