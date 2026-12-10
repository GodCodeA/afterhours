import { prisma } from "../prisma";
import type { Prisma } from "../../generated/prisma/client";

type MoodResult = {
  mood: "HAPPY" | "EXCITED" | "CALM" | "SAD" | "ANGRY" | "TIRED" | "ANXIOUS";
  energyChange: number;
  reason: string;
};

type MoodCharacterState = {
  id: string;
  currentMood: MoodResult["mood"];
  energy: number;
};

type MoodStore = {
  findCharacter: (characterId: string) => Promise<MoodCharacterState | null>;
  updateCharacter: (
    characterId: string,
    data: { currentMood: MoodResult["mood"]; energy: number },
  ) => Promise<MoodCharacterState>;
  createMoodLog: (data: {
    characterId: string;
    mood: MoodResult["mood"];
    energy: number;
    reason: string;
  }) => Promise<unknown>;
};

export type MoodRepository = {
  transaction<T>(operation: (store: MoodStore) => Promise<T>): Promise<T>;
};

type MoodTransaction = Pick<Prisma.TransactionClient, "character" | "moodLog">;

function createMoodStore(transaction: MoodTransaction): MoodStore {
  return {
    findCharacter: (characterId) =>
      transaction.character.findUnique({ where: { id: characterId } }),
    updateCharacter: (characterId, data) =>
      transaction.character.update({ where: { id: characterId }, data }),
    createMoodLog: (data) => transaction.moodLog.create({ data }),
  };
}

export function createMoodRepositoryForTransaction(
  transaction: MoodTransaction,
): MoodRepository {
  return {
    transaction: (operation) => operation(createMoodStore(transaction)),
  };
}

const prismaMoodRepository: MoodRepository = {
  transaction: (operation) =>
    prisma.$transaction((transaction) =>
      operation(createMoodStore(transaction)),
    ),
};

type DetectableMood = Exclude<MoodResult["mood"], "CALM">;

type MoodRule = {
  mood: DetectableMood;
  expressions: RegExp[];
  coordinatedExpression: RegExp;
  energyChange: number;
  reason: string;
};

const modifiers = String.raw`(?:(?:very|really|so|quite|extremely|slightly|a\s+little|очень|так|сейчас|сегодня|действительно|довольно|немного|совсем)\s+)*`;
const englishSelf = String.raw`(?:i\s+(?:am\s+feeling|am|feel|felt|was|have\s+been)|i'm(?:\s+feeling)?|i've\s+been)`;
const coordinators = String.raw`(?:but|and|yet|however|although|но|а|и|однако|зато)`;

function phraseExpression(source: string): RegExp {
  return new RegExp(
    `(?:^|[^\\p{L}\\p{N}])(?:${source})(?=$|[^\\p{L}\\p{N}])`,
    "iu",
  );
}

function createMoodRule(
  mood: DetectableMood,
  terms: string,
  directExpression: string,
  energyChange: number,
  reason: string,
): MoodRule {
  const coordinatedExpression = String.raw`(?:${coordinators})\s+(?:(?:${englishSelf}|я|мне|меня)\s+)?${modifiers}(?:${terms})`;

  return {
    mood,
    expressions: [
      phraseExpression(directExpression),
      new RegExp(`^\\s*${modifiers}(?:${terms})\\s*[.!?]*\\s*$`, "iu"),
    ],
    coordinatedExpression: phraseExpression(coordinatedExpression),
    energyChange,
    reason,
  };
}

const happyRule = createMoodRule(
  "HAPPY",
  String.raw`(?:happy|glad|joyful|cheerful|delighted|pleased|рад(?:а|ы)?|счастлив\p{L}*|радост\p{L}*|доволен|довольна|довольны)`,
  String.raw`(?:я\s+${modifiers}(?:рад(?:а|ы)?|счастлив\p{L}*|радост\p{L}*|доволен|довольна|довольны)|мне\s+${modifiers}радостно|${englishSelf}\s+${modifiers}(?:happy|glad|joyful|cheerful|delighted|pleased)|(?:it|this|that)\s+makes\s+me\s+${modifiers}(?:happy|glad))`,
  10,
  "The conversation brought positive emotions.",
);
happyRule.expressions.push(/^\s*ура[.!?]*\s*$/iu);

