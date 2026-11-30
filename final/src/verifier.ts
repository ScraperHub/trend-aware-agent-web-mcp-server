import type { CrawlbaseMcpClient } from "./mcp-client.js";
import { cleanStorageMarkdown, fetchStoredSlice } from "./storage.js";
import type { CrawlToolArgs, StorageSliceResult, TrendsRoutePlan, TrendsSurface, VerificationResult } from "./types.js";

const HARD_FAILURE_PATTERNS: Array<{ marker: string; regex: RegExp }> = [
  { marker: "upstream_crawl_failed", regex: /^Failed to crawl\b/i },
  { marker: "challenge_recaptcha", regex: /support\.google\.com\/recaptcha/i },
  { marker: "challenge_traffic", regex: /unusual traffic|not a robot/i },
  { marker: "google_error_status", regex: /\bError\s+(?:400|429|500|503)\b|That'?s an error/i },
  {
    marker: "localized_error_banner",
    regex: /Un probl[eè]me est survenu|Ocorreu um problema|Произошла ошибка|Er is iets misgegaan/i,
  },
];

export function stripHiddenMarkup(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<div[^>]*style="[^"]*display:\s*none[^"]*"[\s\S]*?<\/div>/gi, "")
    .replace(/<div[^>]*class="[^"]*unsupported[^"]*"[^>]*style="[^"]*display:\s*none[^"]*"[\s\S]*?<\/div>/gi, "");
}

export function verifyTrendsPayload(surface: TrendsSurface, raw: string): VerificationResult {
  if (!raw || !raw.trim()) {
    return { ok: false, reason: "Response body is empty.", marker: "empty_body" };
  }

  const visibleHtml = stripHiddenMarkup(raw);
  for (const { marker, regex } of HARD_FAILURE_PATTERNS) {
    if (regex.test(visibleHtml)) {
      return { ok: false, reason: `Detected failure marker (${marker}).`, marker };
    }
  }

  const plainText = cleanStorageMarkdown(visibleHtml.replace(/<[^>]+>/g, " "));
  if (/whatbrowser\.org|unsupported browser|something went wrong/i.test(plainText)) {
    return {
      ok: false,
      reason: "Visible browser-unsupported or error banner found.",
      marker: "unsupported_or_error_shell",
    };
  }

  if (surface === "explore") {
    const hasChartSvg = /class="line-chart"[\s\S]*?<svg[^>]*aria-label="A chart\."/i.test(raw);
    const hasChartErrorClass = /fe-line-chart-content-container[^"]*has-error/i.test(raw);
    const datePoints = plainText.match(
      /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},\s+\d{4}/g
    );
    const hasMarkdownDates = (datePoints?.length ?? 0) >= 3;

    if ((!hasChartSvg || hasChartErrorClass) && !hasMarkdownDates) {
      return {
        ok: false,
        reason: "Explore timeline chart or timeseries dates missing from response.",
        marker: "missing_timeline",
      };
    }
  }

  if (surface === "trending") {
    const hasSearchVolume = /\d+[KM]?\+\s*searches/i.test(plainText);
    const hasStatus = /\b(?:Active|Lasted)\b/.test(plainText);
    if ((!hasSearchVolume && !hasStatus) || plainText.trim().length < 300) {
      return {
        ok: false,
        reason: "Trending Now table rows are missing or incomplete.",
        marker: "missing_trending_table",
      };
    }
  }

  if (surface === "rss") {
    const hasXmlItems = /<item>/i.test(raw);
    const hasMarkdownItems = /\d+[KM]?\+\s+https:\/\/trends\.google\.com\/trending\/rss/i.test(raw);
    if (!hasXmlItems && !hasMarkdownItems) {
      return {
        ok: false,
        reason: "RSS feed items missing from response.",
        marker: "missing_rss_items",
      };
    }
  }

  return { ok: true, reason: "ok" };
}

export interface VerifiedFetchResult {
  attempts: number;
  rawBytes: number;
  content: string;
  storage?: StorageSliceResult;
}

export async function fetchAndVerify(
  client: CrawlbaseMcpClient,
  plan: TrendsRoutePlan,
  options: { maxRetries?: number; cleanupStorage?: boolean; maxChars?: number } = {}
): Promise<VerifiedFetchResult> {
  const maxRetries = options.maxRetries ?? 1;
  const reasons: string[] = [];

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    let args = { ...plan.args };
    if (attempt > 1 && plan.tool === "crawl") {
      const crawlArgs = args as CrawlToolArgs;
      args = {
        ...crawlArgs,
        page_wait: Math.max((crawlArgs.page_wait ?? 5000) + 3000, 8000),
        ajax_wait: Math.max((crawlArgs.ajax_wait ?? 3000) + 2000, 5000),
      };
    }

    let res;
    try {
      res = await client.callToolRaw(plan.tool, args as unknown as Record<string, unknown>);
    } catch (err) {
      reasons.push(`Attempt ${attempt}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    const text = client.extractText(res);
    const rawBytes = Buffer.byteLength(text, "utf8");

    if (res.isError) {
      reasons.push(`Attempt ${attempt}: MCP tool error (${text.slice(0, 160)})`);
      continue;
    }

    if (plan.tool === "crawl" && (args as CrawlToolArgs).store) {
      const slice = await fetchStoredSlice(client, text, {
        surface: plan.surface,
        maxChars: options.maxChars,
        cleanup: options.cleanupStorage ?? true,
      });
      const check = verifyTrendsPayload(plan.surface, slice.text);
      if (check.ok) {
        return {
          attempts: attempt,
          rawBytes,
          content: slice.text,
          storage: slice,
        };
      }
      reasons.push(`Attempt ${attempt} (stored): ${check.reason}`);
      continue;
    }

    const check = verifyTrendsPayload(plan.surface, text);
    if (check.ok) {
      return {
        attempts: attempt,
        rawBytes,
        content: text,
      };
    }
    reasons.push(`Attempt ${attempt}: ${check.reason}`);
  }

  throw new Error(
    `Verification failed for ${plan.surface} after ${maxRetries + 1} attempts: ${reasons.join(" | ")}`
  );
}
