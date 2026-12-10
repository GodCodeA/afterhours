import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import express from "express";
import { describe, it } from "node:test";
import { prisma } from "../prisma";
import { HttpError } from "../errors";
import {
  createMessageRouter,
  type MessageRouteServices,
} from "../routes/message.routes";
import { stubMethod, withApi } from "./test-helpers";

const userId = "e8d26c36-2e6d-4026-8d41-64d650bdb470";
const characterId = "ca27f443-1b1f-48b7-9e7a-ec9c2a969d40";
const conversationId = "81a98c22-54a3-4f34-9965-d45e873d32b5";

function createTestApp(
  generateAlexResponse: MessageRouteServices["generateAlexResponse"],
  getLatestNews: MessageRouteServices["getLatestNews"],
  extraServices: Pick<
    MessageRouteServices,
    | "generateAlexResponseWithLifeEvent"
    | "createLifeEvent"
    | "applyMessageEffects"
  > = {},
) {
  const testApp = express();
  testApp.use(express.json());
  testApp.use(
    "/api/messages",
    createMessageRouter({ generateAlexResponse, getLatestNews, ...extraServices }),
  );
  return testApp;
}

type TestLifeEvent = {
  id: string;
  characterId: string;
  title: string;
  description: string;
  moodEffect: "EXCITED" | null;
  energyEffect: number;
  eventDate: Date;
  createdAt: Date;
};

function stubMessageDependencies(lifeEvents?: TestLifeEvent[]): {
  createdRoles: string[];
  restore: () => void;
} {
  const createdRoles: string[] = [];
  let createdCount = 0;
  const now = new Date();
  const userMessage = {
    id: "39a52ef8-c595-4267-b1fa-15ca83b4668a",
    conversationId,
    role: "USER",
    content: "Привет",
    createdAt: now,
  };
  const characterMessage = {
    id: "f294a383-a148-4b50-a593-3afc554799c1",
    conversationId,
    role: "CHARACTER",
    content: "Привет! Рада тебя слышать.",
    createdAt: now,
  };
  const character = {
    id: characterId,
    currentMood: "EXCITED",
    energy: 80,
    friends: [],
    lifeEvents: lifeEvents ?? [
      {
        id: "saved-life-event",
        characterId,
        title: "Evening walk",
        description: "Alex walked beside the river after class.",
        moodEffect: null,
        energyEffect: 0,
        eventDate: now,
        createdAt: now,
      } satisfies TestLifeEvent,
    ],
  };
  const preferences = {
    id: "preference-id",
    userId,
    initiativeLevel: 5,
    humorLevel: 5,
    preferredTopics: [],
    updatedAt: now,
  };

  const restores = [
    stubMethod(prisma.conversation, "findUnique", async () => ({
      id: conversationId,
      userId,
      characterId,
    })),
    stubMethod(prisma.message, "create", async (...args) => {
      createdCount += 1;
      const message = createdCount === 1 ? userMessage : characterMessage;
      createdRoles.push(message.role);
      const request = args[0] as { data: { content?: string } };
      return message.role === "CHARACTER"
        ? { ...message, content: request.data.content ?? message.content }
        : message;
    }),
    stubMethod(prisma.message, "findMany", async () => [userMessage]),
    stubMethod(prisma.memory, "findMany", async () => []),
    stubMethod(prisma.character, "findUnique", async () => character),
    stubMethod(prisma.userPreference, "findUnique", async () => preferences),
    stubMethod(prisma.userPreference, "upsert", async () => preferences),
  ];

  return {
    createdRoles,
    restore: () => restores.reverse().forEach((restore) => restore()),
  };
}

