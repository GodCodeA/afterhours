import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adaptPreferenceValues } from "../services/preference.service";

describe("adaptPreferenceValues", () => {
  it("adjusts initiative and humor from explicit feedback", () => {
    assert.deepEqual(
      adaptPreferenceValues(
        {
          initiativeLevel: 5,
          humorLevel: 5,
          preferredTopics: [],
        },
        "Не шути, задавай больше вопросов",
      ),
      {
        initiativeLevel: 7,
        humorLevel: 3,
        preferredTopics: [],
      },
    );
  });

  it("clamps levels and does not add a preferred topic twice", () => {
    assert.deepEqual(
      adaptPreferenceValues(
        {
          initiativeLevel: 1,
          humorLevel: 10,
          preferredTopics: ["Музыка"],
        },
        "Будь менее инициативной, больше шуток; давай чаще говорить о музыка",
      ),
      {
        initiativeLevel: 0,
        humorLevel: 10,
        preferredTopics: ["Музыка"],
      },
    );
  });

  it("preserves the disabled initiative level until the user asks for more initiative", () => {
    const disabled = adaptPreferenceValues(
      { initiativeLevel: 0, humorLevel: 5, preferredTopics: [] },
      "Привет",
    );
    const enabledByFeedback = adaptPreferenceValues(disabled, "Задавай больше вопросов");

    assert.equal(disabled.initiativeLevel, 0);
    assert.equal(enabledByFeedback.initiativeLevel, 2);
  });
});
