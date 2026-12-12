import "server-only";
import { db } from "./db";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;
type Job = (tx: Tx) => Promise<unknown>;
type Results<T extends readonly Job[]> = {
  -readonly [K in keyof T]: Awaited<ReturnType<T[K]>>;
};

const snapshotId = /^[0-9A-F]+-[0-9A-F]+(-[0-9]+)?$/i;

/** Runs read jobs one after another on the transaction, in order. */
export async function readSerially<T extends readonly Job[]>(
  tx: Tx,
  jobs: T,
): Promise<Results<T>> {
  const results: unknown[] = [];
  for (const job of jobs) results.push(await job(tx));
  return results as Results<T>;
}

/**
 * Runs independent read jobs on the open REPEATABLE READ transaction and up to
 * `helpers` extra read-only transactions that import its exact snapshot
 * (`SET TRANSACTION SNAPSHOT`), so every job sees the same consistent data as
 * if run in the one transaction. A helper that cannot start promptly (busy
 * pool, unsupported server) simply takes no jobs; the main transaction runs
 * whatever is left, so the result never depends on helpers being available.
 * `order` lists job indexes in the order to start them (longest first).
 */
export async function readSharedSnapshot<T extends readonly Job[]>(
  tx: Tx,
  jobs: T,
  {
    helpers = 2,
    order = jobs.map((_, i) => i),
    startWithinMs = 1_500,
  }: { helpers?: number; order?: number[]; startWithinMs?: number } = {},
): Promise<Results<T>> {
  const results: unknown[] = new Array(jobs.length);
  const running = new Set<Promise<unknown>>();
  let next = 0;
  let open = true;
  const pull = async (client: Tx) => {
    while (open && next < order.length) {
      const index = order[next++];
      const work = jobs[index](client).then((value) => {
        results[index] = value;
      });
      running.add(work);
      await work;
    }
  };

  let id: string | null = null;
  try {
    const [row] = await tx.$queryRaw<{ id: string }[]>`
      SELECT pg_export_snapshot() AS id`;
    id = snapshotId.test(row?.id ?? "") ? row.id : null;
  } catch {
    id = null; // Not supported: the main transaction reads everything.
  }
  if (id)
    for (let i = 0; i < helpers; i++) {
      const started = Date.now();
      void db()
        .$transaction(
          async (helper) => {
            await helper.$executeRawUnsafe(`SET TRANSACTION SNAPSHOT '${id}'`);
            if (Date.now() - started > startWithinMs) return;
            await pull(helper);
          },
          {
            isolationLevel: "RepeatableRead",
            maxWait: startWithinMs,
            timeout: 60_000,
          },
        )
        // Job failures surface through `running`; a helper that could not
        // start or import the snapshot is simply unused.
        .catch(() => undefined);
    }
  try {
    await pull(tx);
    // No job can start after the main transaction has drained the queue.
    await Promise.all(running);
  } finally {
    open = false;
  }
  return results as Results<T>;
}
