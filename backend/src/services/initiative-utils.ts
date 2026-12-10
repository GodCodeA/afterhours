type RecentMessage = {
  role: string;
  content: string;
};

function normalizeMessage(content: string): string {
  return content.replace(/\s+/gu, " ").trim().toLocaleLowerCase("ru");
}

export function isDuplicateInitiativeMessage(
  content: string,
  recentMessages: RecentMessage[],
): boolean {
  const normalized = normalizeMessage(content);

  return recentMessages.some(
    (message) =>
      message.role === "CHARACTER" &&
      normalizeMessage(message.content) === normalized,
  );
}
