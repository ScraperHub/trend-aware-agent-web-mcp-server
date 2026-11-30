import { assertValidGeo } from "./router.js";
import type { TrendsApiResponse } from "./types.js";

export interface FetchTrendsApiOptions {
  token: string;
  geo: string;
  timeRangeHours?: 4 | 24 | 48 | 168;
  category?: number;
  sort?: "relevance" | "search-volume" | "recency";
  fetcher?: typeof fetch;
}

export function buildGoogleTrendsApiUrl(options: FetchTrendsApiOptions): URL {
  if (!options.token.trim()) {
    throw new Error("Missing CRAWLBASE_TOKEN for Crawling API request.");
  }
  const geo = assertValidGeo(options.geo);
  const target = new URL("https://trends.google.com/trending");
  target.searchParams.set("geo", geo);
  if (options.timeRangeHours) target.searchParams.set("hours", String(options.timeRangeHours));
  if (options.category !== undefined) target.searchParams.set("category", String(options.category));
  if (options.sort) target.searchParams.set("sort", options.sort);

  const endpoint = new URL("https://api.crawlbase.com/");
  endpoint.searchParams.set("token", options.token);
  endpoint.searchParams.set("url", target.toString());
  endpoint.searchParams.set("scraper", "google-trends");
  return endpoint;
}

export async function fetchGoogleTrendsApi(options: FetchTrendsApiOptions): Promise<TrendsApiResponse> {
  const endpoint = buildGoogleTrendsApiUrl(options);
  const doFetch = options.fetcher ?? fetch;
  const response = await doFetch(endpoint, {
    signal: AbortSignal.timeout(90_000),
  });

  if (!response.ok) {
    throw new Error(`Crawling API request failed with HTTP ${response.status}`);
  }

  const data = (await response.json()) as TrendsApiResponse;
  if (data.original_status !== 200 || !data.body || !Array.isArray(data.body.trends)) {
    throw new Error(
      `Unexpected google-trends scraper response: original_status=${data.original_status}, pc_status=${data.pc_status}`
    );
  }
  return data;
}
