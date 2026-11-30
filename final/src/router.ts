import type { ScreenshotRoutePlan, TrendsRoutePlan, TrendsSurface } from "./types.js";

const GEO_PATTERN = /^[A-Z]{2}(?:-[A-Z0-9]{1,3})?$/;

export function assertValidGeo(geo?: string): string {
  const normalized = (geo ?? "").trim().toUpperCase();
  if (!normalized || !GEO_PATTERN.test(normalized)) {
    throw new Error(
      `Missing or invalid geo "${geo ?? ""}". Always pass an explicit geo code like US, GB, or AE-DU.`
    );
  }
  return normalized;
}

export function assertAllowedTool(surface: TrendsSurface, tool: string): void {
  if (surface === "explore" && tool === "crawl_markdown") {
    throw new Error(
      "Blocked combination: do not call crawl_markdown on Google Trends Explore (fails without JS waits). Use crawl with page_wait/ajax_wait or crawl_screenshot."
    );
  }
  if (surface === "trending" && tool === "crawl_markdown") {
    throw new Error(
      "Blocked combination: do not call crawl_markdown on Trending Now (lacks page_wait/ajax_wait). Use crawl with waits and store=true."
    );
  }
}

export interface PlanOptions {
  surface: TrendsSurface;
  geo: string;
  query?: string;
  store?: boolean;
  toolOverride?: string;
  pageWait?: number;
  ajaxWait?: number;
}

export function planTrendsRequest(options: PlanOptions): TrendsRoutePlan {
  const geo = assertValidGeo(options.geo);
  if (options.toolOverride) {
    assertAllowedTool(options.surface, options.toolOverride);
  }

  if (options.surface === "rss") {
    return {
      surface: "rss",
      geo,
      tool: "crawl_markdown",
      args: {
        url: `https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`,
      },
    };
  }

  const country = geo.slice(0, 2);

  if (options.surface === "trending") {
    return {
      surface: "trending",
      geo,
      tool: "crawl",
      args: {
        url: `https://trends.google.com/trending?geo=${encodeURIComponent(geo)}`,
        page_wait: options.pageWait ?? 5000,
        ajax_wait: options.ajaxWait ?? 3000,
        country,
        store: options.store ?? true,
      },
    };
  }

  if (options.surface === "explore") {
    const query = (options.query ?? "").trim();
    if (!query) {
      throw new Error("Explore requests require a non-empty query string.");
    }
    const url = `https://trends.google.com/trends/explore?q=${encodeURIComponent(query)}&geo=${encodeURIComponent(geo)}&hl=en-US`;
    return {
      surface: "explore",
      geo,
      tool: "crawl",
      args: {
        url,
        page_wait: options.pageWait ?? 5000,
        ajax_wait: options.ajaxWait ?? 3000,
        country,
        ...(options.store ? { store: true } : {}),
      },
    };
  }

  throw new Error(`Unsupported Trends surface: ${String(options.surface)}`);
}

export function planExploreScreenshot(options: {
  geo: string;
  query: string;
  pageWait?: number;
}): ScreenshotRoutePlan {
  const geo = assertValidGeo(options.geo);
  const query = (options.query ?? "").trim();
  if (!query) {
    throw new Error("Screenshot requests require a non-empty query string.");
  }
  return {
    surface: "explore",
    geo,
    tool: "crawl_screenshot",
    args: {
      url: `https://trends.google.com/trends/explore?q=${encodeURIComponent(query)}&geo=${encodeURIComponent(geo)}&hl=en-US`,
      page_wait: options.pageWait ?? 6000,
      device: "desktop",
      mode: "viewport",
      width: 1280,
      height: 900,
    },
  };
}
