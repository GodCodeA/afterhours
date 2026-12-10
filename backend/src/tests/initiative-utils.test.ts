import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isDuplicateInitiativeMessage } from "../services/initiative-utils";

describe("isDuplicateInitiativeMessage", () => {
  it("detects repeated character text regardless of case and whitespace", () => {
    assert.equal(
      isDuplicateInitiativeMessage("Привет!  Как дела?", [
        { role: "CHARACTER", content: "привет! как дела?" },
      ]),
      true,
    );
  });

  it("does not mistake the user's own message for a duplicate", () => {
    assert.equal(
      isDuplicateInitiativeMessage("Привет!", [
        { role: "USER", content: "Привет!" },
      ]),
      false,
    );
  });
});
