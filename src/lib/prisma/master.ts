import { PrismaClient } from "../../../prisma/generated/master";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as { masterPrisma?: PrismaClient };

function createMasterClient() {
  const adapter = new PrismaPg({
    connectionString: process.env.MASTER_DATABASE_URL!,
  });
  return new PrismaClient({ adapter } as never);
}

export const masterPrisma: PrismaClient =
  globalForPrisma.masterPrisma ?? createMasterClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.masterPrisma = masterPrisma;
}
