import { PrismaClient } from "@prisma/client";
import { PrismaD1 } from "@prisma/adapter-d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type D1Binding = ConstructorParameters<typeof PrismaD1>[0];

const globalForPrisma = globalThis as unknown as {
  localPrisma?: PrismaClient;
};

const d1ClientCache = new WeakMap<object, PrismaClient>();

function resolvePrismaClient(): PrismaClient {
  try {
    const ctx = getCloudflareContext();
    const env = ctx?.env as { DB?: D1Binding } | undefined;
    if (env?.DB) {
      const key = env.DB as unknown as object;
      let client = d1ClientCache.get(key);
      if (!client) {
        const adapter = new PrismaD1(env.DB);
        client = new PrismaClient({ adapter });
        d1ClientCache.set(key, client);
      }
      return client;
    }
  } catch {
    // Outside Cloudflare Workers runtime (local Node dev / CLI / seed)
  }

  if (!globalForPrisma.localPrisma) {
    globalForPrisma.localPrisma = new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    });
  }
  return globalForPrisma.localPrisma;
}

/**
 * Transparent Prisma proxy:
 * - On Cloudflare Workers: binds directly to Cloudflare D1 via @prisma/adapter-d1
 * - Locally: uses local SQLite dev.db seamlessly
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = resolvePrismaClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
