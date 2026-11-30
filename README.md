# Trend-Aware Agent with Crawlbase Web MCP Server

Working Node.js companion repository for the blog post **Give Your Agent a Pulse: Reading Google Trends from Claude and Cursor with the Web MCP Server**.

## Prerequisites

- **Node.js 18+** (tested on Node `v22.22.3` with `npm 10.9.8`)
- A **Crawlbase Normal Token** (`CRAWLBASE_TOKEN`) and **JavaScript Token** (`CRAWLBASE_JS_TOKEN`)

## Supplying Tokens

Copy `final/.env.example` to `.env` inside `code/` (or `code/final/.env`), or export both variables in your shell:

```bash
export CRAWLBASE_TOKEN="YOUR_CRAWLBASE_TOKEN"
export CRAWLBASE_JS_TOKEN="YOUR_CRAWLBASE_JS_TOKEN"
```

Never commit `.env` files or paste live tokens into code, logs, or screenshots.

## Repository Layout

- `steps/step-01-first-call` — Minimal stdio MCP client listing `@crawlbase/mcp` tools.
- `steps/step-02-trending-rss` — `crawl_markdown` on the US Google Trends RSS feed.
- `steps/step-03-trending-table` — `crawl` with `page_wait`, `ajax_wait`, and `store=true`, followed by `storage_get` slicing.
- `steps/step-04-explore-and-screenshot` — Working Explore `crawl`, failing `crawl_markdown` comparison, and `crawl_screenshot`.
- `steps/step-05-verify-and-route` — Verification markers, wait retries, `geo` enforcement, and surface routing.
- `steps/step-06-api-escalation` — Direct Crawling API escalation with `scraper=google-trends`.
- `final/` — Complete TypeScript package, CLI, MCP client configs, verification prompt, unit tests, live tests, `docs/FINDINGS.md`, and `TEST_REPORT.md`.

## Quick Start

Run any incremental step:

```bash
cd steps/step-01-first-call
npm install
npm start
```

Run the complete TypeScript project and tests:

```bash
cd final
npm install
npm test
npm run trends -- --geo US --mode rss
```
