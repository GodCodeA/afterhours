export type PreferencePatch = {
  initiativeLevel?: number;
  humorLevel?: number;
  preferredTopics?: string[];
};

export type MessageRequest = {
  conversationId: string;
  content: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isInitiativeLevel(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 10
  );
}

function isHumorLevel(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 10
  );
}

function isTopicList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(
      (topic) => typeof topic === "string" && topic.trim().length > 0,
    )
  );
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const email = value.trim().toLowerCase();

  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return null;
  }

  return email;
}

export function parseMessageRequest(value: unknown): MessageRequest | null {
  if (!isRecord(value) || !isUuid(value.conversationId)) {
    return null;
  }

  if (typeof value.content !== "string" || !value.content.trim()) {
    return null;
  }

  return {
    conversationId: value.conversationId,
    content: value.content.trim(),
  };
}

export function parsePreferencePatch(value: unknown): PreferencePatch | null {
  if (!isRecord(value)) {
    return null;
  }

  const keys = Object.keys(value);
  const allowedKeys = new Set([
    "initiativeLevel",
    "humorLevel",
    "preferredTopics",
  ]);

  if (keys.length === 0 || keys.some((key) => !allowedKeys.has(key))) {
    return null;
  }

  const { initiativeLevel, humorLevel, preferredTopics } = value;

  if (
    (initiativeLevel !== undefined && !isInitiativeLevel(initiativeLevel)) ||
    (humorLevel !== undefined && !isHumorLevel(humorLevel)) ||
    (preferredTopics !== undefined && !isTopicList(preferredTopics))
  ) {
    return null;
  }

  return {
    ...(initiativeLevel === undefined
      ? {}
      : { initiativeLevel }),
    ...(humorLevel === undefined ? {} : { humorLevel }),
    ...(preferredTopics === undefined
      ? {}
      : { preferredTopics: preferredTopics.map((topic) => topic.trim()) }),
  };
}
