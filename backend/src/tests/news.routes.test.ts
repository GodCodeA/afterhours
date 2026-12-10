import assert from "node:assert/strict";
import express from "express";
import { describe, it } from "node:test";
import { createNewsRouter } from "../routes/news.routes";
import { withApi } from "./test-helpers";

const article = {
  title: "News",
  description: "Latest update",
  link: "https://www.nhk.or.jp/news",
  publishedAt: null,
  source: "NHK",
};

describe("news route", () => {
  it("returns NHK articles with a count", async () => {
    const testApp = express();
    testApp.use("/api/news", createNewsRouter(async () => [article]));

    await withApi(testApp, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/news`);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        source: "NHK",
        count: 1,
        news: [article],
      });
    });
  });

  it("returns articles with an empty link when the RSS item has no link", async () => {
    const newsWithoutLink = { ...article, link: "" };
    const testApp = express();
    testApp.use("/api/news", createNewsRouter(async () => [newsWithoutLink]));

    await withApi(testApp, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/news`);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        source: "NHK",
        count: 1,
        news: [newsWithoutLink],
      });
    });
  });

  it("returns 503 when the feed fails and there is no cached response", async () => {
    const testApp = express();
    testApp.use(
      "/api/news",
      createNewsRouter(async () => {
        throw new Error("RSS unavailable");
      }),
    );

    await withApi(testApp, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/news`);
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), {
        message: "News service temporarily unavailable",
      });
    });
  });
});
