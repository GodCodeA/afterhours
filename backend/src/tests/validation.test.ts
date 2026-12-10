import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isUuid,
  normalizeEmail,
  parseMessageRequest,
  parsePreferencePatch,
} from "../validation";

const validId = "e8d26c36-2e6d-4026-8d41-64d650bdb470";

describe("request validation", () => {
  it("accepts UUIDs and rejects malformed IDs", () => {
    assert.equal(isUuid(validId), true);
    assert.equal(isUuid("not-a-uuid"), false);
  });

  it("normalizes valid emails and rejects invalid values", () => {
    assert.equal(normalizeEmail("  User@Example.com "), "user@example.com");
    assert.equal(normalizeEmail("not-an-email"), null);
    assert.equal(normalizeEmail(42), null);
  });

  it("trims valid message content and rejects invalid bodies", () => {
    assert.deepEqual(
      parseMessageRequest({
        conversationId: validId,
        content: "  Hello  ",
      }),
      { conversationId: validId, content: "Hello" },
    );
    assert.equal(
      parseMessageRequest({ conversationId: validId, content: "  " }),
      null,
    );
    assert.equal(
      parseMessageRequest({ conversationId: "bad-id", content: "Hello" }),
      null,
    );
  });

  it("accepts partial preference updates and rejects empty, out-of-range, or unknown fields", () => {
    assert.deepEqual(
      parsePreferencePatch({
        initiativeLevel: 0,
        preferredTopics: ["  music "],
      }),
      { initiativeLevel: 0, preferredTopics: ["music"] },
    );
    assert.equal(parsePreferencePatch({}), null);
    assert.equal(parsePreferencePatch({ humorLevel: 11 }), null);
    assert.equal(parsePreferencePatch({ humorLevel: 0 }), null);
    assert.equal(parsePreferencePatch({ unexpected: true }), null);
  });
});
