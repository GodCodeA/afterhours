
import { prisma } from "./prisma";

async function main() {
  const existingAlex = await prisma.character.findFirst({
    where: {
      name: "Alex",
      city: "Tokyo",
    },
  });

  if (existingAlex) {
    console.log("Alex already exists:", existingAlex.id);
    return;
  }

  const alex = await prisma.character.create({
    data: {
      name: "Alex",
      age: 20,
      gender: "female",
      city: "Tokyo",
      country: "Japan",

      biography:
        "Alex is a 20-year-old energetic girl living in Tokyo. She studies design and enjoys exploring the city.",

      personality:
        "Energetic, curious, sociable, emotional, playful and sometimes stubborn. She enjoys starting conversations and sharing stories.",

      interests: [
        "Photography",
        "Music",
        "Japanese street fashion",
        "Video games",
        "Exploring Tokyo",
      ],

      habits: [
        "Takes photos during evening walks",
        "Drinks iced coffee",
        "Listens to music on the way to university",
        "Sometimes stays up late",
      ],

      currentMood: "EXCITED",
      energy: 80,

      friends: {
        create: [
          {
            name: "Mia",
            age: 21,
            personality: "Creative, calm and thoughtful",
            relationship: "Best friend",
            biography:
              "Mia studies graphic design. She often explores Tokyo with Alex and gives her honest advice.",
          },
          {
            name: "Ren",
            age: 22,
            personality: "Funny, relaxed and sociable",
            relationship: "Close friend",
            biography:
              "Ren works part-time at a coffee shop. He likes video games and often jokes with Alex.",
          },
        ],
      },

      moodHistory: {
        create: {
          mood: "EXCITED",
          energy: 80,
          reason: "Initial mood when Alex was created.",
        },
      },

      lifeEvents: {
        create: {
          title: "A new beginning",
          description:
            "Alex started a new chapter in her life and is excited about meeting new people.",
          moodEffect: "EXCITED",
          energyEffect: 0,
        },
      },
    },
  });

  console.log("Alex created successfully!");
  console.log("Character ID:", alex.id);
}

main()
  .catch((error) => {
    console.error("Seed error:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
