import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prisma } from "../prisma";
import { saveMemories } from "../services/memory.service";
import { stubMethod } from "./test-helpers";

describe("memory persistence", () => {
  it("reuses existing facts across conversations and replaces a corrected name", async () => {
    const storedMemories: {
      id: string;
      category: string;
      content: string;
      importance: number;
    }[] = [];
    let createCount = 0;
    let updateCount = 0;
    const restores = [
      stubMethod(prisma.memory, "findMany", async () => storedMemories),
      stubMethod(prisma.memory, "create", async () => {
        createCount += 1;
        const memory = {
          id: "memory-id",
          category: "PERSONAL",
          content: "Имя пользователя: Аигерим",
          importance: 5,
        };
        storedMemories.push(memory);
        return memory;
      }),
      stubMethod(prisma.memory, "update", async () => {
        updateCount += 1;
        const existing = storedMemories[0];

        if (!existing) {
          throw new Error("Expected an existing memory");
        }

        const corrected = {
          id: existing.id,
          category: existing.category,
          content: "Имя пользователя: Айгуль",
          importance: existing.importance,
        };
        storedMemories[0] = corrected;
        return corrected;
      }),
    ];

    try {
      await saveMemories("user-id", "character-id", "Меня зовут Аигерим");
      await saveMemories("user-id", "character-id", "Меня зовут Аигерим");
      await saveMemories("user-id", "character-id", "Меня зовут Айгуль");

      assert.equal(createCount, 1);
      assert.equal(updateCount, 1);
      assert.equal(storedMemories[0]?.content, "Имя пользователя: Айгуль");
    } finally {
      restores.reverse().forEach((restore) => restore());
    }
  });
});
