import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { app } from "../app";
import { prisma } from "../prisma";
import { stubMethod, withApi } from "./test-helpers";

describe("API routes", () => {
  it("creates users and conversations and returns conversation history", async () => {
    const userId = "e8d26c36-2e6d-4026-8d41-64d650bdb470";
    const characterId = "ca27f443-1b1f-48b7-9e7a-ec9c2a969d40";
    const conversationId = "81a98c22-54a3-4f34-9965-d45e873d32b5";
    const user = {
      id: userId,
      email: "reader@example.com",
      createdAt: new Date().toISOString(),
    };
    const conversation = {
      id: conversationId,
      userId,
      characterId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const userMessage = {
      id: "39a52ef8-c595-4267-b1fa-15ca83b4668a",
      conversationId,
      role: "USER",
      content: "Hello",
      createdAt: new Date().toISOString(),
    };

    const restores = [
      stubMethod(prisma.user, "findUnique", async () => null),
      stubMethod(prisma.user, "create", async () => user),
      stubMethod(prisma.conversation, "create", async () => conversation),
      stubMethod(prisma.conversation, "findUnique", async () => ({
        ...conversation,
        messages: [userMessage],
      })),
    ];

    try {
      await withApi(app, async (baseUrl) => {
        const userResponse = await fetch(`${baseUrl}/api/users`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: " Reader@Example.com " }),
        });

        assert.equal(userResponse.status, 201);
        assert.equal((await userResponse.json()).email, "reader@example.com");

        const conversationResponse = await fetch(
          `${baseUrl}/api/conversations`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ userId, characterId }),
          },
        );

        assert.equal(conversationResponse.status, 201);
        assert.equal((await conversationResponse.json()).id, conversationId);

        const historyResponse = await fetch(
          `${baseUrl}/api/conversations/${conversationId}`,
        );

        assert.equal(historyResponse.status, 200);
        const history = await historyResponse.json();
        assert.equal(history.messages[0].content, "Hello");
      });
    } finally {
      restores.reverse().forEach((restore) => restore());
    }
  });

  it("returns 400 for malformed conversation IDs", async () => {
    await withApi(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/conversations/not-a-uuid`);
      assert.equal(response.status, 400);
    });
  });

  it("does not expose the retired image-generation endpoint", async () => {
    await withApi(app, async (baseUrl) => {
      const response = await fetch(
        `${baseUrl}/api/conversations/81a98c22-54a3-4f34-9965-d45e873d32b5/images`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ prompt: "A photo" }),
        },
      );

      assert.equal(response.status, 404);
    });
  });

  it("returns JSON 400 for malformed request bodies", async () => {
    await withApi(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/users`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{invalid",
      });

      assert.equal(response.status, 400);
      assert.deepEqual(await response.json(), {
        message: "Invalid request body",
      });
    });
  });
});
