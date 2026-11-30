import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { scrubSecrets, type CrawlbaseMcpClient } from "../../src/mcp-client.js";
import { fetchStoredSlice, parseStoredMetadata, sliceTrendingTable } from "../../src/storage.js";

function fixture(name: string): string {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const candidate = path.resolve(dir, "../../../tests/fixtures", name);
  const fallback = path.resolve(process.cwd(), "tests/fixtures", name);
  return fs.readFileSync(fs.existsSync(candidate) ? candidate : fallback, "utf8");
}

test("parseStoredMetadata extracts RID from storage_url and Token: js while scrubbing token", () => {
  const meta = parseStoredMetadata(fixture("trending-store-meta.txt"));
  assert.equal(meta.rid, "cbd166d883bcbd87821658b7");
  assert.equal(meta.tokenType, "js");
  assert.equal(meta.originalStatus, 200);
  assert.equal(meta.pcStatus, 200);
  assert.match(meta.scrubbedText, /token=\[REDACTED\]/);
});

test("sliceTrendingTable strips country selector dropdown and slashes payload size", () => {
  const full = fixture("trending-storage-markdown.txt");
  const sliced = sliceTrendingTable(full, 3500);
  assert.equal(sliced.fullBytes > 20_000, true);
  assert.equal(sliced.slicedBytes <= 3500, true);
  assert.equal(sliced.text.startsWith("Past 24 hours"), true);
  assert.equal(sliced.text.includes("Albania"), false);
  assert.match(sliced.text, /falcons vs vikings/);

  const multiByte = "Past 24 hours\n" + ("trend · item\n".repeat(120));
  const tight = sliceTrendingTable(multiByte, 200);
  assert.equal(tight.slicedBytes <= 200, true);
});

test("fetchStoredSlice falls back to storage_list when RID is missing in metadata", async () => {
  const calls: Array<{ fn: string; args: unknown }> = [];
  const fakeClient = {
    async storageList(args: unknown) {
      calls.push({ fn: "storageList", args });
      return "abcdef1234567890abcdef12";
    },
    async storageGet(args: unknown) {
      calls.push({ fn: "storageGet", args });
      return fixture("trending-storage-markdown.txt");
    },
    async storageDelete(rid: string, useJsToken: boolean) {
      calls.push({ fn: "storageDelete", args: { rid, useJsToken } });
      return "deleted";
    },
  } as unknown as CrawlbaseMcpClient;

  const result = await fetchStoredSlice(
    fakeClient,
    "Stored https://trends.google.com/trending?geo=US\nToken: js",
    { surface: "trending", maxChars: 2500, cleanup: true }
  );

  assert.equal(result.rid, "abcdef1234567890abcdef12");
  assert.equal(result.tokenType, "js");
  assert.equal(calls[0].fn, "storageList");
  assert.deepEqual(calls[1].args, {
    rid: "abcdef1234567890abcdef12",
    as: "markdown",
    use_js_token: true,
  });
  assert.equal(calls[2].fn, "storageDelete");
});

test("scrubSecrets redacts token literals and URL token params", () => {
  const out = scrubSecrets("url=https://api.crawlbase.com/storage?token=secret123&rid=abc secret123", [
    "secret123",
  ]);
  assert.equal(out.includes("secret123"), false);
  assert.match(out, /token=\[REDACTED\]/);
});
