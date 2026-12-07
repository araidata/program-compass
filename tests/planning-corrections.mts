import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/server/db";
import { seedFoundation } from "../scripts/seed-foundation";
import {
  createScenario,
  loadFinance,
  saveFinance,
  saveScenarioDecisions,
  deleteFinance,
} from "../src/lib/server/finance";
import { loadWorkforce } from "../src/lib/server/workforce";
import { loadPlanning } from "../src/lib/server/planning";
import { scenarioReport } from "../src/lib/domain/finance";
import { scenarioSchedule } from "../src/lib/domain/scenario-schedule";
import { emptyWorkforceConfiguration } from "../src/lib/domain/workforce-configuration";
import { evaluateProposal } from "../src/lib/domain/assistant-evaluation";
import { loadAssistantSnapshot } from "../src/lib/server/assistant-acceptance";
import {
  createConversation,
  getConversation,
  saveProposal,
} from "../src/lib/server/assistant-store";
import { readScenarioAssumptions } from "../src/lib/domain/scenario-assumptions";
const url = process.env.DATABASE_URL;
const configure = (request: Request) => fetch(request);
const refresh = (request: Request) => fetch(request);
if (
  !url ||
  !["127.0.0.1", "localhost"].includes(new URL(url).hostname) ||
  process.env.RUN_DATABASE_TESTS !== "true"
)
  throw Error("Isolated local database required");
const client = db(),
  uid = randomUUID(),
  scenarios: string[] = [];
const request = (path: string, body: unknown) =>
  new Request("http://127.0.0.1:3100" + path, {
    method: path.includes("configuration") ? "PATCH" : "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://127.0.0.1:3100",
    },
    body: JSON.stringify(body),
  });
let originalConfig: unknown,
  conversationId = "";
try {
  await seedFoundation(client);
  const settings = await client.applicationSettings.findUniqueOrThrow({
    where: { id: "application" },
  });
  originalConfig = settings.workforceConfiguration;
  const pillar = await client.pillar.findFirstOrThrow({
    where: { key: "secops" },
  });
  await client.position.create({
    data: {
      id: "scope-internal-" + uid,
      title: "Synthetic internal",
      pillarId: pillar.id,
      status: "filled",
      fte: 1,
      annualCost: 100000,
      productiveHours: 1200,
    },
  });
  await client.position.create({
    data: {
      id: "scope-external-" + uid,
      title: "Synthetic unrelated",
      status: "filled",
      fte: 1,
      annualCost: 900000,
      productiveHours: 1500,
    },
  });
  const values = {
    ...((originalConfig as object) ?? emptyWorkforceConfiguration),
    defaultPlanningBoundary: { kind: "pillar", id: pillar.id },
  };
  const configResult = await configure(
    request("/api/workforce/configuration", {
      values,
      revision: settings.updatedAt.toISOString(),
    }),
  );
  assert.equal(configResult.status, 200);
  const created = await createScenario(null, {
    title: "Native three " + uid,
    startingPoint: "Custom Selection",
    startYear: 2027,
    sourceId: null,
    horizonYears: 3,
  });
  scenarios.push(created.id);
  const data = await loadFinance(),
    workforce = (await loadWorkforce())!,
    planning = await loadPlanning(),
    row = data.rows.find((r) => r.id === created.id)!;
  assert.equal(row.values.fiscalStartMonth, 10);
  assert.equal(readScenarioAssumptions(row.values.assumptions).horizonYears, 3);
  const report = scenarioReport(data, planning, workforce, [], row),
    schedule = scenarioSchedule(data, planning, workforce, [], row, report);
  assert.equal(report.annual.length, 3);
  assert.equal(report.annual[0].total, "100000.00");
  assert.equal(schedule.months.length, 36);
  assert.equal(schedule.resources.length, 1);
  assert.equal(schedule.staffing.filled, 1);
  await assert.rejects(
    saveFinance(null, "budget", null, {
      title: "Outside",
      scenarioId: created.id,
      year: 2030,
      amount: "1.00",
      source: "",
    }),
    /selected plan|horizon/,
  );
  await saveFinance(null, "budget", null, {
    title: "Inside",
    scenarioId: created.id,
    year: 2029,
    amount: "1.00",
    source: "",
  });
  const current = await client.planningScenario.findUniqueOrThrow({
    where: { id: created.id },
  });
  await assert.rejects(
    saveScenarioDecisions(null, created.id, {
      revision: current.updatedAt.toISOString(),
      items: [],
      budgets: [],
      assumptions: JSON.stringify({
        horizonYears: 2,
        planningBoundary: { kind: "pillar", id: pillar.id },
      }),
    }),
    /horizon/,
  );
  const duplicate = await createScenario(null, {
    title: "Duplicate " + uid,
    startingPoint: "Duplicate Existing Scenario",
    startYear: 2030,
    sourceId: created.id,
    horizonYears: 5,
  });
  scenarios.push(duplicate.id);
  assert.equal(
    (
      await client.planningScenario.findUniqueOrThrow({
        where: { id: duplicate.id },
      })
    ).assumptions,
    current.assumptions,
  );
  conversationId = (await createConversation("Refresh " + uid)).id;
  const snapshot = await loadAssistantSnapshot();
  const batch = {
    version: 1,
    operations: [
      {
        id: "draft-plan",
        kind: "scenario" as const,
        recordId: null,
        createId: randomUUID(),
        dependsOn: [],
        values: {
          title: "Keep this plan",
          startYear: 2027,
          source: "Keep this narrative",
        },
      },
    ],
  };
  const evaluation = evaluateProposal(snapshot, batch);
  await saveProposal(
    conversationId,
    0,
    batch,
    evaluation,
    evaluation.inputIdentity,
  );
  const invoke = (version: number, previewOnly = false) =>
    refresh(
      request("/api/assistant/" + conversationId + "/refresh", {
        version,
        horizonYears: 3,
        previewOnly,
      }),
    );
  const preview = await invoke(1, true);
  assert.equal(preview.status, 200);
  assert.equal((await getConversation(conversationId)).revision, 1);
  const saved = await invoke(1);
  assert.equal(saved.status, 200);
  const c = (await saved.json()).data;
  assert.equal(c.revision, 2);
  assert.equal(c.proposal.operations[0].createId, batch.operations[0].createId);
  assert.equal(c.proposal.operations[0].values.source, "Keep this narrative");
  assert.equal(
    c.evaluation.scenarios.find(
      (s: { title: string }) => s.title === "Keep this plan",
    ).annual.length,
    3,
  );
  assert.equal(
    await client.assistantProposal.count({ where: { conversationId } }),
    2,
  );
  assert.equal((await invoke(1)).status, 409);
  assert.equal(
    await client.assistantReceipt.count({ where: { conversationId } }),
    0,
  );
  console.log(
    "Planning corrections native integration PASS: 3-year persistence, scoped finance/capacity, duplicate preservation, out-of-horizon rejection, refresh preview/version history/stale rejection/no acceptance.",
  );
} finally {
  if (conversationId) {
    await client.assistantProposal.deleteMany({ where: { conversationId } });
    await client.assistantConversation.delete({
      where: { id: conversationId },
    });
  }
  for (const id of scenarios.reverse())
    await deleteFinance(null, "scenario", id);
  if (originalConfig !== undefined)
    await client.applicationSettings.update({
      where: { id: "application" },
      data: { workforceConfiguration: originalConfig as never },
    });
  await client.position.deleteMany({
    where: { id: { in: ["scope-internal-" + uid, "scope-external-" + uid] } },
  });
  await client.$disconnect();
}