const moodRules: MoodRule[] = [
  happyRule,
  createMoodRule(
    "SAD",
    String.raw`(?:sad|unhappy|lonely|upset|down|depressed|miserable|груст\p{L}*|несчастлив\p{L}*|одинок\p{L}*|расстро\p{L}*|печал\p{L}*|тосклив\p{L}*|подавлен\p{L}*|плохо|тяжело)`,
    String.raw`(?:я\s+${modifiers}(?:груст\p{L}*|несчастлив\p{L}*|одинок\p{L}*|расстро\p{L}*|печал\p{L}*|тосклив\p{L}*|подавлен\p{L}*)|мне\s+${modifiers}(?:грустно|несчастно|печально|тоскливо|плохо|тяжело)|${englishSelf}\s+${modifiers}(?:sad|unhappy|lonely|upset|down|depressed|miserable)|(?:it|this|that)\s+makes\s+me\s+(?:feel\s+)?${modifiers}(?:sad|upset))`,
    -10,
    "The conversation contained sad emotions.",
  ),
  createMoodRule(
    "ANGRY",
    String.raw`(?:angry|mad|annoyed|irritated|furious|frustrated|злюсь|злой|злая|злое|раздраж\p{L}*|бешусь|ненавижу|ярости|бесит|бесят)`,
    String.raw`(?:я\s+${modifiers}(?:злюсь|злой|злая|злое|раздраж\p{L}*|бешусь|ненавижу|в\s+ярости)|меня\s+${modifiers}(?:бесит|бесят|раздражает|раздражают)|${englishSelf}\s+${modifiers}(?:angry|mad|annoyed|irritated|furious|frustrated)|(?:it|this|that)\s+makes\s+me\s+${modifiers}(?:angry|furious|frustrated))`,
    5,
    "The conversation contained frustration.",
  ),
  createMoodRule(
    "TIRED",
    String.raw`(?:tired|exhausted|sleepy|drained|fatigued|worn\s+out|устал\p{L}*|выдохся|выдохлась|вымотан\p{L}*|утомлен\p{L}*|хочу\s+спать|хочется\s+спать)`,
    String.raw`(?:я\s+${modifiers}(?:устал\p{L}*|выдохся|выдохлась|вымотан\p{L}*|утомлен\p{L}*|хочу\s+спать)|мне\s+${modifiers}хочется\s+спать|у\s+меня\s+(?:совсем\s+)?нет\s+сил|${englishSelf}\s+${modifiers}(?:tired|exhausted|sleepy|drained|fatigued|worn\s+out)|i\s+(?:have|need)\s+(?:no\s+energy|sleep|a\s+rest|a\s+break))`,
    -15,
    "The conversation indicated tiredness.",
  ),
  createMoodRule(
    "ANXIOUS",
    String.raw`(?:anxious|nervous|worried|scared|afraid|stressed|uneasy|волнуюсь|переживаю|тревож\p{L}*|страшно|боюсь|нервничаю|напуган\p{L}*)`,
    String.raw`(?:я\s+${modifiers}(?:волнуюсь|переживаю|тревож\p{L}*|боюсь|нервничаю|напуган\p{L}*)|мне\s+${modifiers}(?:тревожно|страшно)|${englishSelf}\s+${modifiers}(?:anxious|nervous|worried|scared|afraid|stressed|uneasy)|(?:it|this|that)\s+makes\s+me\s+(?:feel\s+)?${modifiers}(?:anxious|nervous|worried|scared))`,
    -5,
    "The conversation contained signs of anxiety.",
  ),
  createMoodRule(
    "EXCITED",
    String.raw`(?:excited|thrilled|enthusiastic|eager|в\s+восторге|восторге|воодушевл\p{L}*|вдохновл\p{L}*|не\s+терпится|с\s+нетерпением\s+жду|не\s+могу\s+дождаться)`,
    String.raw`(?:я\s+${modifiers}(?:в\s+восторге|воодушевл\p{L}*|вдохновл\p{L}*|в\s+предвкушении|с\s+нетерпением\s+жду|не\s+могу\s+дождаться)|мне\s+${modifiers}не\s+терпится|${englishSelf}\s+${modifiers}(?:excited|thrilled|enthusiastic|eager)|i\s+(?:can't|cannot)\s+wait|(?:i'm|i\s+am)\s+looking\s+forward\s+to)`,
    10,
    "The conversation brought excitement.",
  ),
];

