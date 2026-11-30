export type TrendsSurface = "rss" | "trending" | "explore";

export type CliMode = TrendsSurface | "screenshot" | "api";

export type CrawlToolName =
  | "crawl"
  | "crawl_markdown"
  | "crawl_screenshot"
  | "storage_get"
  | "storage_list"
  | "storage_delete"
  | "storage_count"
  | "storage_bulk_get"
  | "storage_bulk_delete";

export interface CrawlToolArgs {
  url: string;
  user_agent?: string;
  device?: "desktop" | "mobile" | "tablet";
  country?: string;
  ajax_wait?: number;
  page_wait?: number;
  screenshot?: boolean;
  store?: boolean;
}

export interface CrawlMarkdownArgs {
  url: string;
  user_agent?: string;
  device?: "desktop" | "mobile" | "tablet";
  store?: boolean;
}

export interface CrawlScreenshotArgs {
  url: string;
  device?: "desktop" | "mobile" | "tablet";
  page_wait?: number;
  mode?: "fullpage" | "viewport";
  width?: number;
  height?: number;
  store?: boolean;
}

export interface StorageGetArgs {
  rid?: string;
  url?: string;
  as?: "json" | "html" | "markdown";
  use_js_token?: boolean;
}

export interface TrendsRoutePlan {
  surface: TrendsSurface;
  geo: string;
  tool: "crawl" | "crawl_markdown";
  args: CrawlToolArgs | CrawlMarkdownArgs;
}

export interface ScreenshotRoutePlan {
  surface: "explore";
  geo: string;
  tool: "crawl_screenshot";
  args: CrawlScreenshotArgs;
}

export interface VerificationResult {
  ok: boolean;
  reason: string;
  marker?: string;
}

export interface StoredPageMetadata {
  rid: string | null;
  tokenType: "js" | "normal";
  originalStatus: number | null;
  pcStatus: number | null;
  scrubbedText: string;
}

export interface StorageSliceResult {
  rid: string;
  tokenType: "js" | "normal";
  fullBytes: number;
  slicedBytes: number;
  text: string;
}

export interface RssItem {
  title: string;
  traffic: string;
  pubDate: string;
  newsUrls: string[];
}

export interface TrendsApiTrendItem {
  position: number;
  title: string;
  searchVolume: string | null;
  searchVolumeText: string | null;
  increasePercentage: string | null;
  started: string | null;
  status: string | null;
  trendBreakdown: string[];
  trendBreakdownMoreCount: number;
}

export interface TrendsApiResponse {
  original_status: number;
  pc_status: number;
  cb_status: number;
  url: string;
  body: {
    trends: TrendsApiTrendItem[];
    trendsCount: number;
    filters: {
      geo: string;
      timeRange: string;
      category: string;
      trendType: string;
      sortBy: string;
      updatedAtText: string;
    };
    pagination: {
      currentPage: number;
      itemsPerPage: number;
      totalItems: number;
      hasNextPage: boolean;
      hasPreviousPage: boolean;
    };
  };
}
