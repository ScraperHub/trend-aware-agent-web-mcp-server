import dotenv from "dotenv";

dotenv.config({ path: "../../.env" });
dotenv.config();

const token = process.env.CRAWLBASE_TOKEN;
if (!token) throw new Error("Missing CRAWLBASE_TOKEN");

const apiUrl = new URL("https://api.crawlbase.com/");
apiUrl.searchParams.set("token", token);
apiUrl.searchParams.set("url", "https://trends.google.com/trending?geo=US");
apiUrl.searchParams.set("scraper", "google-trends");

const res = await fetch(apiUrl);
if (!res.ok) throw new Error(`Crawling API error: HTTP ${res.status}`);

const payload = await res.json();
const { trends = [], trendsCount, filters } = payload.body ?? {};
console.log(`Geo: ${filters?.geo}, Range: ${filters?.timeRange}, Count: ${trendsCount}`);
for (const row of trends.slice(0, 5)) {
  console.log(`${row.position}. ${row.title} | ${row.searchVolume} | +${row.increasePercentage} | ${row.status}`);
}