const negationWords = new Set([
  "не",
  "ни",
  "not",
  "never",
  "no",
  "don't",
  "doesn't",
  "didn't",
  "isn't",
  "aren't",
  "wasn't",
  "weren't",
  "can't",
  "cannot",
  "won't",
]);
const contrastWords = new Set(["but", "however", "но", "однако", "зато"]);

function isNegatedAt(text: string, index: number): boolean {
  const precedingText = text
    .slice(0, index)
    .split(/[.!?;\n]/u)
    .pop() ?? "";
  const words =
    precedingText.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)?/gu) ?? [];
  const recentWords = words.slice(-4);
  let negationIndex = -1;

  for (let wordIndex = recentWords.length - 1; wordIndex >= 0; wordIndex -= 1) {
    if (negationWords.has(recentWords[wordIndex] ?? "")) {
      negationIndex = wordIndex;
      break;
    }
  }

  return (
    negationIndex >= 0 &&
    !recentWords.slice(negationIndex + 1).some((word) => contrastWords.has(word))
  );
}

function findUnnegatedMatch(
  expression: RegExp,
  text: string,
): { index: number; length: number } | null {
  const globalExpression = new RegExp(expression.source, `${expression.flags}g`);

  for (const match of text.matchAll(globalExpression)) {
    if (
      typeof match.index === "number" &&
      !isNegatedAt(text, match.index)
    ) {
      return { index: match.index, length: match[0].length };
    }
  }

  return null;
}

function findRuleMatch(
  rule: MoodRule,
  text: string,
): { index: number; length: number } | null {
  const matches = rule.expressions.flatMap((expression) => {
    const match = findUnnegatedMatch(expression, text)
    return match ? [match] : []
  });

  if (matches.length === 0) {
    return null;
  }

  return matches.reduce((earliest, current) =>
    current.index < earliest.index ? current : earliest,
  );
}

export function analyzeMood(message: string): MoodResult | null {
  const text = message.toLowerCase().replace(/[’‘]/gu, "'");
  const directMatches = moodRules.flatMap((rule) => {
    const match = findRuleMatch(rule, text);
    return match ? [{ rule, match }] : [];
  });
  const detectedMoods = new Set(directMatches.map(({ rule }) => rule.mood));

  if (detectedMoods.size === 0 || detectedMoods.size > 1) {
    return null;
  }

  const firstMatch = directMatches.reduce((earliest, current) =>
    current.match.index < earliest.match.index ? current : earliest,
  );
  const remainingClause = text
    .slice(firstMatch.match.index + firstMatch.match.length)
    .split(/[.!?;\n]/u)[0] ?? "";

  for (const rule of moodRules) {
    if (rule.coordinatedExpression.test(remainingClause)) {
      detectedMoods.add(rule.mood);
    }
  }

  if (detectedMoods.size !== 1) {
    return null;
  }

  const rule = moodRules.find((candidate) => detectedMoods.has(candidate.mood));

  if (!rule) {
    return null;
  }

  return {
    mood: rule.mood,
    energyChange: rule.energyChange,
    reason: rule.reason,
  };
}

export async function updateMood(
  characterId: string,
  message: string,
  repository: MoodRepository = prismaMoodRepository,
) {
  const result = analyzeMood(message);

  if (!result) {
    return null;
  }

  return repository.transaction(async (store) => {
    const character = await store.findCharacter(characterId);

    if (!character) {
      throw new Error("Character not found");
    }

    const energy = Math.max(
      0,
      Math.min(100, character.energy + result.energyChange),
    );

    if (character.currentMood === result.mood && character.energy === energy) {
      return character;
    }

    const updatedCharacter = await store.updateCharacter(characterId, {
      currentMood: result.mood,
      energy,
    });

    await store.createMoodLog({
      characterId,
      mood: result.mood,
      energy,
      reason: result.reason,
    });

    return updatedCharacter;
  });
}