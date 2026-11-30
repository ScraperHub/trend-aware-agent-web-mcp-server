import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import dotenv from "dotenv";
import { CrawlbaseMcpClient } from "../../src/mcp-client.js";
import { planExploreScreenshot, planTrendsRequest } from "../../src/router.js";
import { parseTrendingRss } from "../../src/rss-parser.js";
import { fetchGoogleTrendsApi } from "../../src/trends-api.js";
import { fetchAndVerify, verifyTrendsPayload } from "../../src/verifier.js";

dotenv.config({ path: ".env" });
dotenv.config({ path: "../.env" });

const NORMAL_TOKEN = process.env.CRAWLBASE_TOKEN ?? "";
const JS_TOKEN = process.env.CRAWLBASE_JS_TOKEN ?? "";

let client: CrawlbaseMcpClient;

before(async () => {
  if (!NORMAL_TOKEN || !JS_TOKEN) {
    throw new Error("Missing CRAWLBASE_TOKEN or CRAWLBASE_JS_TOKEN for live integration tests.");
  }
  client = new CrawlbaseMcpClient({
    normalToken: NORMAL_TOKEN,
    jsToken: JS_TOKEN,
    timeoutMs: 150_000,
  });
  await client.connect();
});

after(async () => {
  if (client) {
    await client.close();
  }
});

test("Live 1: Trending RSS via crawl_markdown stays lightweight and parses items", async () => {
  const plan = planTrendsRequest({ surface: "rss", geo: "US" });
  const verified = await fetchAndVerify(client, plan, { maxRetries: 2 });
  const items = parseTrendingRss(verified.content);

  assert.equal(verified.rawBytes > 2_000, true);
  assert.equal(verified.rawBytes < 60_000, true);
  assert.equal(items.length >= 5, true);
  assert.equal(items[0].title.length > 0, true);
  assert.match(items[0].traffic, /\d+[KM]?\+/);
  assert.equal(items[0].newsUrls.length >= 1, true);
});

test("Live 2: Trending Now via store=true + storage_get keeps heavy HTML out of context", async () => {
  const plan = planTrendsRequest({ surface: "trending", geo: "US", store: true });
  const verified = await fetchAndVerify(client, plan, {
    maxRetries: 2,
    cleanupStorage: true,
    maxChars: 3500,
  });

  assert.equal(verified.rawBytes < 1_000, true);
  assert.ok(verified.storage);
  assert.equal(verified.storage.fullBytes > 5_000, true);
  assert.equal(verified.storage.slicedBytes <= 3_500, true);
  assert.equal(verifyTrendsPayload("trending", verified.content).ok, true);
});

test("Live 3: Explore working crawl returns verified chart DOM", async () => {
  const plan = planTrendsRequest({ surface: "explore", geo: "US", query: "ai agents" });
  const verified = await fetchAndVerify(client, plan, { maxRetries: 2 });

  assert.equal(verified.rawBytes > 100_000, true);
  assert.equal(verifyTrendsPayload("explore", verified.content).ok, true);
});

test("Live 4: Explore crawl_markdown fails verification with error/challenge marker", async () => {
  const res = await client.crawlMarkdown({
    url: "https://trends.google.com/trends/explore?q=ai%20agents&geo=US",
  });
  const check = verifyTrendsPayload("explore", res.text);
  assert.equal(check.ok, false);
  assert.notEqual(check.marker, undefined);
});

test("Live 5: Explore crawl_screenshot returns non-empty JPEG chart and scrubbed URL", async () => {
  const plan = planExploreScreenshot({ geo: "US", query: "ai agents" });
  let shot = await client.crawlScreenshot(plan.args);
  if (shot.isError || !shot.image) {
    shot = await client.crawlScreenshot({ ...plan.args, page_wait: 8000 });
  }
  assert.equal(shot.isError, false);
  assert.ok(shot.image);
  assert.equal(shot.image.mimeType, "image/jpeg");
  assert.equal(shot.image.data.length > 10_000, true);
  assert.equal(shot.text.includes(NORMAL_TOKEN), false);
  assert.equal(shot.text.includes(JS_TOKEN), false);
});

test("Live 6: Crawling API escalation with scraper=google-trends returns structured JSON", async () => {
  let data;
  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      data = await fetchGoogleTrendsApi({ token: NORMAL_TOKEN, geo: "US" });
      break;
    } catch (err) {
      lastError = err;
    }
  }
  if (!data) throw lastError;

  assert.equal(data.original_status, 200);
  assert.equal(data.body.trendsCount >= 10, true);
  assert.equal(data.body.trends.length >= 10, true);
  assert.equal(data.body.filters.geo, "United States");
  assert.equal(typeof data.body.trends[0].title, "string");
});
