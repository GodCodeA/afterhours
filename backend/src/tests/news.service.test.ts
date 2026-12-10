import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Parser from "rss-parser";
import { normalizeNewsItems } from "../services/news.service";

describe("normalizeNewsItems", () => {
  it("extracts the article link from an NHK RSS item", async () => {
    const feed = await new Parser().parseString(`
      <rss version="2.0">
        <channel>
          <title>NHK</title>
          <item>
            <title>Article</title>
            <link>https://news.web.nhk/newsweb/na/article-1</link>
          </item>
        </channel>
      </rss>
    `);

    assert.equal(
      normalizeNewsItems(feed.items)[0]?.link,
      "https://news.web.nhk/newsweb/na/article-1",
    );
  });

  it("normalizes NHK feed fields and returns at most ten articles", () => {
    const items = Array.from({ length: 11 }, (_, index) => ({
      title: `Article ${index}`,
      contentSnippet: `Description ${index}`,
      link: `https://news.web.nhk/newsweb/na/article-${index}`,
      isoDate: "2026-12-09T12:00:00.000Z",
    }));

    const normalized = normalizeNewsItems(items);

    assert.equal(normalized.length, 10);
    assert.deepEqual(normalized[0], {
      title: "Article 0",
      description: "Description 0",
      link: "https://news.web.nhk/newsweb/na/article-0",
      publishedAt: "2026-12-09T12:00:00.000Z",
      source: "NHK",
    });
  });

  it("provides safe defaults for missing RSS fields", () => {
    assert.deepEqual(normalizeNewsItems([{}]), [
      {
        title: "Untitled",
        description: "",
        link: "",
        publishedAt: null,
        source: "NHK",
      },
    ]);
  });

  it("rejects non-NHK links and invalid publication dates", () => {
    assert.deepEqual(
      normalizeNewsItems([
        {
          title: "  Article  ",
          content: "<p>Brief&nbsp;story &amp; details</p>",
          link: "http://example.com/article",
          isoDate: "not-a-date",
        },
      ]),
      [
        {
          title: "Article",
          description: "Brief story & details",
          link: "",
          publishedAt: null,
          source: "NHK",
        },
      ],
    );
  });
});
