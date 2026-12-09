import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { db } from "../src/lib/server/db";
import {
  loadAssistantSnapshot,
  acceptProposal,
} from "../src/lib/server/assistant-acceptance";
import {
  createConversation,
  saveProposal,
  beginRun,
  finishRun,
} from "../src/lib/server/assistant-store";
import { allocateProposalIds } from "../src/lib/server/assistant-drafts";
import { evaluateProposal } from "../src/lib/domain/assistant-evaluation";
const url = process.env.DATABASE_URL;
if (
  !url ||
  url !== process.env.DIRECT_URL ||
  !["127.0.0.1", "localhost"].includes(new URL(url).hostname) ||
  process.env.RUN_DATABASE_TESTS !== "true"
)
  throw new Error("Isolated local PostgreSQL only");
const database = db();
async function proposal() {
  const c = await createConversation("Concurrent synthetic " + randomUUID());
  const batch = allocateProposalIds(
    {
      version: 1,
      operations: [
        {
          id: "goal",
          kind: "objective",
          recordId: null,
          dependsOn: [],
          values: {
            title: "Concurrent objective " + randomUUID(),
            desiredOutcome: "A measurable synthetic outcome",
          },
        },
      ],
    },
    null,
  );
  const s = await loadAssistantSnapshot();
  const e = evaluateProposal(s, batch);
  await saveProposal(c.id, 0, batch, e, e.inputIdentity);
  return {
    c,
    batch,
    request: {
      version: 1,
      operationIds: ["goal"],
      idempotencyKey: randomUUID(),
    },
  };
}
try {
  await database.assistantRun.updateMany({
    where: { model: "synthetic-test", status: "running" },
    data: { status: "interrupted", leaseHash: null, leaseUntil: null },
  });
  const version = await database.$queryRaw<
    { version: string }[]
  >`SELECT version()`;
  assert.match(version[0].version, /PostgreSQL 17/);
  const first = await proposal();
  const results = await Promise.all([
    acceptProposal(first.c.id, first.request, null),
    acceptProposal(first.c.id, first.request, null),
  ]);
  assert.deepEqual(results[0], results[1]);
  assert.equal(
    await database.assistantReceipt.count({
      where: { conversationId: first.c.id },
    }),
    1,
  );
  assert.equal(
    await database.businessObjective.count({
      where: { id: first.batch.operations[0].createId },
    }),
    1,
  );
  const second = await proposal();
  const competing = await Promise.allSettled([
    acceptProposal(second.c.id, second.request, null),
    acceptProposal(
      second.c.id,
      { ...second.request, idempotencyKey: randomUUID() },
      null,
    ),
  ]);
  assert.equal(competing.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    await database.assistantReceipt.count({
      where: { conversationId: second.c.id },
    }),
    1,
  );
  const third = await proposal();
  const writer = new pg.Client({ connectionString: url });
  await writer.connect();
  await writer.query("BEGIN");
  await writer.query("SELECT pg_advisory_xact_lock(731245,2)");
  const attempt = acceptProposal(third.c.id, third.request, null);
  const settled = attempt.then(
    () => "accepted",
    (error) => String(error.message),
  );
  await writer.query(
    'UPDATE "BusinessObjective" SET rationale=$1, "updatedAt"=CURRENT_TIMESTAMP WHERE id=$2',
    ["Synthetic concurrent revision", results[0].recordIds.goal],
  );
  await writer.query("COMMIT");
  await writer.end();
  const outcome = await settled;
  assert.match(outcome, /changed|evaluat/i);
  assert.equal(
    await database.assistantReceipt.count({
      where: { conversationId: third.c.id },
    }),
    0,
  );
  const conversations = await Promise.all([
    createConversation("Rate test 1"),
    createConversation("Rate test 2"),
    createConversation("Rate test 3"),
  ]);
  const active: { id: string; leaseToken: string }[] = [];
  try {
    active.push(
      await beginRun(conversations[0].id, {
        model: "synthetic-test",
        message: "One",
      }),
    );
    active.push(
      await beginRun(conversations[1].id, {
        model: "synthetic-test",
        message: "Two",
      }),
    );
    await assert.rejects(
      beginRun(conversations[2].id, {
        model: "synthetic-test",
        message: "Three",
      }),
      /workspace|concurrent|limit/i,
    );
  } finally {
    for (const r of active)
      await finishRun(r.id, r.leaseToken, { status: "completed" });
    await database.assistantRun.updateMany({
      where: {
        conversationId: { in: conversations.map((c) => c.id) },
        status: "running",
      },
      data: { status: "interrupted", leaseHash: null, leaseUntil: null },
    });
  }
  console.log(
    "Native PostgreSQL 17: concurrent identical retry, competing acceptances and stale-input race passed",
  );
} finally {
  await database.$disconnect();
}
