import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { CrawlbaseMcpClient } from "./mcp-client.js";
import { planExploreScreenshot, planTrendsRequest } from "./router.js";
import { parseTrendingRss } from "./rss-parser.js";
import { fetchGoogleTrendsApi } from "./trends-api.js";
import type { CliMode } from "./types.js";
import { fetchAndVerify } from "./verifier.js";

dotenv.config({ path: ".env" });
dotenv.config({ path: "../.env" });

export interface ParsedCliArgs {
  geo: string;
  mode: CliMode;
  query?: string;
  out: string;
  limit: number;
}

export function parseCliArgs(argv: string[]): ParsedCliArgs {
  const map = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const parts: string[] = [];
      while (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
        i++;
        parts.push(argv[i]);
      }
      map.set(key, parts.length > 0 ? parts.join(" ") : "true");
    }
  }

  const geo = map.get("geo") ?? "";
  const mode = (map.get("mode") ?? "rss") as CliMode;
  const query = map.get("query");
  const out = map.get("out") ?? "outputs/explore-screenshot.jpg";
  const limit = Number(map.get("limit") ?? "10");

  if (!["rss", "trending", "explore", "screenshot", "api"].includes(mode)) {
    throw new Error(`Invalid --mode "${mode}". Use rss, trending, explore, screenshot, or api.`);
  }

  return { geo, mode, query, out, limit: Number.isFinite(limit) && limit > 0 ? limit : 10 };
}

async function run(): Promise<void> {
  const args = parseCliArgs(process.argv.slice(2));
  const normalToken = process.env.CRAWLBASE_TOKEN ?? "";
  const jsToken = process.env.CRAWLBASE_JS_TOKEN ?? "";

  if (args.mode === "api") {
    const data = await fetchGoogleTrendsApi({ token: normalToken, geo: args.geo });
    console.log(
      `Geo: ${data.body.filters.geo} | Range: ${data.body.filters.timeRange} | Count: ${data.body.trendsCount}`
    );
    for (const row of data.body.trends.slice(0, args.limit)) {
      console.log(
        `${row.position}. ${row.title} | ${row.searchVolume ?? "-"} | ${row.increasePercentage ?? "-"} | ${row.status ?? "-"}`
      );
    }
    return;
  }

  const client = new CrawlbaseMcpClient({ normalToken, jsToken });
  const shutdown = () => {
    void client.close().finally(() => process.exit(130));
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  try {
    await client.connect();

    if (args.mode === "screenshot") {
      const plan = planExploreScreenshot({ geo: args.geo, query: args.query ?? "" });
      const shot = await client.crawlScreenshot(plan.args);
      if (shot.isError || !shot.image) {
        throw new Error(`Screenshot failed: ${shot.text}`);
      }
      fs.mkdirSync(path.dirname(args.out), { recursive: true });
      fs.writeFileSync(args.out, shot.image.data);
      console.log(`Saved ${shot.image.mimeType} (${shot.image.data.length} bytes) to ${args.out}`);
      return;
    }

    if (args.mode === "rss") {
      const plan = planTrendsRequest({ surface: "rss", geo: args.geo });
      const verified = await fetchAndVerify(client, plan);
      const items = parseTrendingRss(verified.content);
      console.log(`RSS bytes: ${verified.rawBytes}, items: ${items.length}`);
      for (const item of items.slice(0, args.limit)) {
        console.log(`- ${item.title} (${item.traffic}) -> ${item.newsUrls[0] ?? "no link"}`);
      }
      return;
    }

    if (args.mode === "trending") {
      const plan = planTrendsRequest({ surface: "trending", geo: args.geo, store: true });
      const verified = await fetchAndVerify(client, plan, { cleanupStorage: true, maxChars: 3500 });
      console.log(
        `Stored meta: ${verified.rawBytes} bytes | Full markdown: ${verified.storage?.fullBytes} bytes | Slice: ${verified.storage?.slicedBytes} bytes | Attempts: ${verified.attempts}`
      );
      console.log(verified.content);
      return;
    }

    if (args.mode === "explore") {
      const plan = planTrendsRequest({
        surface: "explore",
        geo: args.geo,
        query: args.query,
        store: true,
      });
      const verified = await fetchAndVerify(client, plan, { cleanupStorage: true, maxChars: 4000 });
      console.log(
        `Explore stored markdown: ${verified.storage?.fullBytes} bytes | Attempts: ${verified.attempts}`
      );
      console.log(verified.content);
    }
  } finally {
    process.removeListener("SIGINT", shutdown);
    process.removeListener("SIGTERM", shutdown);
    await client.close();
  }
}

const isEntrypoint = process.argv[1]?.endsWith("cli.js") || process.argv[1]?.endsWith("cli.ts");
if (isEntrypoint) {
  run().catch((err: unknown) => {
    console.error("Error:", err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
}
