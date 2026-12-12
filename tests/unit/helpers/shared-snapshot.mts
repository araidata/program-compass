import assert from "node:assert/strict";
import {
  readSerially,
  readSharedSnapshot,
} from "../../../src/lib/server/shared-snapshot";
import type { Prisma } from "../../../src/generated/prisma/client";

const log: string[] = [];
const tx = (exportSnapshot: () => Promise<unknown>) =>
  ({ $queryRaw: exportSnapshot }) as unknown as Prisma.TransactionClient;
const jobs = ["a", "b", "c", "d"].map(
  (name, i) => async (client: Prisma.TransactionClient) => {
    log.push(name);
    await new Promise((r) => setTimeout(r, 4 - i));
    return { name, client };
  },
);

// Serial reads keep the original order on the one transaction.
const main = tx(async () => [{ id: "unused" }]);
const serial = await readSerially(main, jobs);
assert.deepEqual(log, ["a", "b", "c", "d"]);
assert.deepEqual(
  serial.map((r) => r.name),
  ["a", "b", "c", "d"],
);

// No snapshot support: the main transaction reads everything, results stay
// in job positions whatever the start order, and no helper is attempted
// (db() is never created: no database configuration exists here).
for (const exportSnapshot of [
  async () => {
    throw new Error("pg_export_snapshot unsupported");
  },
  async () => [{ id: "not a snapshot; DROP TABLE x" }],
]) {
  log.length = 0;
  const shared = await readSharedSnapshot(tx(exportSnapshot), jobs, {
    order: [3, 1, 0, 2],
  });
  assert.deepEqual(log, ["d", "b", "a", "c"]);
  assert.deepEqual(
    shared.map((r) => r.name),
    ["a", "b", "c", "d"],
  );
  assert.ok(shared.every((r) => r.client === shared[0].client));
}

// A failing read fails the capture, as a serial read would.
await assert.rejects(
  readSharedSnapshot(
    tx(async () => {
      throw new Error("unsupported");
    }),
    [async () => 1, async () => Promise.reject(new Error("read failed"))],
  ),
  /read failed/,
);
console.log("ok");
