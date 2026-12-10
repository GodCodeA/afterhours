import { Router } from "express";
import { getLatestNews } from "../services/news.service";

export function createNewsRouter(
  fetchNews: typeof getLatestNews = getLatestNews,
) {
  const newsRouter = Router();

  newsRouter.get("/", async (_req, res) => {
    try {
      const news = await fetchNews();

      return res.status(200).json({
        source: "NHK",
        count: news.length,
        news,
      });
    } catch (error) {
      console.error("News error:", error);

      return res.status(503).json({
        message: "News service temporarily unavailable",
      });
    }
  });

  return newsRouter;
}

export default createNewsRouter();