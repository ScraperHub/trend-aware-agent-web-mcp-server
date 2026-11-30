# @crawlbase/mcp Research Findings (Google Trends)

**Probe Date:** November 29, 2026  
**Server Package:** `@crawlbase/mcp@1.3.0` (invoked via `npx -y @crawlbase/mcp` over stdio with `@modelcontextprotocol/sdk`)  
**Runtime:** Node.js `v22.22.3` on Windows (`win32`)

---

## 1. Exposed Tool List and Parameter Schemas

`listTools()` on `@crawlbase/mcp@1.3.0` returns **9 tools**: 3 crawl tools and 6 Cloud Storage tools.

### Crawl Tools

| Tool | Required | Parameters | Notes |
|---|---|---|---|
| `crawl` | `url` | `url` (string), `user_agent` (string), `device` (`desktop` \| `mobile` \| `tablet`), `country` (string), `ajax_wait` (number, ms), `page_wait` (number, ms), `screenshot` (boolean), `store` (boolean) | Returns raw HTML (or storage metadata if `store=true`). Only crawl tool that supports `page_wait`, `ajax_wait`, and `country`. |
| `crawl_markdown` | `url` | `url` (string), `user_agent` (string), `device` (`desktop` \| `mobile` \| `tablet`), `store` (boolean) | Does **not** accept `page_wait`, `ajax_wait`, or `country`. |
| `crawl_screenshot` | `url` | `url` (string), `device` (`desktop` \| `mobile` \| `tablet`), `page_wait` (number, ms), `mode` (`fullpage` \| `viewport`), `width` (number), `height` (number), `store` (boolean) | Returns inline `image/jpeg` plus a text block with `Screenshot URL`. Does **not** accept `ajax_wait` or `country`. |

### Storage Tools

| Tool | Required | Parameters | Returns Markdown? |
|---|---|---|---|
| `storage_get` | none (requires `rid` or `url`) | `rid` (string), `url` (string), `as` (`json` \| `html` \| `markdown`, default `json`), `use_js_token` (boolean) | **Yes** (`as: "markdown"`). |
| `storage_bulk_get` | `rids` | `rids` (string[], max 100), `as` (`metadata_only` \| `json` \| `html` \| `markdown`), `auto_delete` (boolean), `use_js_token` (boolean) | **Yes** (`as: "markdown"`). |
| `storage_list` | none | `limit` (number, `<= 1000`), `scroll` (boolean), `scroll_id` (string), `scroll_order` (`asc` \| `desc`), `use_js_token` (boolean) | No (RIDs/metadata). |
| `storage_count` | none | `use_js_token` (boolean) | No (count). |
| `storage_delete` | `rid` | `rid` (string), `use_js_token` (boolean) | No. |
| `storage_bulk_delete` | `rids` | `rids` (string[], max 100), `use_js_token` (boolean) | No. |

---

## 2. How `store=true`, RIDs, and `storage_get` Work in Practice

Calling `crawl` on `https://trends.google.com/trending?geo=US` with `{ page_wait: 5000, ajax_wait: 3000, store: true }` returned **300 bytes** of text metadata instead of the 2.35 MB HTML body:

```text
Stored https://trends.google.com/trending?geo=US in Crawlbase Cloud Storage
Token: js
original_status: 200
pc_status: 200
storage_url: https://api.crawlbase.com/storage?token=[REDACTED_TOKEN]&rid=cbd166d883bcbd87821658b7

Note: no RID returned by Crawlbase. Use storage_list to find the latest entry.
```

Key observations:

1. **RID extraction**: Even though the footer note says `"no RID returned by Crawlbase"`, the `storage_url` query parameter (`&rid=...`) contains the RID (`cbd166d883bcbd87821658b7`). Parsing `rid=` from `storage_url` first and falling back to `storage_list` avoids an extra round-trip.
2. **Markdown conversion**: `storage_get` with `{ rid, as: "markdown" }` converts the stored JS-rendered HTML to clean markdown server-side.
3. **`use_js_token` behavior**: The tool schema instructs callers to pass `use_js_token: true` whenever the crawl used the JS token (`Token: js`), otherwise lookups may return `Not found` on accounts with partitioned silos. In our probe account, `storage_count` returned `Total: 80` on both silos and `storage_get` returned the document both with and without `use_js_token: true`, while `storage_url` contained the normal token. Application code should still pass `use_js_token: true` whenever `Token: js` appears in the store response so it remains safe across account configurations.
4. **Credential scrubbing**: Both `storage_url` (from `store=true`) and `Screenshot URL` (from `crawl_screenshot`) embed `?token=...` in plain text inside the MCP text block. Client wrappers and logs must scrub `token=` before printing or saving output.
5. **Minor encoding note**: `storage_get` with `as: "markdown"` emits directional Unicode formatting sequences from Google Trends (`\u202a`, `\u202c`, `\u00b7`) as Latin-1 byte artifacts (`âª`, `â¬`, `Â·`) in the returned markdown. Cleaning those sequences produces clean text.

---

## 3. Measured Payload Sizes and Timings

| Surface & Call | Payload Size | Elapsed Time | Notes |
|---|---|---|---|
| Trending RSS (`crawl_markdown` on `trending/rss?geo=US`) | **10,936 bytes** (~10.7 KB) | 4,591 ms | Converts XML into readable markdown listing 10 trending searches with traffic counts, timestamps, and news URLs. |
| Trending RSS raw (`crawl` on `trending/rss?geo=US`) | **20,711 bytes** (~20.2 KB) | — | Raw XML containing 10 `<item>` blocks. |
| Trending Now raw HTML (`crawl` with `page_wait=5000`, `ajax_wait=3000`) | **2,351,173 bytes** (~2.35 MB) | 16,266 ms | Full DOM including scripts, styles, country dropdown, desktop table, and mobile cards. |
| Trending Now `crawl(..., store=true)` response | **300 bytes** | 31,542 ms | Keeps 2.35 MB out of the agent context window. |
| Trending Now `storage_get(..., as="markdown")` | **26,977 bytes** (~26.3 KB) | 1,168 ms | Full page markdown (country menu + table + mobile cards). Slicing to just the table rows reduces it further. |
| Trending Now `storage_get(..., as="json")` | **2,410,795 bytes** (~2.41 MB) | 869 ms | Full stored JSON wrapper with escaped HTML `body`. |
| Explore raw HTML (`crawl` with `page_wait=5000`, `ajax_wait=3000`) | **713,773 bytes** (~714 KB) without `country`; **673,718 bytes** (~674 KB) with `country="US"` | 16,214 ms | Contains rendered SVG `fe_line_chart`, `fe_geo_chart`, and `fe_related_queries`. |
| Explore `crawl(..., store=true)` + `storage_get(..., as="markdown")` | **2,135 bytes** (~2.1 KB) | — | Extracts the complete 53-week `Interest over time` series (`Nov 23, 2025` to `Nov 29, 2026`). |
| Explore screenshot (`crawl_screenshot`, `page_wait=6000`, `mode="viewport"`, `1280x900`) | **59,217 bytes** (~59.2 KB) JPEG | 70,981 ms | Clean chart render showing filters, timeline curve, and subregion start. |
| Crawling API (`scraper=google-trends` on `trending?geo=US`) | **6,839 bytes** (~6.8 KB) JSON | 62,127 ms | Wraps structured `{ trends: [...], trendsCount: 25, filters, pagination }` inside `body`. |

---

## 4. `crawl_markdown` on Google Trends Explore (10 Consecutive Runs)

Target URL: `https://trends.google.com/trends/explore?q=ai%20agents&geo=US`  
Tool: `crawl_markdown` (no waits, no `country` parameter available)  
Spacing: 1,000 ms between calls

