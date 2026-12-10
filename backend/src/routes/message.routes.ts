import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { Router } from "express";
import { prisma } from "../prisma";
import {
  generateAlexResponse,
  generateAlexResponseWithLifeEvent,
} from "../services/ai.service";
import { createLifeEvent } from "../services/story.service";
import {
  createMoodRepositoryForTransaction,
  updateMood,
} from "../services/mood.service";
import { getLatestNews } from "../services/news.service";
import {
  adaptPreferencesFromFeedback,
  getUserPreferences,
} from "../services/preference.service";
import { saveMemories } from "../services/memory.service";
import { parseMessageRequest } from "../validation";
import { getHttpStatus, HttpError } from "../errors";

export type MessageRouteServices = {
  generateAlexResponse: typeof generateAlexResponse;
  generateAlexResponseWithLifeEvent?: typeof generateAlexResponseWithLifeEvent;
  createLifeEvent?: typeof createLifeEvent;
  getLatestNews: typeof getLatestNews;
  applyMessageEffects?: (
    operationId: string,
    leaseVersion: number,
    userId: string,
    characterId: string,
    content: string,
  ) => Promise<void>;
};

const OPERATION_LEASE_MS = 90_000;

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

async function getOrCreateOperation(
  idempotencyKeyHash: string,
  requestHash: string,
  conversationId: string,
  content: string,
) {
  try {
    return await prisma.$transaction(async (transaction) => {
      const operation = await transaction.messageOperation.create({
        data: {
          idempotencyKey: idempotencyKeyHash,
          requestHash,
          conversationId,
        },
      });

      await transaction.message.create({
        data: {
          conversationId,
          operationId: operation.id,
          role: "USER",
          content,
        },
      });

      return operation;
    });
  } catch (error) {
    if (getHttpStatus(error) !== 409) {
      throw error;
    }

    const operation = await prisma.messageOperation.findUnique({
      where: { idempotencyKey: idempotencyKeyHash },
    });
    if (!operation) {
      throw error;
    }

    if (operation.requestHash !== requestHash) {
      throw new HttpError(409, "Idempotency-Key is already used");
    }

    return operation;
  }
}

async function claimOperation(operationId: string) {
  const now = new Date();
  const claim = await prisma.messageOperation.updateMany({
    where: {
      id: operationId,
      OR: [
        { status: "PENDING" },
        { status: "FAILED" },
        { status: "PROCESSING", leaseExpiresAt: null },
        { status: "PROCESSING", leaseExpiresAt: { lte: now } },
      ],
    },
    data: {
      status: "PROCESSING",
      leaseExpiresAt: new Date(now.getTime() + OPERATION_LEASE_MS),
      leaseVersion: { increment: 1 },
    },
  });
  const operation = await prisma.messageOperation.findUnique({
    where: { id: operationId },
  });

  if (!operation) {
    throw new Error("Message operation disappeared");
  }

  return { operation, claimed: claim.count === 1 };
}

async function applyMessageEffectsOnce(
  operationId: string,
  leaseVersion: number,
  userId: string,
  characterId: string,
  content: string,
  applyEffects?: MessageRouteServices["applyMessageEffects"],
) {
  await prisma.$transaction(async (transaction) => {
    const ownsLease = await transaction.messageOperation.updateMany({
      where: {
        id: operationId,
        status: "PROCESSING",
        leaseVersion,
      },
      data: {
        leaseExpiresAt: new Date(Date.now() + OPERATION_LEASE_MS),
      },
    });
    if (ownsLease.count !== 1) {
      throw new HttpError(409, "Message operation lease was lost");
    }

    const operation = await transaction.messageOperation.findUnique({
      where: { id: operationId },
    });
    if (!operation) {
      throw new Error("Message operation disappeared");
    }
    if (operation.effectsAppliedAt) {
      return;
    }

    if (applyEffects) {
      await applyEffects(
        operationId,
        leaseVersion,
        userId,
        characterId,
        content,
      );
    } else {
      await updateMood(
        characterId,
        content,
        createMoodRepositoryForTransaction(transaction),
      );
      await saveMemories(userId, characterId, content, transaction);
      await adaptPreferencesFromFeedback(userId, content, transaction);
    }

    await transaction.messageOperation.update({
      where: { id: operationId },
      data: { effectsAppliedAt: new Date() },
    });
  });
}

async function renewOperationLease(
  operationId: string,
  leaseVersion: number,
) {
  const result = await prisma.messageOperation.updateMany({
    where: {
      id: operationId,
      status: "PROCESSING",
      leaseVersion,
    },
    data: {
      leaseExpiresAt: new Date(Date.now() + OPERATION_LEASE_MS),
    },
  });
  if (result.count !== 1) {
    throw new HttpError(409, "Message operation lease was lost");
  }
}

