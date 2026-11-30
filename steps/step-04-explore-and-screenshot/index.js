import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

dotenv.config({ path: "../../.env" });
dotenv.config();

const url = "https://trends.google.com/trends/explore?q=ai%20agents&geo=US&hl=en-US";
const getText = (res) => res.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");

const transport = new StdioClientTransport({
  command: "npx",
  args: ["-y", "@crawlbase/mcp"],
  env: { CRAWLBASE_TOKEN: process.env.CRAWLBASE_TOKEN ?? "", CRAWLBASE_JS_TOKEN: process.env.CRAWLBASE_JS_TOKEN ?? "" },
});
const client = new Client({ name: "trends-step-04", version: "1.0.0" }, { capabilities: {} });

try {
  await client.connect(transport);

  // 1. Failing path: crawl_markdown without JS waits
  const bad = await client.callTool({ name: "crawl_markdown", arguments: { url } }, undefined, { timeout: 120000 });
  const badText = getText(bad);
  console.log("crawl_markdown bytes:", Buffer.byteLength(badText, "utf8"));
  console.log("crawl_markdown preview:", badText.slice(0, 220).replace(/\s+/g, " "));

  // 2. Working path: crawl with waits + store=true -> storage_get markdown (retry with longer waits if shell is empty)
  for (const [page_wait, ajax_wait] of [[5000, 3000], [8000, 5000]]) {
    const good = await client.callTool(
      { name: "crawl", arguments: { url, page_wait, ajax_wait, country: "US", store: true } },
      undefined,
      { timeout: 120000 }
    );
    const rid = getText(good).match(/rid=([A-Za-z0-9_-]+)/)?.[1];
    const md = getText(await client.callTool({ name: "storage_get", arguments: { rid, as: "markdown", use_js_token: true } }));
    if (rid) await client.callTool({ name: "storage_delete", arguments: { rid, use_js_token: true } });
    console.log(`Explore stored markdown (waits ${page_wait}/${ajax_wait}):`, Buffer.byteLength(md, "utf8"), "bytes");
    if (Buffer.byteLength(md, "utf8") > 400) {
      console.log(md.replace(/\u202a|\u202c/g, "").split("\n").slice(0, 14).join(" "));
      break;
    }
  }

  // 3. Visual confirmation: crawl_screenshot
  const shot = await client.callTool(
    { name: "crawl_screenshot", arguments: { url, page_wait: 6000, device: "desktop", mode: "viewport", width: 1280, height: 900 } },
    undefined,
    { timeout: 120000 }
  );
  const img = shot.content.find((c) => c.type === "image");
  if (img) {
    fs.mkdirSync("outputs", { recursive: true });
    const outPath = path.join("outputs", "explore-chart.jpg");
    fs.writeFileSync(outPath, Buffer.from(img.data, "base64"));
    console.log("Saved screenshot:", outPath, img.mimeType);
  }
} finally {
  await client.close();
}
