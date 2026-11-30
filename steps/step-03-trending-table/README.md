# Step 03: Full Trending Now Table via Cloud Storage

Crawls `https://trends.google.com/trending?geo=US` with `page_wait`, `ajax_wait`, `country`, and `store: true` so the 2.35 MB rendered HTML never enters the model context, then pulls and slices only the trends table via `storage_get`.

**Maps to blog section:** `Second prompt: the full Trending Now table`

## Run

```bash
npm install
npm start
```
