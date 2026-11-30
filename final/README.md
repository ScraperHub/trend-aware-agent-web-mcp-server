# Trend-Aware Agent Web MCP Package

TypeScript implementation backing the Crawlbase Web MCP Server + Google Trends blog post.

## Setup

```bash
npm install
cp .env.example .env
# Populate CRAWLBASE_TOKEN and CRAWLBASE_JS_TOKEN inside .env
```

## Scripts

- `npm run typecheck` — Run `tsc --noEmit`.
- `npm run lint` — Run ESLint across `src/` and `tests/`.
- `npm run test:unit` — Build and run offline unit tests against scrubbed fixtures.
- `npm run test:live` — Build and run live MCP + Crawling API tests using `.env`.
- `npm test` — Run typecheck, lint, unit tests, and live integration tests.
- `npm run trends -- --geo US --mode rss` — Run the CLI in `rss`, `trending`, `explore`, `screenshot`, or `api` mode.
- `npm run probe:explore` — Run the 10x `crawl_markdown` Explore reliability check.

## Included Files

- `src/` — Typed MCP client wrapper, surface router, response verifier, Cloud Storage slicer, RSS parser, API escalation helper, and CLI.
- `examples/` — Placeholder MCP config JSON for Claude Desktop, Cursor, and Claude Code.
- `prompts/verification-snippet.md` — Agent instruction block for response verification and `geo` enforcement.
- `docs/FINDINGS.md` — Empirical measurements and tool schema confirmation from `@crawlbase/mcp@1.3.0`.
- `TEST_REPORT.md` — Verification logs, clean-room reinstall check, and 3-run repeatability results.
