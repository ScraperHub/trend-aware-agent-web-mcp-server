# Test Report

**Date:** November 29, 2026  
**Runtime:** Node.js `v22.22.3`, npm `10.9.8`, Windows (`win32`)  
**MCP Server:** `@crawlbase/mcp@1.3.0` via `npx -y @crawlbase/mcp` (stdio)

---

## 1. Summary

| Check | Result | Notes |
|---|---|---|
| Clean-room install (`Remove-Item node_modules, dist; npm ci`) | **PASS** | 200 packages installed cleanly from `package-lock.json`, 0 vulnerabilities. |
| TypeScript check (`npm run typecheck`) | **PASS** | `tsc --noEmit` returned 0 errors across all 3 runs. |
| Linter (`npm run lint`) | **PASS** | `eslint src tests` returned 0 errors and 0 warnings across all 3 runs. |
| Unit test suite (`npm run test:unit`) | **26 / 26 PASS** | Offline tests against scrubbed real captures; 0 failures across 3 runs. |
| Live integration suite (`npm run test:live`) | **6 / 6 PASS** | Passed all 6 live flows consecutively across 3 full runs. |
| Incremental steps (`steps/step-01` .. `step-06`) | **6 / 6 PASS** | Every step ran end-to-end with live tokens and exited `0`. |
| CLI modes (`rss`, `trending`, `explore`, `screenshot`, `api`) | **5 / 5 PASS** | Every mode verified against live endpoints. |

---

## 2. Consecutive Full Suite Runs (`npm test`)

Command executed three consecutive times inside `code/final/`:

```powershell
npm test
# runs: npm run typecheck && npm run lint && npm run test:unit && npm run test:live
```

| Run | Typecheck & Lint | Unit Tests | Live Tests | Live Duration | Total Exit |
|---|---|---|---|---|---|
| Run 1 (immediately after `npm ci`) | PASS | 26 / 26 pass (`245.6 ms`) | 6 / 6 pass | `179.3 s` | `0` |
| Run 2 | PASS | 26 / 26 pass (`246.0 ms`) | 6 / 6 pass | `114.7 s` | `0` |
| Run 3 | PASS | 26 / 26 pass (`252.2 ms`) | 6 / 6 pass | `115.0 s` | `0` |

### Per-Test Live Breakdown (Runs 1 to 3)

| Live Test | Run 1 (ms) | Run 2 (ms) | Run 3 (ms) | What It Verified |
|---|---|---|---|---|
| `Live 1` Trending RSS (`crawl_markdown`) | 4,216 | 6,852 | 5,471 | Size < 60 KB, parsed >= 5 items with traffic and news URLs |
| `Live 2` Trending Now (`store=true` + `storage_get`) | 24,977 | 18,995 | 31,510 | Store meta < 1 KB, full markdown > 5 KB, table slice <= 3,500 bytes, cleanup via `storage_delete` |
| `Live 3` Explore (`crawl` with waits + `country="US"`) | 61,346 | 23,455 | 15,810 | Rendered DOM > 100 KB, chart SVG (`aria-label="A chart."`) verified |
| `Live 4` Explore (`crawl_markdown` failing case) | 29,172 | 20,816 | 28,434 | Verification caught challenge/error shell (`verifyTrendsPayload` returned `ok: false`) |
| `Live 5` Explore (`crawl_screenshot`) | 32,121 | 18,780 | 25,355 | Returned `image/jpeg` > 10 KB, no tokens leaked in text metadata |
| `Live 6` Crawling API (`scraper=google-trends`) | 27,164 | 25,480 | 8,158 | HTTP 200, `original_status: 200`, `trendsCount: 25`, `filters.geo: "United States"` |

---

## 3. Incremental Steps (`code/steps/`) Verification

Every step folder was installed and run independently with live tokens:

| Step | Command | Exit | Observed Output (Trimmed) |
|---|---|---|---|
| `step-01-first-call` | `npm install; npm start` | `0` | Listed all 9 MCP tools (`crawl`, `crawl_markdown`, `crawl_screenshot`, and 6 `storage_*` tools) with schemas. |
| `step-02-trending-rss` | `npm install; npm start` | `0` | `RSS bytes: 11230, items: 10` — printed top 5 trends with traffic (`2000+`..`200+`) and publisher URLs. |
| `step-03-trending-table` | `npm install; npm start` | `0` | `Stored response bytes: 306`, `Full markdown: 19659 bytes \| Table slice: 3530 bytes` starting at `Past 24 hours` (`falcons vs vikings`, `mike love`). |
| `step-04-explore-and-screenshot` | `npm install; npm start` | `0` | `crawl_markdown bytes: 972` (unsupported browser shell), `Explore stored markdown (waits 5000/3000): 2135 bytes`, `Saved screenshot: outputs\explore-chart.jpg image/jpeg`. |
| `step-05-verify-and-route` | `npm install; npm start` | `0` | `Router blocked bad call: Blocked: do not call crawl_markdown on Google Trends Explore.` and `Verified Explore crawl: { attempt: 1, bytes: 684361, status: 'ok' }`. |
| `step-06-api-escalation` | `npm install; npm start` | `0` | `Geo: United States, Range: Past 24 hours, Count: 25` followed by ranked trends (`1. falcons vs vikings \| 200K+ \| +1,000% \| Active`). |