| Run | Result | Bytes | Latency (ms) | Language / Proxy Locale | Observed Output Markers |
|---|---|---|---|---|---|
| 1 | FAIL | 1,092 | 81,585 | French (`Découvrir`) | Cookie banner, unsupported browser, error message, `support.google.com/recaptcha` |
| 2 | FAIL | 1,047 | 29,130 | Portuguese (`Explorar`) | Cookie banner, unsupported browser, error message, `support.google.com/recaptcha` |
| 3 | FAIL | 1,401 | 23,394 | Russian (`Анализ`) | Cookie banner, unsupported browser, error message, `support.google.com/recaptcha` |
| 4 | FAIL | 1,401 | 106,943 | Russian (`Анализ`) | Cookie banner, unsupported browser, error message, `support.google.com/recaptcha` |
| 5 | FAIL | 1,041 | 30,881 | Dutch (`Verkennen`) | Cookie banner, unsupported browser, error message, `support.google.com/recaptcha` |
| 6 | FAIL | 1,401 | 22,707 | Russian (`Анализ`) | Cookie banner, unsupported browser, error message, `support.google.com/recaptcha` |
| 7 | FAIL | 965 | 43,879 | English (`Explore`) | Cookie banner, `"You are using unsupported browser"`, `support.google.com/recaptcha` |
| 8 | FAIL | 965 | 49,989 | English (`Explore`) | Cookie banner, `"You are using unsupported browser"`, `support.google.com/recaptcha` |
| 9 | FAIL | 1,401 | 26,854 | Russian (`Анализ`) | Cookie banner, unsupported browser, error message, `support.google.com/recaptcha` |
| 10 | FAIL | 965 | 31,693 | English (`Explore`) | Cookie banner, `"You are using unsupported browser"`, `support.google.com/recaptcha` |

**Summary:** **0 / 10 passed, 10 / 10 failed (100% failure rate)**.  
Every call returned a 965–1,401 byte Google error/reCAPTCHA/unsupported-browser shell with zero trend data, while MCP reported `isError: false`.

### Important Verification Implication

1. **HTTP/MCP `isError: false` is not success.** Every failed Explore markdown call returned `isError: false` and a Markdown `# title` header.
2. **Error pages localize to the proxy IP.** Checking only English error strings misses 7 of the 10 failures above (French, Portuguese, Russian, Dutch). Verifiers must also inspect universal URLs (`support.google.com/recaptcha`, `whatbrowser.org`) and check for positive data signals (for example `Interest over time` / `fe_line_chart` / date-value points on Explore, or `searches` / `Active` / `Lasted` rows on Trending Now), while ignoring `<script>`/`<style>` blocks in raw HTML where Google embeds template strings and recaptcha script URLs.
3. **Always pass `geo` (and `country` on `crawl`).** `geo=US` pins the trend data to the US even when the proxy exits elsewhere, while `country: "US"` (and `hl=en-US` on Explore) keeps the page labels in English instead of shifting across proxy locales.

---

## 5. Notes Corrections Compared to `notes.md`

1. `notes.md` asks to confirm `page_wait`, `ajax_wait`, `store`, `country`, `device` on `crawl`. Confirmed: all five exist on `crawl`, whereas `crawl_markdown` accepts only `url`, `user_agent`, `device`, and `store` (no waits or `country`).
2. `notes.md` says `crawl_markdown` on Explore returned an error page; our 10-run test confirms it fails **10 out of 10 times** with a 965–1,401 byte unsupported-browser + reCAPTCHA challenge shell across localized exit IPs.
3. For Explore text extraction without flooding context, `crawl` (`page_wait=5000`, `ajax_wait=3000`, `country="US"`, `store=true`) followed by `storage_get(..., as="markdown", use_js_token=true)` turns the 674 KB HTML page into a 2,135-byte timeseries table.
4. Direct Crawling API calls with `scraper=google-trends` wrap the `{ trends, trendsCount, filters, pagination }` object inside a top-level `body` field alongside `original_status`, `pc_status`, `cb_status`, `domain_complexity`, and `url`.
5. `notes.md` lists a `2.3 MB` rendered Trending Now page; our live measurement was `2,351,173 bytes` (`2.35 MB` / `2.24 MiB`), and the RSS feed via `crawl_markdown` was `10,936 bytes` (`10.9 KB`).
