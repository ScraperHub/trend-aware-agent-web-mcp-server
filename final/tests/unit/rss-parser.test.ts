import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parseTrendingRss } from "../../src/rss-parser.js";

function fixture(name: string): string {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const candidate = path.resolve(dir, "../../../tests/fixtures", name);
  const fallback = path.resolve(process.cwd(), "tests/fixtures", name);
  return fs.readFileSync(fs.existsSync(candidate) ? candidate : fallback, "utf8");
}

test("parseTrendingRss extracts all 10 items and news links from crawl_markdown RSS fixture", () => {
  const items = parseTrendingRss(fixture("rss-markdown.txt"));
  assert.equal(items.length, 10);
  assert.equal(items[0].title, "ameer abdullah");
  assert.equal(items[0].traffic, "2000+");
  assert.equal(items[0].newsUrls.length, 3);
  assert.match(items[0].newsUrls[0], /^https:\/\/sports\.yahoo\.com\//);
  assert.equal(items[1].title, "travis etienne");
  assert.equal(items[7].title, "spacex rocket launch today");
});

test("parseTrendingRss extracts all 10 items from raw RSS XML fixture", () => {
  const items = parseTrendingRss(fixture("rss-raw.xml"));
  assert.equal(items.length, 10);
  assert.equal(items[0].title, "bijan robinson");
  assert.equal(items[0].traffic, "2000+");
  assert.equal(items[0].newsUrls.length, 3);
  assert.equal(items[1].title, "giants score");
});

test("parseTrendingRss returns empty array for blank input", () => {
  assert.deepEqual(parseTrendingRss("   \n "), []);
});
