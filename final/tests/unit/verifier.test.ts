import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { CrawlbaseMcpClient, McpToolCallResult } from "../../src/mcp-client.js";
import { planTrendsRequest } from "../../src/router.js";
import { fetchAndVerify, verifyTrendsPayload } from "../../src/verifier.js";

function fixture(name: string): string {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const candidate = path.resolve(dir, "../../../tests/fixtures", name);
  const fallback = path.resolve(process.cwd(), "tests/fixtures", name);
  return fs.readFileSync(fs.existsSync(candidate) ? candidate : fallback, "utf8");
}

test("verifyTrendsPayload accepts captured rendered Explore HTML even with hidden unsupported div", () => {
  const html = fixture("explore-crawl-ok.html");
  const result = verifyTrendsPayload("explore", html);
  assert.equal(result.ok, true);
});

test("verifyTrendsPayload accepts captured Explore stored markdown timeseries", () => {
  const md = fixture("explore-storage-markdown.txt");
  const result = verifyTrendsPayload("explore", md);
  assert.equal(result.ok, true);
});

test("verifyTrendsPayload catches localized French and Portuguese Explore error shells", () => {
  const fr = verifyTrendsPayload("explore", fixture("explore-markdown-fail-fr.txt"));
  assert.equal(fr.ok, false);
  assert.equal(fr.marker, "challenge_recaptcha");

  const pt = verifyTrendsPayload("explore", fixture("explore-markdown-fail-pt.txt"));
  assert.equal(pt.ok, false);
  assert.equal(pt.marker, "challenge_recaptcha");
});

test("verifyTrendsPayload catches empty Explore header shell and upstream 429 failures", () => {
  const emptyShell = "# ai agents - Explore - Google Trends\n\n_RID: 43c384930750653ddfdcb036 • stored_at: 2026-11-29T19:04:50+00:00_\n";
  const shellCheck = verifyTrendsPayload("explore", emptyShell);
  assert.equal(shellCheck.ok, false);
  assert.equal(shellCheck.marker, "missing_timeline");

  const err429 = verifyTrendsPayload(
    "explore",
    "Failed to crawl https://trends.google.com/trends/explore?q=ai: <html><title>Error 429</title></html>"
  );
  assert.equal(err429.ok, false);
  assert.equal(err429.marker, "upstream_crawl_failed");
});

test("verifyTrendsPayload validates RSS and Trending Now fixtures", () => {
  assert.equal(verifyTrendsPayload("rss", fixture("rss-markdown.txt")).ok, true);
  assert.equal(verifyTrendsPayload("trending", fixture("trending-storage-markdown.txt")).ok, true);
  assert.equal(verifyTrendsPayload("trending", "Empty shell").ok, false);
  assert.equal(verifyTrendsPayload("rss", "No items here").ok, false);
});

test("fetchAndVerify retries once with escalated waits when first attempt has no timeline", async () => {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  const okHtml = fixture("explore-crawl-ok.html");

  const fakeClient = {
    async callToolRaw(name: string, args: Record<string, unknown>): Promise<McpToolCallResult> {
      calls.push({ name, args });
      if (calls.length === 1) {
        return { content: [{ type: "text", text: "# ai agents - Explore - Google Trends" }] };
      }
      return { content: [{ type: "text", text: okHtml }] };
    },
    extractText(res: McpToolCallResult) {
      return res.content?.[0]?.text ?? "";
    },
  } as unknown as CrawlbaseMcpClient;

  const plan = planTrendsRequest({ surface: "explore", geo: "US", query: "ai agents" });
  const verified = await fetchAndVerify(fakeClient, plan, { maxRetries: 1 });

  assert.equal(verified.attempts, 2);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].args.page_wait, 5000);
  assert.equal(calls[1].args.page_wait, 8000);
  assert.equal(calls[1].args.ajax_wait, 5000);
});

test("fetchAndVerify throws clearly when all attempts fail verification", async () => {
  const fakeClient = {
    async callToolRaw(): Promise<McpToolCallResult> {
      return { content: [{ type: "text", text: "# ai agents - Explore - Google Trends" }] };
    },
    extractText(res: McpToolCallResult) {
      return res.content?.[0]?.text ?? "";
    },
  } as unknown as CrawlbaseMcpClient;

  const plan = planTrendsRequest({ surface: "explore", geo: "US", query: "ai agents" });
  await assert.rejects(() => fetchAndVerify(fakeClient, plan, { maxRetries: 1 }), /Verification failed for explore after 2 attempts/i);
});
