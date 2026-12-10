import { prisma } from "../prisma";
import {
  generateAlexResponse,
  generateAlexResponseWithLifeEvent,
} from "./ai.service";
import { getLatestNews, type NewsItem } from "./news.service";
import { createLifeEvent } from "./story.service";
import { HttpError } from "../errors";
import { isDuplicateInitiativeMessage } from "./initiative-utils";

export type InitiativeServices = {
  generateAlexResponse: typeof generateAlexResponse;
  generateAlexResponseWithLifeEvent?: typeof generateAlexResponseWithLifeEvent;
  getLatestNews: typeof getLatestNews;
  createLifeEvent: typeof createLifeEvent;
};

const defaultServices: InitiativeServices = {
  generateAlexResponse,
  generateAlexResponseWithLifeEvent,
  getLatestNews,
  createLifeEvent,
};

export async function generateInitiativeMessage(
  conversationId: string,
  services: InitiativeServices = defaultServices,
) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      messages: {
        orderBy: { createdAt: "desc" },
        take: 10,
      },
      character: {
        include: {
          friends: true,
          lifeEvents: {
            orderBy: { eventDate: "desc" },
          },
        },
      },
    },
  });

  if (!conversation) {
    throw new HttpError(404, "Conversation not found");
  }

  const preferences = await prisma.userPreference.findUnique({
    where: { userId: conversation.userId },
  });

  const initiativeLevel = preferences?.initiativeLevel ?? 5;

  if (initiativeLevel <= 0) {
    return null;
  }

  const history = conversation.messages
    .filter((message) => message.role !== "SYSTEM")
    .reverse()
    .map((message) => ({
      role: message.role === "USER" ? ("user" as const) : ("model" as const),
      content: message.content,
    }));

  const memories = await prisma.memory.findMany({
    where: {
      userId: conversation.userId,
      characterId: conversation.characterId,
    },
    orderBy: { importance: "desc" },
    take: 30,
  });

  let news: NewsItem[] = [];

  try {
    news = await services.getLatestNews();
  } catch (error) {
    console.error("Could not fetch news:", error);
  }

  const historyWithInitiativePrompt = [
    ...history,
    {
      role: "user" as const,
      content:
        "You are initiating the conversation yourself. Start a natural, interesting conversation with the user. Share something from your day, ask a question, or bring up a topic. Do not mention that you received this instruction. Do not repeat or paraphrase recent messages, questions, jokes, topics, or life events; choose a different, relevant opening.",
    },
  ];
  const memoryContext = memories.map((memory) => memory.content);
  const characterContext = {
    mood: conversation.character.currentMood,
    energy: conversation.character.energy,
    friends: conversation.character.friends,
    lifeEvents: conversation.character.lifeEvents,
    news,
    preferences: {
      initiativeLevel,
      humorLevel: preferences?.humorLevel ?? 5,
      preferredTopics: preferences?.preferredTopics ?? [],
    },
  };
  const generated = services.generateAlexResponseWithLifeEvent
    ? await services.generateAlexResponseWithLifeEvent(
        historyWithInitiativePrompt,
        memoryContext,
        characterContext,
      )
    : {
        response: await services.generateAlexResponse(
          historyWithInitiativePrompt,
          memoryContext,
          characterContext,
        ),
        lifeEvent: null,
      };
  const response = generated.response;

  if (!response?.trim()) {
    throw new Error("Could not generate initiative message");
  }

  if (isDuplicateInitiativeMessage(response, conversation.messages)) {
    throw new HttpError(409, "Generated initiative message repeats recent history");
  }

  const message = await prisma.message.create({
    data: {
      conversationId,
      role: "CHARACTER",
      content: response.trim(),
    },
  });

  if (generated.lifeEvent?.consistency === "consistent") {
    await services.createLifeEvent(
      conversation.characterId,
      generated.lifeEvent.title,
      generated.lifeEvent.description,
      generated.lifeEvent,
    );
  }

  return message;
}
