import Parser from "rss-parser";

const parser = new Parser({ timeout: 10000 });

const NEWS_FEED_URL = "https://www.nhk.or.jp/rss/news/cat0.xml";
const NEWS_CACHE_TTL_MS = 5 * 60 * 1000;

export type NewsItem = {
  title: string;
  description: string;
  link: string;
  publishedAt: string | null;
  source: string;
};

let cachedNews: { items: NewsItem[]; cachedAt: number } | null = null;

function getVerifiedNewsLink(link: string | undefined): string {
  if (!link) {
    return "";
  }

  try {
    const url = new URL(link);

    if (
      url.protocol !== "https:" ||
      !(
        url.hostname === "news.web.nhk" ||
        url.hostname === "nhk.or.jp" ||
        url.hostname.endsWith(".nhk.or.jp")
      )
    ) {
      return "";
    }

    return url.toString();
  } catch {
    return "";
  }
}

function cleanDescription(description: string): string {
  return description
    .replace(/<[^>]*>/gu, " ")
    .replace(/&nbsp;/giu, " ")
    .replace(/&amp;/giu, "&")
    .replace(/\s+/gu, " ")
    .trim();
}

export function normalizeNewsItems(items: Parser.Item[]): NewsItem[] {
  return items.slice(0, 10).map((item) => {
    const publishedAt =
      item.isoDate && !Number.isNaN(Date.parse(item.isoDate))
        ? new Date(item.isoDate).toISOString()
        : null;

    return {
      title: item.title?.trim() || "Untitled",
      description: cleanDescription(item.contentSnippet ?? item.content ?? ""),
      link: getVerifiedNewsLink(item.link),
      publishedAt,
      source: "NHK",
    };
  });
}

export async function getLatestNews(): Promise<NewsItem[]> {
  if (
    cachedNews &&
    Date.now() - cachedNews.cachedAt < NEWS_CACHE_TTL_MS
  ) {
    return [...cachedNews.items];
  }

  try {
    const feed = await parser.parseURL(NEWS_FEED_URL);
    const items = normalizeNewsItems(feed.items);
    cachedNews = { items, cachedAt: Date.now() };
    return [...items];
  } catch (error) {
    if (cachedNews) {
      console.warn("NHK feed failed; serving cached news:", error);
      return [...cachedNews.items];
    }

    throw error;
  }
}