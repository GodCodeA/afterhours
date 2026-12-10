import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prisma } from "../prisma";
import {
  generateInitiativeMessage,
  type InitiativeServices,
} from "../services/initiative.service";
import { stubMethod } from "./test-helpers";

const userId = "e8d26c36-2e6d-4026-8d41-64d650bdb470";
const characterId = "ca27f443-1b1f-48b7-9e7a-ec9c2a969d40";
const conversationId = "81a98c22-54a3-4f34-9965-d45e873d32b5";

function stubInitiativeDatabase(
  messages: { role: string; content: string }[],
  generatedContent = "Новая тема",
) {
  let createdMessageCount = 0;
  const restores = [
    stubMethod(prisma.conversation, "findUnique", async () => ({
      id: conversationId,
      userId,
      characterId,
      messages,
      character: {
        id: characterId,
        currentMood: "CALM",
        energy: 70,
        friends: [],
        lifeEvents: [],
      },
    })),
    stubMethod(prisma.userPreference, "findUnique", async () => ({
      initiativeLevel: 8,
      humorLevel: 4,
      preferredTopics: ["music"],
    })),
    stubMethod(prisma.memory, "findMany", async () => []),
    stubMethod(prisma.message, "create", async (...args) => {
      createdMessageCount += 1;
      const request = args[0] as { data: { content?: string } };
      return {
        id: "initiative-message-id",
        conversationId,
        role: "CHARACTER",
        content: request.data.content ?? generatedContent,
        createdAt: new Date(),
      };
    }),
  ];

  return {
    get createdMessageCount() {
      return createdMessageCount;
    },
    restore: () => restores.reverse().forEach((restore) => restore()),
  };
}

describe("generateInitiativeMessage", () => {
  it("uses conversation context without saving an ordinary conversational opener as an event", async () => {
    const database = stubInitiativeDatabase([
      { role: "USER", content: "Привет" },
    ]);
    let receivedInitiativeLevel = 0;
    let lifeEventSaveCount = 0;
    const services: InitiativeServices = {
      generateAlexResponse: async (_history, _memories, characterState) => {
        receivedInitiativeLevel =
          characterState?.preferences.initiativeLevel ?? 0;
        return "Новая тема";
      },
      getLatestNews: async () => [
        {
          title: "News",
          description: "Latest update",
          link: "https://www.nhk.or.jp/news",
          publishedAt: null,
          source: "NHK",
        },
      ],
      createLifeEvent: async () => {
        lifeEventSaveCount += 1;
        return null;
      },
    };

    try {
      const message = await generateInitiativeMessage(conversationId, services);

      assert.equal(message?.role, "CHARACTER");
      assert.equal(receivedInitiativeLevel, 8);
      assert.equal(lifeEventSaveCount, 0);
    } finally {
      database.restore();
    }
  });

  it("does not save a response that duplicates recent character history", async () => {
    const database = stubInitiativeDatabase([
      { role: "CHARACTER", content: "Повтор" },
    ]);
    const services: InitiativeServices = {
      generateAlexResponse: async () => "  Повтор  ",
      getLatestNews: async () => [],
      createLifeEvent: async () => {
        throw new Error("Life event should not be saved for a duplicate");
      },
    };

    try {
      await assert.rejects(
        generateInitiativeMessage(conversationId, services),
        { statusCode: 409 },
      );
      assert.equal(database.createdMessageCount, 0);
    } finally {
      database.restore();
    }
  });

});
