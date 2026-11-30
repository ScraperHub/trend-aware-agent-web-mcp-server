# Google Trends MCP Verification Prompt

Paste this block into your agent rules, Cursor rules, or Claude project instructions when querying Google Trends through `@crawlbase/mcp`:

```text
When fetching Google Trends through the Crawlbase MCP server:
1. Always include an explicit `geo` query parameter on every Trends URL (for example `geo=US` or `geo=GB`), and pass `country` on `crawl` so Google returns consistent data and language.
2. Route by page surface:
   - `trending/rss`: call `crawl_markdown` (no waits needed).
   - `trending`: call `crawl` with `page_wait=5000`, `ajax_wait=3000`, `country`, and `store=true`, then inspect only the table slice via `storage_get(rid=..., as="markdown", use_js_token=true)`.
   - `trends/explore`: never call `crawl_markdown`. Call `crawl` with `page_wait=5000`, `ajax_wait=3000`, `country` (plus `store=true` and `storage_get` for compact timeseries text), or `crawl_screenshot` to inspect the chart.
3. Distrust a clean response: even if the tool returns without an error flag, check the output before summarizing. If it contains a Google error, consent, unsupported-browser, or reCAPTCHA marker, or if the timeline or trend rows are missing, say so explicitly and retry once with higher waits (`page_wait=8000`, `ajax_wait=5000`). If the retry also lacks data, report the failure instead of guessing.
```
