import dotenv from "dotenv";
import { CrawlbaseMcpClient } from "../../src/mcp-client.js";
import { verifyTrendsPayload } from "../../src/verifier.js";

dotenv.config({ path: ".env" });
dotenv.config({ path: "../.env" });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
  const normalToken = process.env.CRAWLBASE_TOKEN ?? "";
  const jsToken = process.env.CRAWLBASE_JS_TOKEN ?? "";
  const runs = Number(process.argv[2] ?? "10");
  const url = "https://trends.google.com/trends/explore?q=ai%20agents&geo=US";

  const client = new CrawlbaseMcpClient({ normalToken, jsToken, timeoutMs: 120_000 });
  let passCount = 0;
  let failCount = 0;

  try {
    await client.connect();
    for (let i = 1; i <= runs; i++) {
      const start = Date.now();
      const res = await client.crawlMarkdown({ url });
      const check = verifyTrendsPayload("explore", res.text);
      const elapsed = Date.now() - start;
      const bytes = Buffer.byteLength(res.text, "utf8");
      if (check.ok) {
        passCount++;
      } else {
        failCount++;
      }
      console.log(
        `Run ${i}/${runs}: ${check.ok ? "PASS" : "FAIL"} (${bytes} bytes, ${elapsed} ms, marker=${check.marker ?? "none"})`
      );
      if (i < runs) await sleep(1000);
    }
    console.log(`Summary: ${passCount}/${runs} passed, ${failCount}/${runs} failed.`);
  } finally {
    await client.close();
  }
}

main().catch((err: unknown) => {
  console.error("Probe failed:", err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
