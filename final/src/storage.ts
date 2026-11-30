import type { CrawlbaseMcpClient } from "./mcp-client.js";
import type { StorageSliceResult, StoredPageMetadata, TrendsSurface } from "./types.js";

export function scrubUrlTokens(text: string): string {
  return text.replace(/([?&]token=)[^&\s"']+/gi, "$1[REDACTED]");
}

export function parseStoredMetadata(rawText: string): StoredPageMetadata {
  const scrubbedText = scrubUrlTokens(rawText);

  let rid: string | null = null;
  let tokenType: "js" | "normal" = "normal";
  let originalStatus: number | null = null;
  let pcStatus: number | null = null;

  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (typeof parsed.rid === "string") rid = parsed.rid;
    if (parsed.token_type === "js") tokenType = "js";
    if (typeof parsed.original_status === "number") originalStatus = parsed.original_status;
    if (typeof parsed.pc_status === "number") pcStatus = parsed.pc_status;
  } catch {
    rid =
      rawText.match(/[?&]rid=([A-Za-z0-9_-]+)/)?.[1] ??
      rawText.match(/"rid"\s*:\s*"([^"]+)"/)?.[1] ??
      null;
    if (/Token:\s*js\b/i.test(rawText) || /token_type["']?\s*[:=]\s*["']?js/i.test(rawText)) {
      tokenType = "js";
    }
    const origMatch = rawText.match(/original_status:\s*(\d+)/i);
    const pcMatch = rawText.match(/pc_status:\s*(\d+)/i);
    if (origMatch) originalStatus = Number(origMatch[1]);
    if (pcMatch) pcStatus = Number(pcMatch[1]);
  }

  return { rid, tokenType, originalStatus, pcStatus, scrubbedText };
}

export function cleanStorageMarkdown(markdown: string): string {
  return markdown
    .replace(/\u202a|\u202c/g, "")
    .replace(/âª|â¬/g, "")
    .replace(/Â·/g, "·")
    .replace(/â¯/g, " ")
    .replace(/CÃ´te dâIvoire/g, "Cote d'Ivoire");
}

export function sliceTrendingTable(markdown: string, maxChars = 4000): StorageSliceResult & { rid: string } {
  const cleaned = cleanStorageMarkdown(markdown);
  const fullBytes = Buffer.byteLength(markdown, "utf8");

  const markers = ["Past 24 hours", "Past 48 hours", "Past 7 days", "Trend breakdown"];
  let start = -1;
  for (const marker of markers) {
    const idx = cleaned.lastIndexOf(marker);
    if (idx > start) start = idx;
  }

  const fromTable = start >= 0 ? cleaned.slice(start) : cleaned;
  let text = fromTable;
  if (text.length > maxChars || Buffer.byteLength(text, "utf8") > maxChars) {
    const cut = text.lastIndexOf("\n", maxChars);
    text = text.slice(0, cut > 0 ? cut : maxChars).trimEnd();
    while (Buffer.byteLength(text, "utf8") > maxChars && text.length > 0) {
      const prevLine = text.lastIndexOf("\n");
      text = prevLine > 0 ? text.slice(0, prevLine).trimEnd() : text.slice(0, -16).trimEnd();
    }
  }

  return {
    rid: "",
    tokenType: "js",
    fullBytes,
    slicedBytes: Buffer.byteLength(text, "utf8"),
    text,
  };
}

export async function fetchStoredSlice(
  client: CrawlbaseMcpClient,
  storeResponseText: string,
  options: { surface?: TrendsSurface; maxChars?: number; cleanup?: boolean } = {}
): Promise<StorageSliceResult> {
  const meta = parseStoredMetadata(storeResponseText);
  const useJsToken = meta.tokenType === "js";

  let rid = meta.rid;
  if (!rid) {
    const listText = await client.storageList({ limit: 1, scrollOrder: "desc", useJsToken });
    rid = listText.match(/([a-f0-9]{16,})/i)?.[1] ?? null;
  }
  if (!rid) {
    throw new Error(`Could not resolve stored RID from response: ${meta.scrubbedText}`);
  }

  const rawMarkdown = await client.storageGet({ rid, as: "markdown", use_js_token: useJsToken });
  const fullBytes = Buffer.byteLength(rawMarkdown, "utf8");

  let text = cleanStorageMarkdown(rawMarkdown);
  if (options.surface === "trending") {
    text = sliceTrendingTable(rawMarkdown, options.maxChars ?? 4000).text;
  } else if (options.maxChars && text.length > options.maxChars) {
    text = text.slice(0, options.maxChars).trimEnd();
  }

  if (options.cleanup) {
    await client.storageDelete(rid, useJsToken).catch(() => {});
  }

  return {
    rid,
    tokenType: meta.tokenType,
    fullBytes,
    slicedBytes: Buffer.byteLength(text, "utf8"),
    text,
  };
}
