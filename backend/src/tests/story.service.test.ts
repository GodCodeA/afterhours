import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prisma } from "../prisma";
import {
  calculateEnergyAfterEffect,
  createLifeEvent,
} from "../services/story.service";
import { stubMethod } from "./test-helpers";

const characterId = "ca27f443-1b1f-48b7-9e7a-ec9c2a969d40";

function stubStoryTransaction(previousEvents: { description: string }[] = []) {
  const savedEvents: Record<string, unknown>[] = [];
  const moodLogs: Record<string, unknown>[] = [];
  let character = {
    id: characterId,
    currentMood: "CALM",
    energy: 95,
  };

  const transaction = {
    lifeEvent: {
      findMany: async () => previousEvents,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        savedEvents.push(data);
        return {
          id: "life-event-id",
          characterId,
          ...data,
          createdAt: new Date(),
        };
      },
    },
    character: {
      findUnique: async () => character,
      update: async ({ data }: { data: Partial<typeof character> }) => {
        character = { ...character, ...data };
        return character;
      },
    },
    moodLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        moodLogs.push(data);
        return data;
      },
    },
  };

  const restore = stubMethod(prisma, "$transaction", async (...args) => {
    const callback = args[0];
    if (typeof callback !== "function") {
      throw new Error("Expected an interactive transaction");
    }

    return Reflect.apply(callback, undefined, [transaction]);
  });

  return {
    savedEvents,
    moodLogs,
    restore,
  };
}

describe("calculateEnergyAfterEffect", () => {
  it("applies energy effects within the 0–100 range", () => {
    assert.equal(calculateEnergyAfterEffect(80, 10), 90);
    assert.equal(calculateEnergyAfterEffect(5, -10), 0);
    assert.equal(calculateEnergyAfterEffect(95, 10), 100);
  });
});

describe("createLifeEvent", () => {
  it("saves a real event and applies mood and energy effects with one mood log", async () => {
    const database = stubStoryTransaction();

    try {
      const saved = await createLifeEvent(
        characterId,
        "A walk in Tokyo",
        "Alex took a walk after the rain.",
        {
          moodEffect: "HAPPY",
          energyEffect: 10,
          consistency: "consistent",
        },
      );

      assert.equal(saved?.moodEffect, "HAPPY");
      assert.equal(saved?.energyEffect, 10);
      assert.equal(database.savedEvents.length, 1);
      assert.equal(database.moodLogs.length, 1);
      assert.equal(database.moodLogs[0]?.mood, "HAPPY");
      assert.equal(database.moodLogs[0]?.energy, 100);
      assert.match(String(database.moodLogs[0]?.reason), /CALM -> HAPPY/);
    } finally {
      database.restore();
    }
  });

  it("keeps the legacy numeric argument as an energy-only effect", async () => {
    const database = stubStoryTransaction();

    try {
      const saved = await createLifeEvent(
        characterId,
        "A tiring walk",
        "Alex walked home in the rain.",
        -10,
      );

      assert.equal(saved?.moodEffect, null);
      assert.equal(saved?.energyEffect, -10);
      assert.equal(database.moodLogs[0]?.mood, "CALM");
      assert.equal(database.moodLogs[0]?.energy, 85);
    } finally {
      database.restore();
    }
  });

  it("does not save duplicate descriptions after normalization", async () => {
    const database = stubStoryTransaction([
      { description: "Alex took a walk after the rain." },
    ]);

    try {
      const saved = await createLifeEvent(
        characterId,
        "Another walk",
        "Alex took a walk after the rain!",
        {
          moodEffect: null,
          energyEffect: 0,
          consistency: "consistent",
        },
      );

      assert.equal(saved, null);
      assert.equal(database.savedEvents.length, 0);
    } finally {
      database.restore();
    }
  });

  it("does not save a candidate classified as conflicting", async () => {
    const database = stubStoryTransaction();

    try {
      const saved = await createLifeEvent(
        characterId,
        "A conflicting event",
        "Alex moved to Osaka.",
        {
          moodEffect: null,
          energyEffect: 0,
          consistency: "conflicting",
        },
      );

      assert.equal(saved, null);
      assert.equal(database.savedEvents.length, 0);
    } finally {
      database.restore();
    }
  });

  it("does not write a mood log when the event leaves character state unchanged", async () => {
    const database = stubStoryTransaction();

    try {
      await createLifeEvent(
        characterId,
        "A calm moment",
        "Alex sat quietly with tea.",
        {
          moodEffect: "CALM",
          energyEffect: 0,
          consistency: "consistent",
        },
      );

      assert.equal(database.savedEvents.length, 1);
      assert.equal(database.moodLogs.length, 0);
    } finally {
      database.restore();
    }
  });
});
