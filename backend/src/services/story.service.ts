import { prisma } from "../prisma";
import { MoodType } from "../../generated/prisma/enums";
import type { MoodType as Mood } from "../../generated/prisma/enums";

export type LifeEventConsistency = "consistent" | "duplicate" | "conflicting";

export type LifeEventCandidate = {
  title: string;
  description: string;
  moodEffect: Mood | null;
  energyEffect: number;
  consistency: LifeEventConsistency;
};

type LifeEventOptions = Omit<LifeEventCandidate, "title" | "description">;

export function calculateEnergyAfterEffect(
  currentEnergy: number,
  energyEffect: number,
): number {
  return Math.max(0, Math.min(100, currentEnergy + energyEffect));
}

export const calculateEnergyAfterMoodEffect = calculateEnergyAfterEffect;

function normalizeStory(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export async function createLifeEvent(
  characterId: string,
  title: string,
  description: string,
  options: LifeEventOptions | number = {
    moodEffect: null,
    energyEffect: 0,
    consistency: "consistent",
  },
) {
  const effects: LifeEventOptions =
    typeof options === "number"
      ? {
          moodEffect: null,
          energyEffect: options,
          consistency: "consistent",
        }
      : options;

  if (
    !title.trim() ||
    !description.trim() ||
    !Number.isInteger(effects.energyEffect) ||
    effects.energyEffect < -100 ||
    effects.energyEffect > 100
  ) {
    throw new Error("Invalid life event");
  }

  if (effects.consistency !== "consistent") {
    return null;
  }

  return prisma.$transaction(async (transaction) => {
    const previousEvents = await transaction.lifeEvent.findMany({
      where: { characterId },
      select: { description: true },
    });

    const normalizedDescription = normalizeStory(description);
    if (
      previousEvents.some(
        (event) => normalizeStory(event.description) === normalizedDescription,
      )
    ) {
      return null;
    }

    const character = await transaction.character.findUnique({
      where: { id: characterId },
    });

    if (!character) {
      throw new Error("Character not found");
    }

    const event = await transaction.lifeEvent.create({
      data: {
        characterId,
        title,
        description,
        moodEffect: effects.moodEffect,
        energyEffect: effects.energyEffect,
        eventDate: new Date(),
      },
    });

    const mood = effects.moodEffect ?? character.currentMood;
    const energy = calculateEnergyAfterEffect(
      character.energy,
      effects.energyEffect,
    );
    const moodChanged = mood !== character.currentMood;
    const energyChange = energy - character.energy;

    if (!moodChanged && energyChange === 0) {
      return event;
    }

    const updatedCharacter = await transaction.character.update({
      where: { id: characterId },
      data: {
        ...(moodChanged ? { currentMood: mood } : {}),
        ...(energyChange !== 0 ? { energy } : {}),
      },
    });

    await transaction.moodLog.create({
      data: {
        characterId,
        mood: updatedCharacter.currentMood,
        energy: updatedCharacter.energy,
        reason: `Life event "${title}" changed mood by ${
          moodChanged ? `${character.currentMood} -> ${mood}` : "no change"
        } and energy by ${energyChange}.`,
      },
    });

    return event;
  });
}

export async function getRecentStories(characterId: string) {
  return prisma.lifeEvent.findMany({
    where: { characterId },
    orderBy: { eventDate: "desc" },
    take: 10,
  });
}