function stubIdempotentMessageDependencies() {
  const base = stubMessageDependencies();
  type Operation = {
    id: string;
    idempotencyKey: string;
    requestHash: string;
    conversationId: string;
    status: "PENDING" | "PROCESSING" | "FAILED" | "COMPLETED";
    effectsAppliedAt: Date | null;
    leaseExpiresAt: Date | null;
    leaseVersion: number;
    createdAt: Date;
    updatedAt: Date;
  };
  type StoredMessage = {
    id: string;
    conversationId: string;
    operationId?: string;
    role: "USER" | "CHARACTER";
    content: string;
    createdAt: Date;
  };
  type Where = {
    id?: string;
    idempotencyKey?: string;
    status?: string;
    leaseVersion?: number;
    OR?: Record<string, unknown>[];
  };

  const operations: Operation[] = [];
  const messages: StoredMessage[] = [];
  let operationSequence = 0;
  let messageSequence = 0;

  const findOperation = (where: Where) =>
    operations.find(
      (operation) =>
        (where.id === undefined || operation.id === where.id) &&
        (where.idempotencyKey === undefined ||
          operation.idempotencyKey === where.idempotencyKey),
    ) ?? null;

  const createOperation = async ({
    data,
  }: {
    data: Record<string, unknown>;
  }) => {
    if (
      operations.some(
        (operation) => operation.idempotencyKey === data.idempotencyKey,
      )
    ) {
      throw { code: "P2002" };
    }

    const now = new Date();
    const operation: Operation = {
      id: `operation-${++operationSequence}`,
      idempotencyKey: String(data.idempotencyKey),
      requestHash: String(data.requestHash),
      conversationId: String(data.conversationId),
      status: "PENDING",
      effectsAppliedAt: null,
      leaseExpiresAt: null,
      leaseVersion: 0,
      createdAt: now,
      updatedAt: now,
    };
    operations.push(operation);
    return operation;
  };

  const matchesOperation = (operation: Operation, where: Where) => {
    if (
      (where.id !== undefined && operation.id !== where.id) ||
      (where.status !== undefined && operation.status !== where.status) ||
      (where.leaseVersion !== undefined &&
        operation.leaseVersion !== where.leaseVersion)
    ) {
      return false;
    }

    if (!where.OR) {
      return true;
    }

    return where.OR.some((condition) => {
      if (
        condition.status !== undefined &&
        operation.status !== condition.status
      ) {
        return false;
      }

      if (condition.leaseExpiresAt === null) {
        return operation.leaseExpiresAt === null;
      }

      const expiry = condition.leaseExpiresAt as { lte?: Date } | undefined;
      return !expiry?.lte ||
        (operation.leaseExpiresAt !== null &&
          operation.leaseExpiresAt <= expiry.lte);
    });
  };

  const updateOperationMany = async ({
    where,
    data,
  }: {
    where: Where;
    data: Record<string, unknown>;
  }) => {
    const operation = operations.find((item) => matchesOperation(item, where));
    if (!operation) {
      return { count: 0 };
    }

    const leaseVersion = data.leaseVersion as
      | { increment?: number }
      | number
      | undefined;
    const simpleData = { ...data };
    delete simpleData.leaseVersion;
    Object.assign(operation, simpleData);
    if (typeof leaseVersion === "object" && leaseVersion?.increment) {
      operation.leaseVersion += leaseVersion.increment;
    }
    return { count: 1 };
  };

  const updateOperation = async ({
    where,
    data,
  }: {
    where: { id: string };
    data: Partial<Operation>;
  }) => {
    const operation = findOperation(where);
    if (!operation) {
      throw new Error("Operation not found");
    }
    Object.assign(operation, data);
    return operation;
  };

  const createMessage = async ({
    data,
  }: {
    data: Omit<StoredMessage, "id" | "createdAt">;
  }) => {
    if (
      data.operationId &&
      messages.some(
        (message) =>
          message.operationId === data.operationId &&
          message.role === data.role,
      )
    ) {
      throw { code: "P2002" };
    }
    const message = {
      id: `message-${++messageSequence}`,
      ...data,
      createdAt: new Date(),
    };
    messages.push(message);
    return message;
  };

  const findMessage = async ({
    where,
  }: {
    where: {
      operationId?: string;
      role?: "USER" | "CHARACTER";
    };
  }) =>
    messages.find(
      (message) =>
        (where.operationId === undefined ||
          message.operationId === where.operationId) &&
        (where.role === undefined || message.role === where.role),
    ) ?? null;

  const transaction = {
    messageOperation: {
      create: createOperation,
      findUnique: async ({ where }: { where: Where }) => findOperation(where),
      updateMany: updateOperationMany,
      update: updateOperation,
    },
    message: {
      create: createMessage,
    },
  };
  const restores = [
    stubMethod(prisma, "$transaction", async (...args) => {
      const callback = args[0];
      if (typeof callback !== "function") {
        throw new Error("Expected an interactive transaction");
      }
      return Reflect.apply(callback, undefined, [transaction]);
    }),
    stubMethod(
      prisma.messageOperation,
      "findUnique",
      async (...args) =>
        findOperation((args[0] as { where: Where }).where),
    ),
    stubMethod(
      prisma.messageOperation,
      "updateMany",
      async (...args) => updateOperationMany(args[0] as {
        where: Where;
        data: Record<string, unknown>;
      }),
    ),
    stubMethod(prisma.message, "findFirst", async (...args) =>
      findMessage(
        args[0] as {
          where: { operationId?: string; role?: "USER" | "CHARACTER" };
        },
      ),
    ),
  ];

  return {
    operations,
    messages,
    restore: () => {
      restores.reverse().forEach((restore) => restore());
      base.restore();
    },
  };
}