async function completeOperation(
  operationId: string,
  leaseVersion: number,
  conversationId: string,
  response: string,
) {
  return prisma.$transaction(async (transaction) => {
    const ownsLease = await transaction.messageOperation.updateMany({
      where: {
        id: operationId,
        status: "PROCESSING",
        leaseVersion,
      },
      data: {
        leaseExpiresAt: new Date(Date.now() + OPERATION_LEASE_MS),
      },
    });
    if (ownsLease.count !== 1) {
      throw new HttpError(409, "Message operation lease was lost");
    }

    const characterMessage = await transaction.message.create({
      data: {
        conversationId,
        operationId,
        role: "CHARACTER",
        content: response,
      },
    });
    await transaction.messageOperation.update({
      where: { id: operationId },
      data: {
        status: "COMPLETED",
        leaseExpiresAt: null,
      },
    });

    return characterMessage;
  });
}

async function markOperationFailed(
  operationId: string,
  leaseVersion: number,
) {
  await prisma.messageOperation.updateMany({
    where: {
      id: operationId,
      status: "PROCESSING",
      leaseVersion,
    },
    data: {
      status: "FAILED",
      leaseExpiresAt: null,
    },
  });
}

async function getOperationMessages(operationId: string) {
  const [userMessage, characterMessage] = await Promise.all([
    prisma.message.findFirst({
      where: { operationId, role: "USER" },
    }),
    prisma.message.findFirst({
      where: { operationId, role: "CHARACTER" },
    }),
  ]);
  if (!userMessage || !characterMessage) {
    throw new Error("Completed message operation has no saved result");
  }
  return { userMessage, characterMessage };
}

async function measure<T>(
  phase: string,
  operation: () => Promise<T>,
): Promise<T> {
  const startTime = performance.now();

  try {
    return await operation();
  } finally {
    console.info(
      `Message ${phase} completed in ${Math.round(performance.now() - startTime)}ms`,
    );
  }
}

