const HARD_ERRORS = [
  /^Failed to crawl\b/i,
  /support\.google\.com\/recaptcha/i,
  /unusual traffic|not a robot/i,
  /Error\s+(?:400|429|500|503)\b/i,
  /That'?s an error/i,
];

function stripHiddenAndScripts(raw) {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<div[^>]*class="[^"]*unsupported[^"]*"[^>]*style="[^"]*display:\s*none[^"]*"[\s\S]*?<\/div>/gi, "");
}

export function routeTrends(surface, { geo, query, tool } = {}) {
  if (!geo || !/^[A-Z]{2}(?:-[A-Z0-9]{1,3})?$/.test(geo)) {
    throw new Error("Always pass a valid geo code (e.g. US or GB).");
  }
  if (surface === "explore" && tool === "crawl_markdown") {
    throw new Error("Blocked: do not call crawl_markdown on Google Trends Explore.");
  }
  if (surface === "rss") {
    return { tool: "crawl_markdown", args: { url: `https://trends.google.com/trending/rss?geo=${geo}` } };
  }
  if (surface === "trending") {
    return { tool: "crawl", args: { url: `https://trends.google.com/trending?geo=${geo}`, page_wait: 5000, ajax_wait: 3000, country: geo.slice(0, 2), store: true } };
  }
  if (surface === "explore") {
    if (!query?.trim()) throw new Error("Explore queries require a non-empty query.");
    const url = `https://trends.google.com/trends/explore?q=${encodeURIComponent(query)}&geo=${geo}&hl=en-US`;
    return { tool: "crawl", args: { url, page_wait: 5000, ajax_wait: 3000, country: geo.slice(0, 2) } };
  }
  throw new Error(`Unknown Trends surface: ${surface}`);
}

export function verifyResponse(surface, raw) {
  const visible = stripHiddenAndScripts(raw);
  for (const pattern of HARD_ERRORS) {
    if (pattern.test(visible)) return { ok: false, reason: `Matched failure marker: ${pattern}` };
  }
  if (/whatbrowser\.org|unsupported browser|something went wrong/i.test(visible.replace(/<[^>]+>/g, " "))) {
    return { ok: false, reason: "Visible browser/error warning found." };
  }
  if (surface === "explore") {
    const hasChartSvg = /class="line-chart"[\s\S]*?<svg[^>]*aria-label="A chart\."/i.test(raw);
    const hasDates = /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},\s+\d{4}/.test(visible);
    if (!hasChartSvg && !hasDates) return { ok: false, reason: "Explore timeline missing from response." };
  }
  if (surface === "trending" && (!/\d+[KM]?\+\s*searches/i.test(visible) || visible.length < 500)) {
    return { ok: false, reason: "Trending table markers missing." };
  }
  if (surface === "rss" && !/<item>|\d+[KM]?\+\s+https:\/\/trends\.google\.com\/trending\/rss/i.test(raw)) {
    return { ok: false, reason: "RSS items missing." };
  }
  return { ok: true, reason: "ok" };
}
