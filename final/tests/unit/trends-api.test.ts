import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildGoogleTrendsApiUrl, fetchGoogleTrendsApi } from "../../src/trends-api.js";

function fixture(name: string): string {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const candidate = path.resolve(dir, "../../../tests/fixtures", name);
  const fallback = path.resolve(process.cwd(), "tests/fixtures", name);
  return fs.readFileSync(fs.existsSync(candidate) ? candidate : fallback, "utf8");
}

test("buildGoogleTrendsApiUrl builds scraper=google-trends endpoint and enforces geo", () => {
  const url = buildGoogleTrendsApiUrl({ token: "test_token", geo: "us", timeRangeHours: 24 });
  assert.equal(url.origin, "https://api.crawlbase.com");
  assert.equal(url.searchParams.get("scraper"), "google-trends");
  assert.equal(url.searchParams.get("url"), "https://trends.google.com/trending?geo=US&hours=24");

  assert.throws(() => buildGoogleTrendsApiUrl({ token: "", geo: "US" }), /Missing CRAWLBASE_TOKEN/i);
  assert.throws(() => buildGoogleTrendsApiUrl({ token: "test_token", geo: "" }), /geo/i);
});

test("fetchGoogleTrendsApi parses real google-trends JSON fixture", async () => {
  const raw = fixture("api-google-trends.json");
  const mockFetch = (async () =>
    new Response(raw, {
      status: 200,
      headers: { "content-type": "application/json" },
    })) as unknown as typeof fetch;

  const data = await fetchGoogleTrendsApi({ token: "test_token", geo: "US", fetcher: mockFetch });
  assert.equal(data.original_status, 200);
  assert.equal(data.body.trendsCount, 25);
  assert.equal(data.body.trends.length, 25);
  assert.equal(data.body.filters.geo, "United States");
});

test("fetchGoogleTrendsApi rejects HTTP errors and non-200 original_status", async () => {
  const mockHttpErr = (async () => new Response("bad", { status: 502 })) as unknown as typeof fetch;
  await assert.rejects(
    () => fetchGoogleTrendsApi({ token: "test_token", geo: "US", fetcher: mockHttpErr }),
    /HTTP 502/i
  );

  const mockOrigErr = (async () =>
    new Response(JSON.stringify({ original_status: 429, pc_status: 200, body: {} }), {
      status: 200,
    })) as unknown as typeof fetch;
  await assert.rejects(
    () => fetchGoogleTrendsApi({ token: "test_token", geo: "US", fetcher: mockOrigErr }),
    /original_status=429/i
  );
});
