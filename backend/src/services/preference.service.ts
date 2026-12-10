import { prisma } from "../prisma";
import type { Prisma } from "../../generated/prisma/client";

type PreferenceDatabase = Pick<Prisma.TransactionClient, "userPreference">;

type PreferenceValues = {
  initiativeLevel: number;
  humorLevel: number;
  preferredTopics: string[];
};

export function adaptPreferenceValues(
  preferences: PreferenceValues,
  message: string,
): PreferenceValues {
  const text = message.toLowerCase();
  let humorLevel = preferences.humorLevel;
  let initiativeLevel = preferences.initiativeLevel;
  const preferredTopics = [...preferences.preferredTopics];

  if (/не шути|меньше шут|будь серьезнее|без шуток/.test(text)) {
    humorLevel -= 2;
  } else if (/шути чаще|больше шут|нравится твой юмор/.test(text)) {
    humorLevel += 2;
  }

  if (
    /меньше вопросов|не задавай столько вопросов|будь менее инициативн/.test(
      text,
    )
  ) {
    initiativeLevel -= 2;
  } else if (
    /задавай больше вопросов|чаще начинай разговор|будь инициативнее/.test(text)
  ) {
    initiativeLevel += 2;
  }

  const topicMatch = text.match(
    /(?:давай чаще говорить о|хочу больше говорить о|мне интересна тема)\s+(.+?)(?=\s+и\s+(?:шути|не шути|задавай|не задавай|будь)|$)/i,
  );

  if (topicMatch?.[1]) {
    const topic = topicMatch[1].trim().replace(/[.!?]+$/, "");

    if (
      topic.length > 1 &&
      topic.length < 50 &&
      !preferredTopics.some(
        (item) => item.toLowerCase() === topic.toLowerCase(),
      )
    ) {
      preferredTopics.push(topic);
    }
  }

  return {
    humorLevel: Math.max(1, Math.min(10, humorLevel)),
    initiativeLevel: Math.max(0, Math.min(10, initiativeLevel)),
    preferredTopics,
  };
}

export async function getUserPreferences(
  userId: string,
  database: PreferenceDatabase = prisma,
) {
  let preferences = await database.userPreference.findUnique({
    where: { userId },
  });

  if (!preferences) {
    preferences = await database.userPreference.create({
      data: { userId },
    });
  }

  return preferences;
}

export async function updateUserPreferences(
  userId: string,
  data: {
    initiativeLevel?: number;
    humorLevel?: number;
    preferredTopics?: string[];
  },
  database: PreferenceDatabase = prisma,
) {
  return database.userPreference.upsert({
    where: { userId },
    create: {
      userId,
      ...data,
    },
    update: data,
  });
}

export async function resetUserPreferences(userId: string) {
  return prisma.userPreference.upsert({
    where: { userId },
    create: { userId },
    update: {
      initiativeLevel: 5,
      humorLevel: 5,
      preferredTopics: [],
    },
  });
}

export async function adaptPreferencesFromFeedback(
  userId: string,
  message: string,
  database: PreferenceDatabase = prisma,
) {
  const preferences = await getUserPreferences(userId, database);
  const updatedPreferences = adaptPreferenceValues(preferences, message);

  return updateUserPreferences(userId, updatedPreferences, database);
}
