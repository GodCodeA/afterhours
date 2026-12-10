import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractMemories } from "../services/memory.service";

describe("extractMemories", () => {
  it("extracts clear name and preference statements without trailing sentences", () => {
    assert.deepEqual(
      extractMemories("Меня зовут Аигерим. Я люблю шахматы! Потом поговорим."),
      [
        {
          content: "Имя пользователя: Аигерим",
          category: "PERSONAL",
          importance: 5,
          label: "Имя пользователя",
        },
        {
          content: "Предпочтение пользователя: шахматы",
          category: "PREFERENCE",
          importance: 3,
          label: "Предпочтение пользователя",
        },
      ],
    );
  });

  it("does not turn a negated preference into a positive memory", () => {
    assert.deepEqual(extractMemories("Мне не нравится шахматы."), []);
  });

  it("removes repeated facts from a single message", () => {
    assert.equal(
      extractMemories("Я люблю музыку. Я люблю музыку.").length,
      1,
    );
  });
});
