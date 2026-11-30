# Step 05: Verify Responses and Enforce Routing + Geo

Implements the routing helper (mapping RSS, Trending Now, and Explore to the right MCP tool and refusing `crawl_markdown` on Explore), the mandatory `geo` check, and error/challenge/missing-timeline detection with wait-escalated retry.

**Maps to blog section:** `Teach the agent to distrust a clean response`

## Run

```bash
npm install
npm start
```