export function createMessageRouter(
  services: MessageRouteServices = {
    generateAlexResponse,
    generateAlexResponseWithLifeEvent,
    createLifeEvent,
    getLatestNews,
  },
) {
  const router = Router();

  router.post("/", async (req, res) => {
    const startTime = performance.now();
    let outcome = "error";
    let activeLease: { operationId: string; leaseVersion: number } | undefined;

    try {
      const request = parseMessageRequest(req.body);

      if (!request) {
        outcome = "invalid_request";
        return res.status(400).json({
          message: "A valid conversationId and non-empty content are required",
        });
      }

      const { conversationId, content } = request;
      const rawIdempotencyKey = req.get("Idempotency-Key");
      const idempotencyKey = rawIdempotencyKey?.trim();
      if (
        rawIdempotencyKey !== undefined &&
        (!idempotencyKey || idempotencyKey.length > 255)
      ) {
        outcome = "invalid_request";
        return res.status(400).json({
          message: "Idempotency-Key must contain 1–255 characters",
        });
      }

      const conversation = await measure("conversation lookup", () =>
        prisma.conversation.findUnique({
          where: { id: conversationId },
        }),
      );

      if (!conversation) {
        outcome = "not_found";
        return res.status(404).json({
          message: "Conversation not found",
        });
      }

      let userMessage;
      if (idempotencyKey) {
        const keyHash = hash(idempotencyKey);
        const requestHash = hash(JSON.stringify([conversationId, content]));
        let operation = await getOrCreateOperation(
          keyHash,
          requestHash,
          conversationId,
          content,
        );

        if (operation.status !== "COMPLETED") {
          const claim = await claimOperation(operation.id);
          operation = claim.operation;
          if (operation.status === "COMPLETED") {
            outcome = "success";
            return res.status(200).json(
              await getOperationMessages(operation.id),
            );
          }
          if (!claim.claimed) {
            outcome = "in_progress";
            res.set("Retry-After", "2");
            return res.status(202).json({
              status: "processing",
              message:
                "The operation is still processing. Retry with the same Idempotency-Key.",
            });
          }
          activeLease = {
            operationId: operation.id,
            leaseVersion: operation.leaseVersion,
          };
        } else {
          outcome = "success";
          return res.status(200).json(
            await getOperationMessages(operation.id),
          );
        }

        userMessage = await prisma.message.findFirst({
          where: { operationId: operation.id, role: "USER" },
        });
        if (!userMessage) {
          throw new Error("Message operation has no saved user message");
        }

        await measure("message effects", () =>
          applyMessageEffectsOnce(
            operation.id,
            operation.leaseVersion,
            conversation.userId,
            conversation.characterId,
            content,
            services.applyMessageEffects,
          ),
        );
      } else {
        userMessage = await measure("user message save", () =>
          prisma.message.create({
            data: {
              conversationId,
              role: "USER",
              content,
            },
          }),
        );

        await measure("mood update", () =>
          updateMood(conversation.characterId, content),
        );

        await measure("memory save", () =>
          saveMemories(
            conversation.userId,
            conversation.characterId,
            content,
          ),
        );
      }

      const messages = await measure("history lookup", () =>
        prisma.message.findMany({
          where: { conversationId },
          orderBy: { createdAt: "desc" },
          take: 20,
        }),
      );

      const history = messages
        .filter((message) => message.role !== "SYSTEM")
        .reverse()
        .map((message) => ({
          role:
            message.role === "USER" ? ("user" as const) : ("model" as const),
          content: message.content,
        }));

      const memories = await measure("memory lookup", () =>
        prisma.memory.findMany({
          where: {
            userId: conversation.userId,
            characterId: conversation.characterId,
          },
          orderBy: {
            importance: "desc",
          },
          take: 30,
        }),
      );

      const memoryContext = memories.map((memory) => memory.content);

      const character = await measure("character state lookup", () =>
        prisma.character.findUnique({
          where: { id: conversation.characterId },
          include: {
            friends: true,
            lifeEvents: {
              orderBy: { eventDate: "desc" },
            },
          },
        }),
      );

      if (!character) {
        throw new HttpError(404, "Character not found");
      }

      const news = await measure("news lookup", async () => {
        try {
          return await services.getLatestNews();
        } catch (error) {
          console.error("Could not fetch news:", error);
          return [];
        }
      });

      if (!idempotencyKey) {
        await measure("preference adaptation", () =>
          adaptPreferencesFromFeedback(conversation.userId, content),
        );
      }

      const preferences = await measure("preferences lookup", () =>
        getUserPreferences(conversation.userId),
      );

      const characterContext = {
        mood: character.currentMood,
        energy: character.energy,
        friends: character.friends,
        lifeEvents: character.lifeEvents,
        news,
        preferences: {
          initiativeLevel: preferences.initiativeLevel,
          humorLevel: preferences.humorLevel,
          preferredTopics: preferences.preferredTopics,
        },
      };
      if (activeLease) {
        await renewOperationLease(
          activeLease.operationId,
          activeLease.leaseVersion,
        );
      }
      const generated = await measure("Gemini call", async () =>
        services.generateAlexResponseWithLifeEvent
          ? services.generateAlexResponseWithLifeEvent(
              history,
              memoryContext,
              characterContext,
            )
          : {
              response: await services.generateAlexResponse(
                history,
                memoryContext,
                characterContext,
              ),
              lifeEvent: null,
            },
      );
      const aiResponse = generated.response;

      if (!aiResponse?.trim()) {
        throw new HttpError(503, "AI service temporarily unavailable");
      }

      if (activeLease) {
        await renewOperationLease(
          activeLease.operationId,
          activeLease.leaseVersion,
        );
      }

      const saveLifeEvent = services.createLifeEvent;
      const lifeEvent = generated.lifeEvent;
      let characterMessage;
      const completedLease = activeLease;
      if (completedLease) {
        if (lifeEvent?.consistency === "consistent" && saveLifeEvent) {
          await measure("life event save", () =>
            saveLifeEvent(
              conversation.characterId,
              lifeEvent.title,
              lifeEvent.description,
              lifeEvent,
            ),
          );
        }
        characterMessage = await measure("character message save", () =>
          completeOperation(
            completedLease.operationId,
            completedLease.leaseVersion,
            conversationId,
            aiResponse.trim(),
          ),
        );
      } else {
        characterMessage = await measure("character message save", () =>
          prisma.message.create({
            data: {
              conversationId,
              role: "CHARACTER",
              content: aiResponse.trim(),
            },
          }),
        );
        if (lifeEvent?.consistency === "consistent" && saveLifeEvent) {
          await measure("life event save", () =>
            saveLifeEvent(
              conversation.characterId,
              lifeEvent.title,
              lifeEvent.description,
              lifeEvent,
            ),
          );
        }
      }

      outcome = "success";

      return res.status(201).json({
        userMessage,
        characterMessage,
      });
    } catch (error) {
      console.error("Message error:", error);
      if (activeLease) {
        try {
          await markOperationFailed(
            activeLease.operationId,
            activeLease.leaseVersion,
          );
        } catch (operationError) {
          console.error(
            "Could not update message operation status:",
            operationError instanceof Error ? operationError.name : "Unknown error",
          );
        }
      }

      const status = getHttpStatus(error);

      return res.status(status).json({
        message:
          status === 503
            ? "AI service temporarily unavailable"
            : status === 404
              ? "Conversation or character not found"
              : status === 409
                ? "Request conflicts with an existing message operation"
                : "Could not process message",
      });
    } finally {
      console.info(
        `Message request ${outcome} in ${Math.round(performance.now() - startTime)}ms`,
      );
    }
  });

  return router;
}

export default createMessageRouter();
