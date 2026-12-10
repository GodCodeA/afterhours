import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseGenerationResult,
  requestGeminiGeneration,
} from "../services/ai.service";

const description = "После занятий Алекс гуляла у реки и фотографировала";

function parseTitle(title?: unknown) {
  return parseGenerationResult(
    JSON.stringify({
      response: "Сегодня я гуляла у реки.",
      lifeEvent: {
        ...(title === undefined ? {} : { title }),
        description,
        moodEffect: null,
        energyEffect: 0,
        consistency: "consistent",
      },
    }),
  ).lifeEvent?.title;
}

describe("parseGenerationResult life event title", () => {
  it("keeps a concise title generated for the specific event", () => {
    assert.equal(
      parseTitle("Вечерняя прогулка у реки"),
      "Вечерняя прогулка у реки",
    );
  });

  it("falls back to the event description for empty, malformed, or overlong titles", () => {
    assert.equal(parseTitle("   "), description);
    assert.equal(parseTitle(42), description);
    assert.equal(parseTitle(), description);
    assert.equal(
      parseTitle("Вчера Алекс после занятий долго гуляла по берегу реки"),
      description,
    );
  });
});

describe("requestGeminiGeneration", () => {
  it("parses ordinary text responses", () => {
    assert.equal(
      parseGenerationResult(
        JSON.stringify({
          response: "Ой, сейчас без фото не получится.",
          lifeEvent: null,
        }),
      ).response,
      "Ой, сейчас без фото не получится.",
    );
  });

  it("maps empty and malformed Gemini responses to a generic 503", async () => {
    for (const text of [
      "",
      JSON.stringify({ response: "  ", lifeEvent: null }),
      "{",
    ]) {
      await assert.rejects(
        requestGeminiGeneration(async () => ({ text })),
        {
          statusCode: 503,
          message: "AI service temporarily unavailable",
        },
      );
    }
  });

  it("maps provider errors and timeouts to a generic 503 without leaking details", async () => {
    for (const providerError of [
      new Error("provider internal detail"),
      Object.assign(new Error("request timed out"), { name: "TimeoutError" }),
    ]) {
      await assert.rejects(
        requestGeminiGeneration(async () => {
          throw providerError;
        }),
        (error: unknown) =>
          error instanceof Error &&
          "statusCode" in error &&
          error.statusCode === 503 &&
          error.message === "AI service temporarily unavailable" &&
          !error.message.includes("provider internal detail"),
      );
    }
  });
});
