import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "@/generated/prisma/client";
import { databaseUrl } from "./config";

const globalDatabase = globalThis as unknown as { compassDb?: PrismaClient };

export function db() {
  if (!globalDatabase.compassDb) {
    const adapter = new PrismaPg({
      connectionString: databaseUrl(),
      max: 3,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    });
    globalDatabase.compassDb = new PrismaClient({ adapter });
  }
  return globalDatabase.compassDb;
}

/** Whether a client is the shared one, without creating it. */
export const isSharedDb = (client: unknown) =>
  client !== undefined && client === globalDatabase.compassDb;

/** An atomic batch supplies its transaction; ordinary saves start their own. */
export function nativeTransaction<T>(
  transaction: Prisma.TransactionClient | undefined,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { timeout?: number; maxWait?: number },
): Promise<T> {
  return transaction ? work(transaction) : db().$transaction(work, options);
}
