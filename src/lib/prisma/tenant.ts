import { PrismaClient } from "../../../prisma/generated/tenant";
import { PrismaPg } from "@prisma/adapter-pg";

type Entry = { client: PrismaClient; lastUsedAt: number; active: number };

const MAX_CLIENTS = Math.max(1, Number(process.env.TENANT_CLIENT_CACHE_SIZE ?? 20));
const IDLE_MS = Math.max(30_000, Number(process.env.TENANT_CLIENT_IDLE_MS ?? 300_000));
const POOL_SIZE = Math.max(1, Number(process.env.TENANT_DB_POOL_SIZE ?? 3));

function newClient(connectionString: string) {
  const adapter = new PrismaPg({
    connectionString,
    max: POOL_SIZE,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  return new PrismaClient({ adapter });
}

/** Dedicated clients are only for provisioning, migrations, and scripts. */
export function createDedicatedTenantClient(connectionString: string): PrismaClient {
  return newClient(connectionString);
}

export class TenantPrismaManager {
  private readonly entries = new Map<string, Entry>();

  async withClient<T>(connectionString: string, operation: (client: PrismaClient) => Promise<T>) {
    const entry = this.acquire(connectionString);
    try {
      return await operation(entry.client);
    } finally {
      entry.active -= 1;
      entry.lastUsedAt = Date.now();
      void this.evict();
    }
  }

  lease(connectionString: string): PrismaClient {
    const entry = this.acquire(connectionString);
    let released = false;
    return new Proxy(entry.client, {
      get: (target, property) => {
        if (property === "$disconnect") {
          return async () => {
            if (released) return;
            released = true;
            entry.active -= 1;
            entry.lastUsedAt = Date.now();
            await this.evict();
          };
        }
        return Reflect.get(target, property, target);
      },
    });
  }

  async health(connectionString: string) {
    return this.withClient(connectionString, (client) => client.$queryRaw`SELECT 1`);
  }

  async disconnectAll() {
    const clients = [...this.entries.values()].map((entry) => entry.client.$disconnect());
    this.entries.clear();
    await Promise.allSettled(clients);
  }

  private acquire(connectionString: string) {
    let entry = this.entries.get(connectionString);
    if (!entry) {
      entry = { client: newClient(connectionString), lastUsedAt: Date.now(), active: 0 };
      this.entries.set(connectionString, entry);
    }
    entry.active += 1;
    entry.lastUsedAt = Date.now();
    return entry;
  }

  private async evict() {
    const now = Date.now();
    const inactive = [...this.entries.entries()]
      .filter(([, entry]) => entry.active === 0)
      .sort((a, b) => a[1].lastUsedAt - b[1].lastUsedAt);
    const expired = inactive.filter(([, entry]) => now - entry.lastUsedAt >= IDLE_MS);
    const overflow = inactive.slice(0, Math.max(0, this.entries.size - MAX_CLIENTS));
    const targets = new Map([...expired, ...overflow]);

    await Promise.allSettled(
      [...targets].map(async ([key, entry]) => {
        if (entry.active !== 0 || this.entries.get(key) !== entry) return;
        this.entries.delete(key);
        await entry.client.$disconnect();
      })
    );
  }
}

const globalForPrisma = globalThis as unknown as {
  tenantPrisma?: PrismaClient;
  tenantPrismaManager?: TenantPrismaManager;
};

export const tenantPrismaManager =
  globalForPrisma.tenantPrismaManager ?? new TenantPrismaManager();
globalForPrisma.tenantPrismaManager = tenantPrismaManager;

/** Backward-compatible managed lease; calling $disconnect releases it to the pool. */
export function createTenantClient(connectionString: string): PrismaClient {
  return tenantPrismaManager.lease(connectionString);
}

export const getTenantPrisma = (): PrismaClient | null => {
  const url = process.env.TENANT_DATABASE_URL;
  if (!url) return null;
  if (!globalForPrisma.tenantPrisma) globalForPrisma.tenantPrisma = createDedicatedTenantClient(url);
  return globalForPrisma.tenantPrisma;
};
