import dotenv from "dotenv";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

dotenv.config({ path: "../../.env", quiet: true });
dotenv.config({ quiet: true });

const transport = new StdioClientTransport({
  command: "npx",
  args: ["-y", "@crawlbase/mcp"],
  env: {
    CRAWLBASE_TOKEN: process.env.CRAWLBASE_TOKEN ?? "",
    CRAWLBASE_JS_TOKEN: process.env.CRAWLBASE_JS_TOKEN ?? "",
  },
});

const client = new Client(
  { name: "trends-step-01", version: "1.0.0" },
  { capabilities: {} }
);

try {
  await client.connect(transport);
  const { tools } = await client.listTools();
  for (const tool of tools) {
    const params = Object.keys(tool.inputSchema?.properties ?? {});
    console.log(`${tool.name}: [${params.join(", ")}]`);
  }
} finally {
  await client.close();
}
