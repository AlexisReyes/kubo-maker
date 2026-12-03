import { PrismaClient } from "@prisma/client";
import { seedFoundation } from "./seed";

const prisma = new PrismaClient();

seedFoundation(prisma)
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Seed failed.";
    console.error(message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
