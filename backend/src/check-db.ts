import { prisma } from "./prisma";

async function main() {
  const result = await prisma.$queryRaw`SELECT 1`;

  console.log("Database connected successfully!");
  console.log(result);
}

main()
  .catch((error) => {
    console.error("Database connection failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });