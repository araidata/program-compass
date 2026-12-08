import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/server/db";
import { assistantTools } from "../src/lib/server/assistant-tools";
import {
  beginRun,
  finishRun,
  createConversation,
  createReference,
  saveProposal,
  getConversation,
} from "../src/lib/server/assistant-store";
import { loadAssistantSnapshot } from "../src/lib/server/assistant-acceptance";
import { allocateProposalIds } from "../src/lib/server/assistant-drafts";
import { evaluateProposal } from "../src/lib/domain/assistant-evaluation";
import { consumptionBudget } from "../src/lib/domain/assistant-policy";
const url = process.env.DATABASE_URL;
if (
  !url ||
  url !== process.env.DIRECT_URL ||
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  process.env.RUN_DATABASE_TESTS !== "true"
)
  throw new Error("Use isolated local database only");
const database = db();
let run: { id: string; leaseToken: string } | undefined;
try {
  const snapshot = await loadAssistantSnapshot();
  const conversation = await createConversation(
    "Tools synthetic " + randomUUID(),
  );
  const batch = allocateProposalIds(
    {
      version: 1,
      operations: ["one", "two"].map((id) => ({
        id,
        kind: "scenario" as const,
        recordId: null,
        dependsOn: [],
        values: {
          title: "Runtime scenario " + id,
          methodVersionId: snapshot.finance.methods[0].id,
          startYear: 2027,
          fiscalStartMonth: 10,
          currency: "USD",
          kind: "alternative-funding",
          source: "isolated",
          active: true,
          assumptions: "{}",
        },
      })),
    },
    null,
  );
  const evaluation = evaluateProposal(snapshot, batch);
  await saveProposal(
    conversation.id,
    0,
    batch,
    evaluation,
    evaluation.inputIdentity,
  );
  run = await beginRun(conversation.id, {
    model: "synthetic-tools-test",
    message: "Review",
  });
  const events: Record<string, unknown>[] = [];
  const tools = assistantTools(
    snapshot,
    conversation.id,
    async (event) => {
      events.push(event);
    },
    AbortSignal.timeout(30000),
    {
      revision: 1,
      runId: run.id,
      leaseToken: run.leaseToken,
      budget: consumptionBudget(true),
    },
  );
  const evaluate = tools.evaluate_plan.execute as (input: {
    scenarioIds: string[];
  }) => Promise<unknown>;
  await evaluate({ scenarioIds: [] });
  const saved = await getConversation(conversation.id);
  const actual = saved.evaluation as unknown as { scenarios: { id: string }[] };
  assert.ok(
    batch.operations.every((op) =>
      actual.scenarios.some((s) => s.id === op.createId),
    ),
    "Exploratory empty filter cannot erase full review effects",
  );
  const read = tools.read_records.execute as unknown as (input: {
    kind: "capability";
    offset: number;
    limit: number;
    ids: string[];
  }) => Promise<{
    complete: boolean;
    enterpriseTotal: number;
    matchedTotal: number;
    scope: string;
  }>;
  const page = await read({
    kind: "capability",
    offset: 0,
    limit: 1,
    ids: [snapshot.capabilities[0].id],
  });
  assert.equal(page.complete, true);
  assert.equal(page.matchedTotal, 1);
  assert.equal(page.enterpriseTotal, snapshot.capabilities.length);
  assert.equal(page.scope, "Filtered records");
  const privateText =
    "Synthetic private architecture decision forbids disclosing internal inventory details";
  await createReference({
    title: "Private reference",
    kind: "note",
    status: "ready",
    sections: [{ label: "Policy", text: privateText }],
  });
  const research = tools.research.execute as (input: {
    query: string;
  }) => Promise<unknown>;
  await assert.rejects(
    research({ query: privateText }),
    /public product terms|internal records/i,
  );
  assert.ok(!events.some((e) => e.type === "research-usage"));
  console.log(
    "Native runtime tools: full review despite exploratory filter, scoped coverage and private reference research guard passed",
  );
} finally {
  if (run) await finishRun(run.id, run.leaseToken, { status: "completed" });
  await database.$disconnect();
}
