import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { app } from "../app";
import { prisma } from "../prisma";
import { stubMethod, withApi } from "./test-helpers";

const userId = "e8d26c36-2e6d-4026-8d41-64d650bdb470";

describe("preference routes", () => {
  it("updates and resets preferences", async () => {
    const now = new Date();
    const defaultPreferences = {
      id: "preference-id",
      userId,
      initiativeLevel: 5,
      humorLevel: 5,
      preferredTopics: [],
      updatedAt: now,
    };
    const updatedPreferences = {
      ...defaultPreferences,
      initiativeLevel: 8,
      preferredTopics: ["music"],
    };
    const resetPreferences = defaultPreferences;
    let upsertCount = 0;
    const restores = [
      stubMethod(
        prisma.userPreference,
        "findUnique",
        async () => defaultPreferences,
      ),
      stubMethod(prisma.userPreference, "upsert", async () => {
        upsertCount += 1;
        return upsertCount === 1 ? updatedPreferences : resetPreferences;
      }),
    ];

    try {
      await withApi(app, async (baseUrl) => {
        const updateResponse = await fetch(
          `${baseUrl}/api/preferences/${userId}`,
          {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              initiativeLevel: 8,
              preferredTopics: [" music "],
            }),
          },
        );

        assert.equal(updateResponse.status, 200);
        assert.equal((await updateResponse.json()).initiativeLevel, 8);

        const resetResponse = await fetch(
          `${baseUrl}/api/preferences/${userId}/reset`,
          { method: "POST" },
        );

        assert.equal(resetResponse.status, 200);
        const reset = await resetResponse.json();
        assert.equal(reset.initiativeLevel, 5);
        assert.equal(reset.humorLevel, 5);
        assert.deepEqual(reset.preferredTopics, []);
      });

      assert.equal(upsertCount, 2);
    } finally {
      restores.reverse().forEach((restore) => restore());
    }
  });
});
