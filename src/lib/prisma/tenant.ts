import { PrismaClient } from "../../../prisma/generated/tenant";
import { PrismaPg } from "@prisma/adapter-pg";

// Factory function to create tenant client with dynamic DB URL
export function createTenantClient(connectionString: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter } as never);
}

// For seed and scripts that need a singleton
const globalForPrisma = globalThis as unknown as { tenantPrisma?: PrismaClient };

// Only used when TENANT_DATABASE_URL is available (seed/scripts)
export const getTenantPrisma = (): PrismaClient | null => {
  const url = process.env.TENANT_DATABASE_URL;
  if (!url) return null;
  
  if (!globalForPrisma.tenantPrisma) {
    globalForPrisma.tenantPrisma = createTenantClient(url);
  }
  return globalForPrisma.tenantPrisma;
};