---

## 4. CLI Verification (`code/final/`)

| Mode | Command | Exit | Observed Result |
|---|---|---|---|
| `rss` | `npm run trends -- --geo US --mode rss --limit 5` | `0` | `RSS bytes: 11550, items: 10` and top 5 US RSS trends. |
| `trending` | `npm run trends -- --geo US --mode trending` | `0` | `Stored meta: 294 bytes \| Full markdown: 27580 bytes \| Slice: 3498 bytes \| Attempts: 1`. |
| `explore` | `node dist/src/cli.js --geo US --mode explore --query "ai agents"` | `0` | `Explore stored markdown: 2135 bytes \| Attempts: 2` (attempt 1 timed out at 150s; retry succeeded with 53 weekly points). |
| `screenshot` | `npm run trends -- --geo US --mode screenshot --query "ai agents" --out outputs/cli-screenshot.jpg` | `0` | `Saved image/jpeg (46437 bytes) to outputs/cli-screenshot.jpg`. |
| `api` | `npm run trends -- --geo US --mode api --limit 5` | `0` | `Geo: United States \| Range: Past 24 hours \| Count: 25` + top 5 items. |

---

## 5. Measured Numbers Used in the Blog

All measurements below come directly from probe and test runs in this repo:

- **Trending RSS (`crawl_markdown`):** `10,936 bytes` to `11,550 bytes` (~10.9 to 11.6 KB), returning 10 items in ~3.9 to 6.9 s. (Raw RSS XML via `crawl`: `20,711 bytes`.)
- **Trending Now raw rendered HTML (`crawl` with `page_wait=5000`, `ajax_wait=3000`):** `2,351,173 bytes` (~2.35 MB / 2.24 MiB) in `16.3 s`.
- **Trending Now `store=true` metadata response:** `294` to `306 bytes`.
- **Trending Now `storage_get(..., as="markdown")`:** `19,659` to `27,580 bytes` (~19.7 to 27.6 KB) full page markdown; sliced table output <= `3,500 bytes` (`3,498 bytes` in CLI test).
- **Explore raw rendered HTML (`crawl` with waits):** `673,718 bytes` to `713,773 bytes` (~674 to 714 KB).
- **Explore `store=true` + `storage_get(..., as="markdown")`:** `2,135 bytes` (~2.1 KB) for the 53-week timeseries.
- **Explore `crawl_markdown` 10-run test:** **0 / 10 passed, 10 / 10 failed (100% fail rate)**; payloads were `965` to `1,401 bytes` (latencies `22.7 s` to `106.9 s`), returning Google's unsupported-browser, cookie consent, error, and reCAPTCHA prompt across shifting proxy locales (`fr`, `pt-PT`, `ru`, `nl`, `en`).
- **Explore `crawl_screenshot`:** `46,437` to `59,217 bytes` (`46` to `59 KB`) JPEG viewport screenshot.
- **Crawling API `scraper=google-trends`:** `6,839 bytes` (~6.8 KB) JSON wrapper containing `25` structured trends (`8.2 s` to `62.1 s` across runs).

---

## 6. Flake Notes and Observed Edge Cases

1. **Empty Explore shell (`113 bytes`) under initial waits:** In an early `step-04` run, `crawl` with `page_wait=5000, ajax_wait=3000, store=true` returned `original_status: 200` with only the page title header and no timeseries data (`113 bytes`). Retrying with `page_wait=8000, ajax_wait=5000` resolved it.
2. **Occasional JS render timeout (>120–150 s):** One Explore CLI call hit `MCP error -32001: Request timed out` at 120 s before retry-on-timeout was added. Increasing client timeout to `150,000 ms` and letting `fetchAndVerify` catch timeout errors for retry allowed attempt 2 to succeed cleanly.
3. **UTF-8 byte budget vs string length:** An initial Live 2 test run failed `slicedBytes <= 3500` by a few bytes because multi-byte punctuation (`·`) inflated byte length past UTF-16 `.length`. Updated `sliceTrendingTable` to enforce UTF-8 byte length directly.
4. **Windows `npm.cmd` argument quoting:** On Windows, `npm run trends -- --query "ai agents"` forwards quotes through `cmd.exe`, which can escape spaces with `^`. Calling `node dist/src/cli.js --geo US --mode explore --query "ai agents"` directly (or unquoted multi-token words) avoids `cmd.exe` escaping.
