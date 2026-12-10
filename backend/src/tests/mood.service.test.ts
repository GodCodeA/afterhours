import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzeMood,
  updateMood,
  type MoodRepository,
} from "../services/mood.service";

type Mood = "HAPPY" | "EXCITED" | "CALM" | "SAD" | "ANGRY" | "TIRED" | "ANXIOUS";

const moodExamples: {
  message: string;
  mood: Exclude<Mood, "CALM">;
  energyChange: number;
}[] = [
  { message: "Я сегодня счастлива.", mood: "HAPPY", energyChange: 10 },
  { message: "I'm happy with the result.", mood: "HAPPY", energyChange: 10 },
  { message: "Мне очень грустно.", mood: "SAD", energyChange: -10 },
  { message: "I feel sad today.", mood: "SAD", energyChange: -10 },
  { message: "Я злюсь из-за этого.", mood: "ANGRY", energyChange: 5 },
  { message: "I am angry about it.", mood: "ANGRY", energyChange: 5 },
  { message: "Я устала после работы.", mood: "TIRED", energyChange: -15 },
  { message: "I'm tired after work.", mood: "TIRED", energyChange: -15 },
  { message: "Я волнуюсь перед встречей.", mood: "ANXIOUS", energyChange: -5 },
  { message: "I'm anxious about the meeting.", mood: "ANXIOUS", energyChange: -5 },
  { message: "Я в восторге от поездки.", mood: "EXCITED", energyChange: 10 },
  { message: "I'm excited about the trip.", mood: "EXCITED", energyChange: 10 },
];

