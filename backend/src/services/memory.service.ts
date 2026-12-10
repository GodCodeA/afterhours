import { prisma } from "../prisma";
import type { Prisma } from "../../generated/prisma/client";

type MemoryDatabase = Pick<Prisma.TransactionClient, "memory">;

type ExtractedMemory = {
  content: string;
  category: "PERSONAL" | "PREFERENCE";
  importance: number;
  label: string;
};

export function extractMemories(message: string): ExtractedMemory[] {
  const memories: ExtractedMemory[] = [];

  const patterns = [
    {
      regex: /(?:меня зовут|моё имя|мое имя)\s+([\p{L}][\p{L}-]{1,39})/iu,
      category: "PERSONAL" as const,
      importance: 5,
      label: "Имя пользователя",
    },
    {
      regex: /(?:моё хобби|мое хобби)\s*(?:—|:|это)?\s*(.{2,100})/iu,
      category: "PREFERENCE" as const,
      importance: 4,
      label: "Хобби пользователя",
    },
    {
      regex:
        /(?:я люблю|мне нравится|мне нравятся|я предпочитаю)\s+(.{2,100})/iu,
      category: "PREFERENCE" as const,
      importance: 3,
      label: "Предпочтение пользователя",
    },
  ];

  for (const pattern of patterns) {
    for (const sentence of message.split(/[\n.!?]+/u)) {
      const match = sentence.match(pattern.regex);

      if (match?.[1]) {
        const value = match[1].trim();

        if (value.length > 1 && value.length < 150) {
          memories.push({
            content: `${pattern.label}: ${value}`,
            category: pattern.category,
            importance: pattern.importance,
            label: pattern.label,
          });
        }
      }
    }
  }

  return memories.filter(
    (memory, index) =>
      memories.findIndex(
        (candidate) =>
          candidate.category === memory.category &&
          candidate.content.toLocaleLowerCase("ru") ===
            memory.content.toLocaleLowerCase("ru"),
      ) === index,
  );
}

export async function saveMemories(
  userId: string,
  characterId: string,
  message: string,
  database: MemoryDatabase = prisma,
) {
  const memories = extractMemories(message);

  if (memories.length === 0) {
    return memories;
  }

  const existingMemories = await database.memory.findMany({
    where: {
      userId,
      characterId,
    },
  });

  for (const memory of memories) {
    const normalizedContent = memory.content.toLocaleLowerCase("ru");
    const exactMatch = existingMemories.find(
      (existing) =>
        existing.category === memory.category &&
        existing.content.toLocaleLowerCase("ru") === normalizedContent,
    );

    if (exactMatch) {
      continue;
    }

    const sameIdentity =
      memory.category === "PERSONAL"
        ? existingMemories.find(
            (existing) =>
              existing.category === memory.category &&
              existing.content.startsWith(`${memory.label}:`),
          )
        : undefined;

    if (sameIdentity) {
      const updatedMemory = await database.memory.update({
        where: { id: sameIdentity.id },
        data: {
          content: memory.content,
          importance: memory.importance,
        },
      });
      existingMemories.splice(
        existingMemories.indexOf(sameIdentity),
        1,
        updatedMemory,
      );
    } else {
      const createdMemory = await database.memory.create({
        data: {
          userId,
          characterId,
          content: memory.content,
          category: memory.category,
          importance: memory.importance,
        },
      });
      existingMemories.push(createdMemory);
    }
  }

  return memories;
}