describe("message route", () => {
  it("saves both messages and passes NHK news into generation", async () => {
    const stubs = stubMessageDependencies();
    let receivedNewsCount = 0;

    try {
      const testApp = createTestApp(
        async (_history, _memories, characterState) => {
          receivedNewsCount = characterState?.news.length ?? 0;
          return "Привет! Рада тебя слышать.";
        },
        async () => [
          {
            title: "News",
            description: "Latest update",
            link: "https://www.nhk.or.jp/news",
            publishedAt: null,
            source: "NHK",
          },
        ],
      );

      await withApi(testApp, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/messages`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ conversationId, content: "Привет" }),
        });

        assert.equal(response.status, 201);
        const result = await response.json();
        assert.equal(result.userMessage.role, "USER");
        assert.equal(result.characterMessage.role, "CHARACTER");
      });

      assert.deepEqual(stubs.createdRoles, ["USER", "CHARACTER"]);
      assert.equal(receivedNewsCount, 1);
    } finally {
      stubs.restore();
    }
  });

  it("answers photo requests as ordinary text messages", async () => {
    const stubs = stubMessageDependencies();
    const reply =
      "Ой, сейчас без фото не получится — я уже выбежала без камеры. А ты что-нибудь классное видел сегодня?";

    try {
      const testApp = createTestApp(
        async () => reply,
        async () => [],
      );

      await withApi(testApp, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/messages`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            conversationId,
            content: "Сфотографируй рабочий стол",
          }),
        });

        assert.equal(response.status, 201);
        const result = await response.json();
        assert.equal(result.characterMessage.content, reply);
      });
    } finally {
      stubs.restore();
    }
  });

  it("keeps the user message when Gemini is unavailable", async () => {
    const stubs = stubMessageDependencies();

    try {
      const testApp = createTestApp(
        async () => {
          throw new HttpError(503, "AI service temporarily unavailable");
        },
        async () => [],
      );

      await withApi(testApp, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/messages`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ conversationId, content: "Привет" }),
        });

        assert.equal(response.status, 503);
        assert.deepEqual(await response.json(), {
          message: "AI service temporarily unavailable",
        });
      });

      assert.deepEqual(stubs.createdRoles, ["USER"]);
    } finally {
      stubs.restore();
    }
  });

  it("retries one idempotent operation without repeating message effects", async () => {
    const database = stubIdempotentMessageDependencies();
    const effectCounts = { mood: 0, memories: 0, preferences: 0 };
    let generationCount = 0;

    try {
      const testApp = createTestApp(
        async () => {
          generationCount += 1;
          if (generationCount === 1) {
            throw new HttpError(503, "provider unavailable");
          }
          return "У меня всё хорошо!";
        },
        async () => [],
        {
          applyMessageEffects: async (operationId) => {
            assert.ok(operationId);
            effectCounts.mood += 1;
            effectCounts.memories += 1;
            effectCounts.preferences += 1;
          },
        },
      );

      await withApi(testApp, async (baseUrl) => {
        const firstResponse = await fetch(`${baseUrl}/api/messages`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "Idempotency-Key": "retry-operation",
          },
          body: JSON.stringify({ conversationId, content: "Привет" }),
        });
        assert.equal(firstResponse.status, 503);
        assert.equal(database.messages.filter((message) => message.role === "USER").length, 1);
        assert.equal(database.messages.filter((message) => message.role === "CHARACTER").length, 0);

        const retryResponse = await fetch(`${baseUrl}/api/messages`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "Idempotency-Key": "retry-operation",
          },
          body: JSON.stringify({ conversationId, content: "Привет" }),
        });
        assert.equal(retryResponse.status, 201);
        const retryResult = await retryResponse.json();

        const replayResponse = await fetch(`${baseUrl}/api/messages`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "Idempotency-Key": "retry-operation",
          },
          body: JSON.stringify({ conversationId, content: "Привет" }),
        });
        assert.equal(replayResponse.status, 200);
        const replayResult = await replayResponse.json();

        assert.equal(replayResult.userMessage.id, retryResult.userMessage.id);
        assert.equal(
          replayResult.characterMessage.id,
          retryResult.characterMessage.id,
        );
      });

      assert.equal(generationCount, 2);
      assert.deepEqual(effectCounts, { mood: 1, memories: 1, preferences: 1 });
      assert.equal(database.messages.filter((message) => message.role === "USER").length, 1);
      assert.equal(database.messages.filter((message) => message.role === "CHARACTER").length, 1);
    } finally {
      database.restore();
    }
  });

  it("processes different idempotency keys as independent operations", async () => {
    const database = stubIdempotentMessageDependencies();
    let generationCount = 0;
    let effectCount = 0;

    try {
      const testApp = createTestApp(
        async () => `Ответ ${++generationCount}`,
        async () => [],
        {
          applyMessageEffects: async () => {
            effectCount += 1;
          },
        },
      );

      await withApi(testApp, async (baseUrl) => {
        for (const idempotencyKey of ["operation-one", "operation-two"]) {
          const response = await fetch(`${baseUrl}/api/messages`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "Idempotency-Key": idempotencyKey,
            },
            body: JSON.stringify({ conversationId, content: "Привет" }),
          });
          assert.equal(response.status, 201);
        }
      });

      assert.equal(database.operations.length, 2);
      assert.equal(database.messages.filter((message) => message.role === "USER").length, 2);
      assert.equal(database.messages.filter((message) => message.role === "CHARACTER").length, 2);
      assert.equal(generationCount, 2);
      assert.equal(effectCount, 2);
    } finally {
      database.restore();
    }
  });

  it("returns 202 for a duplicate key while the first request is processing", async () => {
    const database = stubIdempotentMessageDependencies();
    let resolveGeneration!: (response: string) => void;
    let markGenerationStarted!: () => void;
    const generationStarted = new Promise<void>((resolve) => {
      markGenerationStarted = resolve;
    });
    const generation = new Promise<string>((resolve) => {
      resolveGeneration = resolve;
    });

    try {
      const testApp = createTestApp(
        async () => {
          markGenerationStarted();
          return generation;
        },
        async () => [],
        { applyMessageEffects: async () => {} },
      );

      await withApi(testApp, async (baseUrl) => {
        const send = () =>
          fetch(`${baseUrl}/api/messages`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "Idempotency-Key": "concurrent-operation",
            },
            body: JSON.stringify({ conversationId, content: "Привет" }),
          });

        const firstResponsePromise = send();
        await generationStarted;
        const duplicateResponse = await send();
        assert.equal(duplicateResponse.status, 202);
        assert.equal(duplicateResponse.headers.get("retry-after"), "2");

        resolveGeneration("Завершённый ответ");
        assert.equal((await firstResponsePromise).status, 201);

        const completedResponse = await send();
        assert.equal(completedResponse.status, 200);
      });

      assert.equal(database.messages.filter((message) => message.role === "USER").length, 1);
      assert.equal(database.messages.filter((message) => message.role === "CHARACTER").length, 1);
    } finally {
      database.restore();
    }
  });

  it("keeps the saved user message and resumes after a failure before effects commit", async () => {
    const database = stubIdempotentMessageDependencies();
    let effectAttempt = 0;

    try {
      const testApp = createTestApp(
        async () => "Я снова на связи.",
        async () => [],
        {
          applyMessageEffects: async () => {
            effectAttempt += 1;
            if (effectAttempt === 1) {
              throw new Error("temporary effects failure");
            }
          },
        },
      );

      await withApi(testApp, async (baseUrl) => {
        const send = () =>
          fetch(`${baseUrl}/api/messages`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "Idempotency-Key": "effects-recovery",
            },
            body: JSON.stringify({ conversationId, content: "Привет" }),
          });

        assert.equal((await send()).status, 500);
        assert.equal(database.messages.filter((message) => message.role === "USER").length, 1);
        assert.equal(database.messages.filter((message) => message.role === "CHARACTER").length, 0);
        assert.equal((await send()).status, 201);
      });

      assert.equal(effectAttempt, 2);
      assert.equal(database.messages.filter((message) => message.role === "USER").length, 1);
      assert.equal(database.messages.filter((message) => message.role === "CHARACTER").length, 1);
    } finally {
      database.restore();
    }
  });

  it("returns the stored result after an error following CHARACTER message commit", async () => {
    const database = stubIdempotentMessageDependencies();
    let generationCount = 0;
    let failResponseAfterCommit = true;

    try {
      const testApp = express();
      testApp.use(express.json());
      testApp.use((_req, res, next) => {
        const sendJson = res.json.bind(res);
        Object.defineProperty(res, "json", {
          configurable: true,
          value: (body: unknown) => {
            if (
              failResponseAfterCommit &&
              typeof body === "object" &&
              body !== null &&
              "characterMessage" in body
            ) {
              failResponseAfterCommit = false;
              throw new Error("response delivery failed");
            }
            return sendJson(body);
          },
        });
        next();
      });
      testApp.use(
        "/api/messages",
        createMessageRouter({
          generateAlexResponse: async () =>
            `Сохранённый ответ ${++generationCount}`,
          getLatestNews: async () => [],
          applyMessageEffects: async () => {},
        }),
      );

      await withApi(testApp, async (baseUrl) => {
        const send = () =>
          fetch(`${baseUrl}/api/messages`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "Idempotency-Key": "response-recovery",
            },
            body: JSON.stringify({ conversationId, content: "Привет" }),
          });
        assert.equal((await send()).status, 500);
        assert.equal(
          database.messages.filter((message) => message.role === "CHARACTER")
            .length,
          1,
        );

        const retryResponse = await send();
        assert.equal(retryResponse.status, 200);
        const retryResult = await retryResponse.json();
        assert.equal(retryResult.characterMessage.id, "message-2");
      });

      assert.equal(generationCount, 1);
      assert.equal(
        database.messages.filter((message) => message.role === "CHARACTER")
          .length,
        1,
      );
    } finally {
      database.restore();
    }
  });

  it("recovers an expired processing operation after a server interruption", async () => {
    const database = stubIdempotentMessageDependencies();
    const keyHash = createHash("sha256")
      .update("crashed-operation")
      .digest("hex");
    const requestHash = createHash("sha256")
      .update(JSON.stringify([conversationId, "Привет"]))
      .digest("hex");
    const operationId = "interrupted-operation";
    database.operations.push({
      id: operationId,
      idempotencyKey: keyHash,
      requestHash,
      conversationId,
      status: "PROCESSING",
      effectsAppliedAt: new Date(),
      leaseExpiresAt: new Date(Date.now() - 1_000),
      leaseVersion: 3,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    database.messages.push({
      id: "interrupted-user-message",
      operationId,
      conversationId,
      role: "USER",
      content: "Привет",
      createdAt: new Date(),
    });
    let effectCount = 0;

    try {
      const testApp = createTestApp(
        async () => "Восстановленный ответ",
        async () => [],
        {
          applyMessageEffects: async () => {
            effectCount += 1;
          },
        },
      );

      await withApi(testApp, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/messages`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "Idempotency-Key": "crashed-operation",
          },
          body: JSON.stringify({ conversationId, content: "Привет" }),
        });
        assert.equal(response.status, 201);
      });

      assert.equal(effectCount, 0);
      assert.equal(database.messages.filter((message) => message.role === "USER").length, 1);
      assert.equal(database.messages.filter((message) => message.role === "CHARACTER").length, 1);
      assert.equal(database.operations[0]?.status, "COMPLETED");
    } finally {
      database.restore();
    }
  });

  it("returns 503 and keeps the operation retryable for an empty AI response", async () => {
    const database = stubIdempotentMessageDependencies();

    try {
      const testApp = createTestApp(
        async () => "   ",
        async () => [],
        { applyMessageEffects: async () => {} },
      );

      await withApi(testApp, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/messages`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "Idempotency-Key": "empty-ai-response",
          },
          body: JSON.stringify({ conversationId, content: "Привет" }),
        });
        assert.equal(response.status, 503);
        assert.deepEqual(await response.json(), {
          message: "AI service temporarily unavailable",
        });
      });

      assert.equal(database.messages.filter((message) => message.role === "USER").length, 1);
      assert.equal(database.messages.filter((message) => message.role === "CHARACTER").length, 0);
      assert.equal(database.operations[0]?.status, "FAILED");
    } finally {
      database.restore();
    }
  });

  it("rejects a reused idempotency key with a different request body", async () => {
    const database = stubIdempotentMessageDependencies();

    try {
      const testApp = createTestApp(
        async () => "Ответ",
        async () => [],
        { applyMessageEffects: async () => {} },
      );

      await withApi(testApp, async (baseUrl) => {
        const send = (content: string) =>
          fetch(`${baseUrl}/api/messages`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "Idempotency-Key": "key-cannot-change-payload",
            },
            body: JSON.stringify({ conversationId, content }),
          });

        assert.equal((await send("Первое сообщение")).status, 201);
        assert.equal((await send("Другое сообщение")).status, 409);
      });

      assert.equal(database.messages.filter((message) => message.role === "USER").length, 1);
    } finally {
      database.restore();
    }
  });

  it("continues message generation when the NHK feed is unavailable", async () => {
    const stubs = stubMessageDependencies();
    let receivedNewsCount = -1;

    try {
      const testApp = createTestApp(
        async (_history, _memories, characterState) => {
          receivedNewsCount = characterState?.news.length ?? 0;
          return "Продолжаю без новостей.";
        },
        async () => {
          throw new Error("NHK feed unavailable");
        },
      );

      await withApi(testApp, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/messages`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ conversationId, content: "Привет" }),
        });

        assert.equal(response.status, 201);
      });

      assert.deepEqual(stubs.createdRoles, ["USER", "CHARACTER"]);
      assert.equal(receivedNewsCount, 0);
    } finally {
      stubs.restore();
    }
  });

  it("does not save an ordinary response as a life event", async () => {
    const stubs = stubMessageDependencies();
    let lifeEventSaveCount = 0;

    try {
      const testApp = createTestApp(
        async () => "Хочешь поговорить о музыке?",
        async () => [],
        {
          generateAlexResponseWithLifeEvent: async () => ({
            response: "Хочешь поговорить о музыке?",
            lifeEvent: null,
          }),
          createLifeEvent: async () => {
            lifeEventSaveCount += 1;
            return null;
          },
        },
      );

      await withApi(testApp, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/messages`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ conversationId, content: "Привет" }),
        });

        assert.equal(response.status, 201);
      });

      assert.equal(lifeEventSaveCount, 0);
    } finally {
      stubs.restore();
    }
  });

  it("saves a structured event and passes character history from another conversation", async () => {
    const stubs = stubMessageDependencies();
    const savedEvents: { title: string; description: string }[] = [];
    let receivedPreviousStory = false;
    const conversationFromEarlier = "b106dd72-e7f6-4d37-bc7b-2d4d999e5410";
    const candidate = {
      title: "A photo walk",
      description: "Alex took photos near the river after class.",
      moodEffect: "HAPPY" as const,
      energyEffect: 5,
      consistency: "consistent" as const,
    };

    try {
      const testApp = createTestApp(
        async () => "Сегодня я гуляла у реки и фотографировала.",
        async () => [],
        {
          generateAlexResponseWithLifeEvent: async (
            _history,
            _memories,
            characterState,
          ) => {
            receivedPreviousStory =
              characterState?.lifeEvents.some(
                (event) => event.title === "Evening walk",
              ) ?? false;
            return {
              response: "Сегодня я гуляла у реки и фотографировала.",
              lifeEvent: candidate,
            };
          },
          createLifeEvent: async (_characterId, title, description) => {
            savedEvents.push({ title, description });
            return null;
          },
        },
      );

      await withApi(testApp, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/messages`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            conversationId: conversationFromEarlier,
            content: "Что делала после занятий?",
          }),
        });

        assert.equal(response.status, 201);
      });

      assert.equal(receivedPreviousStory, true);
      assert.deepEqual(savedEvents, [
        {
          title: candidate.title,
          description: candidate.description,
        },
      ]);
    } finally {
      stubs.restore();
    }
  });

  it("does not save a structured candidate marked as conflicting with character history", async () => {
    const stubs = stubMessageDependencies([
      {
        id: "tokyo-home",
        characterId,
        title: "Alex lives in Tokyo",
        description: "Alex lives in Tokyo.",
        moodEffect: null,
        energyEffect: 0,
        eventDate: new Date(),
        createdAt: new Date(),
      },
    ]);
    let lifeEventSaveCount = 0;

    try {
      const testApp = createTestApp(
        async () => "Я переехала в Осаку.",
        async () => [],
        {
          generateAlexResponseWithLifeEvent: async () => ({
            response: "Я переехала в Осаку.",
            lifeEvent: {
              title: "A move to Osaka",
              description: "Alex moved from Tokyo to Osaka.",
              moodEffect: "ANXIOUS",
              energyEffect: -10,
              consistency: "conflicting",
            },
          }),
          createLifeEvent: async () => {
            lifeEventSaveCount += 1;
            return null;
          },
        },
      );

      await withApi(testApp, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/messages`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ conversationId, content: "Где ты живёшь?" }),
        });

        assert.equal(response.status, 201);
      });

      assert.equal(lifeEventSaveCount, 0);
    } finally {
      stubs.restore();
    }
  });
});