describe("analyzeMood", () => {
  for (const example of moodExamples) {
    it(`detects ${example.mood} in "${example.message}"`, () => {
      const result = analyzeMood(example.message);

      assert.equal(result?.mood, example.mood);
      assert.equal(result?.energyChange, example.energyChange);
    });
  }

  it("recognizes standalone emotional states in both languages", () => {
    const standaloneExamples: [string, Exclude<Mood, "CALM">][] = [
      ["радостно", "HAPPY"],
      ["happy", "HAPPY"],
      ["грустно", "SAD"],
      ["sad", "SAD"],
      ["злюсь", "ANGRY"],
      ["angry", "ANGRY"],
      ["устал", "TIRED"],
      ["tired", "TIRED"],
      ["тревожно", "ANXIOUS"],
      ["anxious", "ANXIOUS"],
      ["в восторге", "EXCITED"],
      ["excited", "EXCITED"],
    ];

    for (const [message, mood] of standaloneExamples) {
      assert.equal(analyzeMood(message)?.mood, mood, message);
    }
  });

  it("does not detect an emotion when its expression is negated", () => {
    const negatedMessages = [
      "Я не устал.",
      "Мне не грустно.",
      "Я не злюсь.",
      "Я не волнуюсь.",
      "Я не в восторге.",
      "Я не счастлив.",
      "I'm not happy.",
      "I'm not sad.",
      "I'm not angry.",
      "I'm not tired.",
      "I'm not anxious.",
      "I'm not excited.",
      "I don't feel tired.",
      "Не я устал.",
      "Not I am happy.",
    ];

    for (const message of negatedMessages) {
      assert.equal(analyzeMood(message), null, message);
    }
  });

  it("does not match emotional fragments inside words or neutral mentions", () => {
    const neutralMessages = [
      "Я радикально поменял подход.",
      "The word happy appears in the article.",
      "The article is sad.",
      "Этот факт интересный.",
      "I found the book interesting.",
      "Мне интересно, как это работает.",
      "I'm curious about the result.",
      "Сегодня всё получилось.",
      "Привет, как дела?",
    ];

    for (const message of neutralMessages) {
      assert.equal(analyzeMood(message), null, message);
    }
  });

  it("does not choose between contradictory emotional signals", () => {
    const contradictoryMessages = [
      "Я счастлив, но мне грустно.",
      "I am happy but I feel sad.",
      "I feel happy but tired.",
      "Я рад, но устал.",
    ];

    for (const message of contradictoryMessages) {
      assert.equal(analyzeMood(message), null, message);
    }
  });

  it("keeps a clear positive signal when the opposing emotion is negated", () => {
    assert.equal(
      analyzeMood("I'm not happy, but I'm excited.")?.mood,
      "EXCITED",
    );
  });

  it("maps a standalone celebratory interjection to HAPPY", () => {
    assert.equal(analyzeMood("Ура!")?.mood, "HAPPY");
  });

  it("ignores messages without a recognized mood signal", () => {
    assert.equal(analyzeMood("Привет, как дела?"), null);
    assert.equal(analyzeMood("This is an interesting article."), null);
  });

  it("persists the changed Character and resulting MoodLog values", async () => {
    const character = {
      id: "e8d26c36-2e6d-4026-8d41-64d650bdb470",
      currentMood: "EXCITED" as Mood,
      energy: 95,
    };
    const moodLogs: {
      characterId: string;
      mood: Mood;
      energy: number;
      reason: string;
    }[] = [];
    const characterUpdates: { currentMood: Mood; energy: number }[] = [];
    const store = {
      findCharacter: async () => character,
      updateCharacter: async (
        _characterId: string,
        data: { currentMood: Mood; energy: number },
      ) => {
        characterUpdates.push(data);
        return {
          ...character,
          ...data,
        };
      },
      createMoodLog: async (data: {
        characterId: string;
        mood: Mood;
        energy: number;
        reason: string;
      }) => {
        moodLogs.push(data);
      },
    };
    const repository: MoodRepository = {
      transaction: async (operation) => operation(store),
    };

    const updated = await updateMood(
      character.id,
      "Я счастлива, всё получилось!",
      repository,
    );

    assert.equal(updated?.currentMood, "HAPPY");
    assert.equal(updated?.energy, 100);
    assert.deepEqual(characterUpdates, [{ currentMood: "HAPPY", energy: 100 }]);
    assert.equal(moodLogs.length, 1);
    assert.equal(moodLogs[0]?.characterId, character.id);
    assert.equal(moodLogs[0]?.mood, "HAPPY");
    assert.equal(moodLogs[0]?.energy, 100);
  });

  it("clamps energy at zero and records the clamped value", async () => {
    const character = {
      id: "e8d26c36-2e6d-4026-8d41-64d650bdb470",
      currentMood: "SAD" as Mood,
      energy: 5,
    };
    const moodLogs: { mood: Mood; energy: number }[] = [];
    const store = {
      findCharacter: async () => character,
      updateCharacter: async (
        _characterId: string,
        data: { currentMood: Mood; energy: number },
      ) => ({ ...character, ...data }),
      createMoodLog: async (data: {
        mood: Mood;
        energy: number;
      }) => {
        moodLogs.push(data);
      },
    };
    const repository: MoodRepository = {
      transaction: async (operation) => operation(store),
    };

    const updated = await updateMood(character.id, "Я устал.", repository);

    assert.equal(updated?.currentMood, "TIRED");
    assert.equal(updated?.energy, 0);
    assert.equal(moodLogs.length, 1);
    assert.equal(moodLogs[0]?.mood, "TIRED");
    assert.equal(moodLogs[0]?.energy, 0);
  });

  it("does not update or log an unchanged mood and clamped energy", async () => {
    const character = {
      id: "e8d26c36-2e6d-4026-8d41-64d650bdb470",
      currentMood: "HAPPY" as Mood,
      energy: 100,
    };
    let updateCount = 0;
    let moodLogCount = 0;
    const store = {
      findCharacter: async () => character,
      updateCharacter: async () => {
        updateCount += 1;
        return character;
      },
      createMoodLog: async () => {
        moodLogCount += 1;
      },
    };
    const repository: MoodRepository = {
      transaction: async (operation) => operation(store),
    };

    const updated = await updateMood(
      character.id,
      "Я счастлива, всё получилось!",
      repository,
    );

    assert.equal(updated, character);
    assert.equal(updateCount, 0);
    assert.equal(moodLogCount, 0);
  });
});
