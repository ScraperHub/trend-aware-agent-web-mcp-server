import type { RssItem } from "./types.js";

function parseXmlRss(xml: string): RssItem[] {
  const items: RssItem[] = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
  for (const match of itemMatches) {
    const block = match[1];
    const title = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "";
    const traffic = block.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/i)?.[1]?.trim() ?? "";
    const pubDate = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1]?.trim() ?? "";
    const newsUrls = [...block.matchAll(/<ht:news_item_url>([\s\S]*?)<\/ht:news_item_url>/gi)].map((m) =>
      m[1].trim()
    );
    if (title) {
      items.push({ title, traffic, pubDate, newsUrls });
    }
  }
  return items;
}

function parseMarkdownRss(markdown: string): RssItem[] {
  const body = markdown.replace(/^#[^\n]*\n+(?:\*\*Summary:\*\*[^\n]*\n+)?/, "");
  const anchorRe =
    /(\d+[KM]?\+)\s+https:\/\/trends\.google\.com\/trending\/rss\?geo=[^\s]+\s+([A-Z][a-z]{2},\s+\d{1,2}\s+[A-Z][a-z]{2}\s+\d{4}\s+[\d:]+\s+[+-]\d{4})/g;
  const matches = [...body.matchAll(anchorRe)];

  return matches.map((m, idx) => {
    const startIdx = idx === 0 ? 0 : (matches[idx - 1].index ?? 0) + matches[idx - 1][0].length;
    const endIdx = m.index ?? body.length;
    const prefix = body.slice(startIdx, endIdx);
    const title = prefix
      .replace(/.*https?:\/\/\S+\s+/s, "")
      .replace(/^(?:[A-Z0-9][\w.&'-]*\s+){1,5}?(?=[a-z]|\d+[a-z])/, "")
      .trim();

    const tailStart = (m.index ?? 0) + m[0].length;
    const tailEnd = idx + 1 < matches.length ? (matches[idx + 1].index ?? body.length) : body.length;
    const tail = body.slice(tailStart, tailEnd);
    const newsUrls = (tail.match(/https?:\/\/\S+/g) ?? []).filter((u) => !u.includes("encrypted-tbn"));

    return {
      title,
      traffic: m[1],
      pubDate: m[2],
      newsUrls,
    };
  });
}

export function parseTrendingRss(input: string): RssItem[] {
  if (!input.trim()) {
    return [];
  }
  if (/<item>/i.test(input)) {
    return parseXmlRss(input);
  }
  return parseMarkdownRss(input);
}
