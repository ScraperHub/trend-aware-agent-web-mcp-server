import assert from "node:assert/strict";
import test from "node:test";
import { parseCliArgs } from "../../src/cli.js";
import {
  assertAllowedTool,
  assertValidGeo,
  planExploreScreenshot,
  planTrendsRequest,
} from "../../src/router.js";

test("assertValidGeo accepts ISO country and sub-region codes and normalizes case", () => {
  assert.equal(assertValidGeo("us"), "US");
  assert.equal(assertValidGeo(" gb "), "GB");
  assert.equal(assertValidGeo("ae-du"), "AE-DU");
});

test("assertValidGeo rejects missing or malformed geo values", () => {
  assert.throws(() => assertValidGeo(""), /Always pass an explicit geo code/i);
  assert.throws(() => assertValidGeo(undefined), /Always pass an explicit geo code/i);
  assert.throws(() => assertValidGeo("USA"), /Always pass an explicit geo code/i);
  assert.throws(() => assertValidGeo("US/CA"), /Always pass an explicit geo code/i);
});

test("planTrendsRequest routes RSS to crawl_markdown with no waits", () => {
  const plan = planTrendsRequest({ surface: "rss", geo: "us" });
  assert.equal(plan.tool, "crawl_markdown");
  assert.equal(plan.geo, "US");
  assert.equal(plan.args.url, "https://trends.google.com/trending/rss?geo=US");
  assert.equal("page_wait" in plan.args, false);
});

test("planTrendsRequest routes Trending Now to crawl with waits, country, and store=true", () => {
  const plan = planTrendsRequest({ surface: "trending", geo: "GB" });
  assert.equal(plan.tool, "crawl");
  assert.deepEqual(plan.args, {
    url: "https://trends.google.com/trending?geo=GB",
    page_wait: 5000,
    ajax_wait: 3000,
    country: "GB",
    store: true,
  });
});

test("planTrendsRequest routes Explore to crawl with waits, country, and hl=en-US", () => {
  const plan = planTrendsRequest({ surface: "explore", geo: "US", query: "ai agents" });
  assert.equal(plan.tool, "crawl");
  assert.deepEqual(plan.args, {
    url: "https://trends.google.com/trends/explore?q=ai%20agents&geo=US&hl=en-US",
    page_wait: 5000,
    ajax_wait: 3000,
    country: "US",
  });
});

test("planTrendsRequest refuses crawl_markdown on Explore and Trending Now", () => {
  assert.throws(
    () => planTrendsRequest({ surface: "explore", geo: "US", query: "ai agents", toolOverride: "crawl_markdown" }),
    /Blocked combination/i
  );
  assert.throws(() => assertAllowedTool("trending", "crawl_markdown"), /Blocked combination/i);
});

test("planTrendsRequest requires non-empty query for Explore", () => {
  assert.throws(() => planTrendsRequest({ surface: "explore", geo: "US", query: "   " }), /non-empty query/i);
});

test("planExploreScreenshot builds viewport screenshot args with waits", () => {
  const plan = planExploreScreenshot({ geo: "US", query: "model context protocol" });
  assert.equal(plan.tool, "crawl_screenshot");
  assert.equal(
    plan.args.url,
    "https://trends.google.com/trends/explore?q=model%20context%20protocol&geo=US&hl=en-US"
  );
  assert.equal(plan.args.page_wait, 6000);
  assert.equal(plan.args.mode, "viewport");
});

test("parseCliArgs parses valid flags, joins multi-token query, and rejects invalid modes", () => {
  const parsed = parseCliArgs(["--geo", "US", "--mode", "explore", "--query", "ai", "agents", "--limit", "5"]);
  assert.deepEqual(parsed, {
    geo: "US",
    mode: "explore",
    query: "ai agents",
    out: "outputs/explore-screenshot.jpg",
    limit: 5,
  });
  assert.throws(() => parseCliArgs(["--geo", "US", "--mode", "bad"]), /Invalid --mode/i);
});
