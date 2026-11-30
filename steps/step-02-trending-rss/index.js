import dotenv from "dotenv";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

dotenv.config({ path: "../../.env", quiet: true });
dotenv.config({ quiet: true });

export function parseRssMarkdown(markdown) {
  const body = markdown.replace(/^#[^\n]*\n+(?:\*\*Summary:\*\*[^\n]*\n+)?/, "");
  const anchorRe = /(\d+[KM]?\+)\s+https:\/\/trends\.google\.com\/trending\/rss\?geo=[^\s]+\s+([A-Z][a-z]{2},\s+\d{1,2}\s+[A-Z][a-z]{2}\s+\d{4}\s+[\d:]+\s+[+-]\d{4})/g;
  const matches = [...body.matchAll(anchorRe)];
  return matches.map((m, idx) => {
    const prefix = body.slice(idx === 0 ? 0 : matches[idx - 1].index + matches[idx - 1][0].length, m.index);
    const title = prefix
      .replace(/.*https?:\/\/\S+\s+/s, "")
      .replace(/^(?:[A-Z0-9][\w.&'-]*\s+){1,5}?(?=[a-z]|\d+[a-z])/, "")
      .trim();
    const tail = body.slice(m.index + m[0].length, matches[idx + 1]?.index ?? body.length);
    const urls = (tail.match(/https?:\/\/\S+/g) ?? []).filter((u) => !u.includes("encrypted-tbn"));
    return { title, traffic: m[1], pubDate: m[2], newsUrls: urls };
  });
}

const transport = new StdioClientTransport({
  command: "npx",
  args: ["-y", "@crawlbase/mcp"],
  env: { CRAWLBASE_TOKEN: process.env.CRAWLBASE_TOKEN ?? "", CRAWLBASE_JS_TOKEN: process.env.CRAWLBASE_JS_TOKEN ?? "" },
});
const client = new Client({ name: "trends-step-02", version: "1.0.0" }, { capabilities: {} });

try {
  await client.connect(transport);
  const res = await client.callTool({ name: "crawl_markdown", arguments: { url: "https://trends.google.com/trending/rss?geo=US" } });
  const text = res.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
  const items = parseRssMarkdown(text);
  console.log(`RSS bytes: ${Buffer.byteLength(text, "utf8")}, items: ${items.length}`);
  for (const item of items.slice(0, 5)) {
    console.log(`- ${item.title} (${item.traffic}) -> ${item.newsUrls[0] ?? "no link"}`);
  }
} finally {
  await client.close();
}
