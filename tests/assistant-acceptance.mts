import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type {
  ProposalBatch,
  ProposalOperation,
} from "../src/lib/domain/assistant";
import { evaluateProposal } from "../src/lib/domain/assistant-evaluation";
import {
  acceptProposal,
  loadAssistantSnapshot,
} from "../src/lib/server/assistant-acceptance";
import {
  createReference,
  beginRun,
  checkpointRun,
  finishRun,
  createConversation,
  getConversation,
  saveProposal,
} from "../src/lib/server/assistant-store";
import { db } from "../src/lib/server/db";
import { createBudgetPlan } from "../src/lib/server/budgets";
import { updateCapability } from "../src/lib/server/capabilities";
import { savePlanning } from "../src/lib/server/planning";

// Retain fixtures only in this disposable instance so the separate relational
// recovery rehearsal can verify these exact receipts, runs, estimates and drafts.
const url = process.env.DATABASE_URL;
if (
  !url ||
  url !== process.env.DIRECT_URL ||
  !["127.0.0.1", "localhost"].includes(new URL(url).hostname) ||
  process.env.DATABASE_ENVIRONMENT !== "development" ||
  process.env.RUN_DATABASE_TESTS !== "true"
)
  throw new Error("Use a dedicated isolated loopback test database.");
const uid = randomUUID();
const label = (name: string) => name + " " + uid;
const op = (
  id: string,
  kind: ProposalOperation["kind"],
  values: ProposalOperation["values"],
  rest: Partial<ProposalOperation> = {},
): ProposalOperation => ({
  id,
  kind,
  recordId: null,
  dependsOn: [],
  values,
  ...(rest.recordId ? {} : { createId: randomUUID() }),
  ...rest,
});
const client = db();
const store = async (
  id: string,
  proposal: ProposalBatch,
  operationIds?: string[],
  lease?: { id: string; leaseToken: string },
) => {
  const source = await loadAssistantSnapshot();
  const result = evaluateProposal(source, proposal, { operationIds });
  await saveProposal(
    id,
    proposal.version - 1,
    proposal,
    result,
    result.inputIdentity,
    lease,
  );
  return result;
};
try {
  const { id } = await createConversation(label("Review"));
  const run = await beginRun(id, {
    model: "test",
    message: "Plan investments",
    scope: { kind: "program" },
  });
  await assert.rejects(
    beginRun(id, { model: "test", message: "Second task" }),
    /active/i,
  );
  const step = {
    key: "step-1",
    kind: "model-step",
    payload: {
      messages: [
        {
          role: "assistant",
          content: [{ type: "text", text: "Reviewed 10 records." }],
        },
      ],
    },
  };
  const first = await checkpointRun(run.id, run.leaseToken, step);
  assert.equal(
    (await checkpointRun(run.id, run.leaseToken, step)).id,
    first.id,
  );
  await finishRun(run.id, run.leaseToken, {
    status: "interrupted",
    message: "Reviewed 10 records",
  });
  await assert.rejects(checkpointRun(run.id, run.leaseToken, step), /lease/i);
  const continuation = await beginRun(id, {
    model: "test",
    continueRun: run.id,
  });
  await finishRun(continuation.id, continuation.leaseToken, {
    status: "completed",
    message: "Review complete",
    usage: { tokens: 12 },
  });
  await createReference({
    kind: "note",
    status: "ready",
    title: label("Scope"),
    sections: [{ label: "Planning note", text: "Five fiscal years" }],
  });
  const persisted = await getConversation(id);
  assert.equal(persisted.messages.filter((m) => m.role === "user").length, 1);
  assert.equal(persisted.runs[0].checkpoints.length, 1);
  assert.equal(persisted.runs[1].continuedFrom, run.id);
  const plan =
    (await client.annualBudgetPlan.findFirst())?.id ??
    (await createBudgetPlan(null, 2026));
  const initial = await loadAssistantSnapshot();
  const teamId = initial.workforce.teams![0].id;
  const capability = initial.capabilities[0];
  const year = initial.finance.methods[0].values.planStartYear;
  const accountId = initial.finance.annualBudgets!.accounts.find(
    (a) => a.active,
  )!.id;
  const proposal: ProposalBatch = {
    version: 1,
    operations: [
      op("hire", "position", {
        title: label("Analyst"),
        teamId,
        productiveHours: 1300,
      }),
      op("sensor", "technology", {
        title: label("Sensor"),
        implementationCost: 20,
        annualLicenseCost: 35,
        annualOperatingCost: 0,
      }),
      op("gap", "issue", {
        title: label("Visibility gap"),
        capabilityIds: [capability.id],
      }),
      op(
        "work",
        "initiative",
        {
          title: label("Pilot"),
          technologyIds: ["draft:sensor"],
          issueIds: ["draft:gap"],
          positionIds: ["draft:hire"],
          capabilityIds: [capability.id],
          teamId,
          oneTimeCost: 10,
          recurringCost: 0,
        },
        {
          workBreakdown: [
            {
              deliverable: "Run test",
              quantity: 2,
              hoursPerUnit: 3,
              teamId,
              positionId: "draft:hire",
              frequency: "implementation",
              assumptions: "Two offices",
              uncertainty: "Access",
            },
          ],
        },
      ),
      op("goal", "objective", {
        title: label("Detection"),
        initiativeIds: ["draft:work"],
        capabilityIds: [capability.id],
      }),
      op(
        "assess",
        "capability",
        { description: "Reviewed in isolated integration" },
        { recordId: capability.id, revision: capability.revision },
      ),
      op("bau", "bau", {
        title: label("Review"),
        positionId: "draft:hire",
        hoursPerYear: 12,
      }),
      op("plan", "scenario", {
        title: label("Hiring alternative"),
        startYear: year,
      }),
      op("base", "scenario", { title: label("No headcount"), startYear: year }),
      op(
        "decide",
        "scenarioDecisions",
        {
          items: [
            {
              title: "Pilot",
              scenarioId: "draft:plan",
              initiativeId: "draft:work",
              positionId: null,
              technologyId: null,
              included: true,
              startDate: null,
              endDate: null,
            },
          ],
        },
        { recordId: "draft:plan" },
      ),
      op("request", "budgetLine", {
        planId: plan,
        accountId,
        worksheet: "Software and SaaS",
        title: label("Draft request"),
        requested: "20.00",
        technologyId: "draft:sensor",
        component: "resource-once",
      }),
    ],
  };
  const origin = await beginRun(id, {
    model: "test-model",
    message: "Stage proposals",
  });
  await store(id, proposal, undefined, origin);
  await finishRun(origin.id, origin.leaseToken, { status: "completed" });
  assert.equal(
    (
      await client.assistantProposal.findFirstOrThrow({
        where: { conversationId: id, version: 1 },
      })
    ).originRunId,
    origin.id,
  );
  const request = (version: number, operationIds: string[]) => ({
    version,
    operationIds,
    idempotencyKey: randomUUID(),
  });
  await assert.rejects(
    acceptProposal(id, request(1, ["work"]), null),
    /required|select/i,
  );
  assert.equal(
    await client.initiative.count({ where: { title: label("Pilot") } }),
    0,
  );
  await updateCapability(null, capability.id, {
    description: "Concurrent native edit",
    revision: capability.revision,
  });
  await assert.rejects(
    updateCapability(null, capability.id, {
      description: "Obsolete",
      revision: capability.revision,
    }),
    /changed/i,
  );
  await assert.rejects(
    acceptProposal(id, request(1, ["base"]), null),
    /changed|evaluat/i,
  );
  assert.equal((await getConversation(id)).revision, 1);
  proposal.version = 2;
  proposal.operations.find((o) => o.id === "assess")!.revision = (
    await loadAssistantSnapshot()
  ).capabilities.find((c) => c.id === capability.id)!.revision;
  const selection = request(2, [
    "work",
    "hire",
    "sensor",
    "gap",
    "plan",
    "base",
    "assess",
  ]);
  await store(id, proposal, selection.operationIds);
  const receipt = await acceptProposal(id, selection, null);
  assert.equal(receipt.originRunId, origin.id);
  assert.equal(receipt.model, "test-model");
  const event = await client.changeEvent.findFirstOrThrow({
    where: { entityId: id, action: "assistant.proposal.accepted" },
  });
  assert.deepEqual(
    [Object(event.details).originRunId, Object(event.details).model],
    [origin.id, "test-model"],
  );
  assert.equal(
    (
      await client.assistantProposal.findFirstOrThrow({
        where: { conversationId: id, version: 3 },
      })
    ).originRunId,
    origin.id,
  );
  assert.deepEqual(
    await acceptProposal(
      id,
      { ...selection, operationIds: [...selection.operationIds].reverse() },
      null,
    ),
    receipt,
  );
  await assert.rejects(
    acceptProposal(id, { ...selection, operationIds: ["base"] }, null),
    /key/i,
  );
  const remaining = await getConversation(id);
  assert.equal(remaining.revision, 3);
  assert.equal(remaining.evaluation, null);
  assert.equal(
    remaining.proposal!.operations.find((o) => o.id === "decide")!.recordId,
    receipt.recordIds.plan,
  );
  assert.deepEqual(
    remaining.proposal!.operations.find((o) => o.id === "goal")!.values
      .initiativeIds,
    [receipt.recordIds.work],
  );
  const rest = { ...remaining.proposal!, version: 4 };
  const evaluated = await store(id, rest);
  const accepted = await acceptProposal(
    id,
    request(
      4,
      rest.operations.map((o) => o.id),
    ),
    null,
  );
  for (const record of proposal.operations.filter((op) => !op.recordId)) {
    const nativeId =
      receipt.recordIds[record.id] ?? accepted.recordIds[record.id];
    assert.equal(
      nativeId,
      record.createId,
      "Native record must retain the exact reviewed ID: " + record.id,
    );
  }
  const actual = await loadAssistantSnapshot();
  const row = actual.planning.rows.find(
    (r) => r.id === receipt.recordIds.work,
  )!;
  assert.equal(row.values.effortHours, 6);
  assert.equal(row.estimationEvidence?.stale, false);
  assert.deepEqual(row.values.objectiveIds, [accepted.recordIds.goal]);
  assert.equal(
    actual.finance.rows.filter(
      (r) =>
        r.kind === "item" &&
        r.values.scenarioId === receipt.recordIds.plan &&
        r.values.initiativeId === row.id,
    ).length,
    1,
  );
  assert.equal(
    actual.finance.annualBudgets!.lines.find(
      (l) => l.id === accepted.recordIds.request,
    )!.approved,
    null,
  );
  assert.equal(
    actual.workforce.bauWork!.find((b) => b.id === accepted.recordIds.bau)!
      .positionId,
    receipt.recordIds.hire,
  );
  assert.deepEqual(
    (accepted.evaluation as typeof evaluated).scenarios.find(
      (s) => s.id === receipt.recordIds.plan,
    )?.annual,
    evaluated.scenarios.find((s) => s.id === receipt.recordIds.plan)?.annual,
  );
  await savePlanning(
    null,
    "initiative",
    row.id,
    row.values,
    row.revision,
    row.teamEfforts?.map((e) => ({ ...e, hours: 7 })),
  );
  assert.equal(
    (await loadAssistantSnapshot()).planning.rows.find((r) => r.id === row.id)
      ?.estimationEvidence?.stale,
    true,
  );
  assert.equal((await getConversation(id)).proposal!.operations.length, 0);
  // Both improvements initially have accepted implementation and monthly evidence.
  // Replace each estimate in a later review and reload the resulting native rows.
  const estimates = await createConversation(
    label("Replace accepted estimate"),
  );
  const installation = {
    deliverable: "Install",
    quantity: 2,
    hoursPerUnit: 12,
    teamId,
    assumptions: "Three unit installs",
    uncertainty: "Vendor estimate",
    frequency: "implementation" as const,
  };
  const monthly = {
    ...installation,
    deliverable: "Maintain",
    quantity: 1,
    hoursPerUnit: 2,
    frequency: "monthly" as const,
  };
  const original = ["install", "maintain"].map((key) =>
    op(
      key,
      "initiative",
      { title: label("Estimate " + key) },
      { workBreakdown: [installation, monthly] },
    ),
  );
  await store(estimates.id, { version: 1, operations: original });
  const initialEstimates = await acceptProposal(
    estimates.id,
    request(
      1,
      original.map((o) => o.id),
    ),
    null,
  );
  const installed = (await loadAssistantSnapshot()).planning.rows.find(
    (r) => r.id === initialEstimates.recordIds.install,
  )!;
  await savePlanning(
    null,
    "initiative",
    installed.id,
    installed.values,
    installed.revision,
    [
      ...installed.teamEfforts!,
      {
        ...installed.teamEfforts![0],
        positionId: receipt.recordIds.hire,
        hours: 6,
        notes: "Independent native estimate",
      },
    ],
  );
  const savedEstimates = await loadAssistantSnapshot();
  const edits = original.map((o) => {
    const previous = savedEstimates.planning.rows.find(
      (r) => r.id === initialEstimates.recordIds[o.id],
    )!;
    assert.equal(previous.values.effortHours, o.id === "install" ? 30 : 24);
    assert.equal(previous.values.recurringHoursPerMonth, 2);
    return op(
      "replace-" + o.id,
      "initiative",
      {},
      {
        recordId: previous.id,
        revision: previous.revision,
        workBreakdown: [o.id === "install" ? installation : monthly],
      },
    );
  });
  const updated = { version: 3, operations: edits };
  await store(estimates.id, updated);
  await acceptProposal(
    estimates.id,
    request(
      3,
      edits.map((o) => o.id),
    ),
    null,
  );
  const reloadedEstimates = await loadAssistantSnapshot();
  for (const o of edits) {
    const saved = reloadedEstimates.planning.rows.find(
      (r) => r.id === o.recordId,
    )!;
    const deployment = o.id === "replace-install";
    assert.equal(saved.values.effortHours, deployment ? 30 : null);
    assert.equal(saved.values.recurringHoursPerMonth, deployment ? null : 2);
    assert.deepEqual(
      saved.teamEfforts?.map((e) => e.hours).sort((a, b) => a - b),
      deployment ? [6, 24] : [],
    );
    if (deployment)
      assert.equal(
        saved.teamEfforts?.find(
          (line) => line.positionId === receipt.recordIds.hire,
        )?.notes,
        "Independent native estimate",
      );
    assert.equal(saved.estimationEvidence?.stale, false);
    assert.deepEqual(saved.estimationEvidence?.workBreakdown, o.workBreakdown);
  }
  const retryGraph = {
    version: 6,
    operations: [op("work", "objective", { title: label("Reused ID") })],
  };
  await assert.rejects(store(id, retryGraph), /already been accepted/i);

  // Saving the objective advances the linked initiative revision. A remaining
  // text-only patch must keep the new inverse link when it is later accepted.
  const inverse = await createConversation(label("Inverse link"));
  const priorWork = (await loadAssistantSnapshot()).planning.rows.find(
    (r) => r.id === row.id,
  )!;
  const linked = {
    version: 1,
    operations: [
      op("linked-objective", "objective", {
        title: label("Linked outcome"),
        initiativeIds: [row.id],
      }),
      op(
        "rename",
        "initiative",
        { title: label("Renamed pilot") },
        { recordId: row.id, revision: priorWork.revision },
      ),
    ],
  };
  await store(inverse.id, linked, ["linked-objective"]);
  const linkedReceipt = await acceptProposal(
    inverse.id,
    request(1, ["linked-objective"]),
    null,
  );
  const leftover = (await getConversation(inverse.id)).proposal!;
  const currentWork = (await loadAssistantSnapshot()).planning.rows.find(
    (r) => r.id === row.id,
  )!;
  assert.equal(leftover.operations[0].revision, currentWork.revision);
  await store(inverse.id, { ...leftover, version: 3 });
  await acceptProposal(inverse.id, request(3, ["rename"]), null);
  const renamed = (await loadAssistantSnapshot()).planning.rows.find(
    (r) => r.id === row.id,
  )!;
  assert.ok(
    (renamed.values.objectiveIds as string[]).includes(
      linkedReceipt.recordIds["linked-objective"],
    ),
  );

  // Two equal improvements compete for a single month of capacity. The
  // reserved identity that breaks their tie must survive the native save.
  const tie = await createConversation(label("Capacity tie"));
  const pillarId = initial.workforce.teams![0].pillarId;
  const team = await client.organizationalFunction.create({
    data: { name: label("Tie capacity"), pillarId },
  });
  await client.position.create({
    data: {
      title: label("Tie specialist"),
      status: "filled",
      pillarId,
      teamId: team.id,
      productiveHours: 1200,
      fte: 1,
    },
  });
  const [earlyId, lateId] = [randomUUID(), randomUUID()].sort();
  const dates = {
    teamId: team.id,
    effortHours: 100,
    startDate: "2026-10-01",
    endDate: "2027-09-30",
  };
  const ties: ProposalBatch = {
    version: 1,
    operations: [
      op(
        "alpha",
        "initiative",
        { ...dates, title: label("Alpha") },
        { createId: lateId },
      ),
      op(
        "zulu",
        "initiative",
        { ...dates, title: label("Zulu") },
        { createId: earlyId },
      ),
      op("tied", "scenario", {
        title: label("Equal priorities"),
        startYear: 2027,
      }),
      op(
        "include",
        "scenarioDecisions",
        {
          items: ["alpha", "zulu"].map((key) => ({
            title: key,
            scenarioId: "draft:tied",
            initiativeId: "draft:" + key,
            technologyId: null,
            positionId: null,
            included: true,
            startDate: null,
            endDate: null,
          })),
        },
        { recordId: "draft:tied" },
      ),
    ],
  };
  const beforeTie = await store(tie.id, ties);
  const tieReceipt = await acceptProposal(
    tie.id,
    request(
      1,
      ties.operations.map((o) => o.id),
    ),
    null,
  );
  const tieId = tieReceipt.recordIds.tied;
  const tieTimes = (evaluation: typeof beforeTie) =>
    evaluation.scenarios
      .find((s) => s.id === tieId)!
      .improvements.map((i) => [i.id, i.start, i.end]);
  const previewTimes = tieTimes(beforeTie);
  assert.equal(
    previewTimes.find((values) => values[0] === earlyId)?.[1],
    "2026-10-01",
  );
  assert.equal(
    previewTimes.find((values) => values[0] === lateId)?.[1],
    "2026-11-01",
  );
  assert.deepEqual(
    tieTimes(tieReceipt.evaluation as typeof beforeTie),
    previewTimes,
  );
  // Deliberately fail the second native write to prove the first write and both
  // native audit entries roll back. Index only matches this test's random title.
  const rollback = await createConversation(label("Rollback"));
  const title = label("Duplicate");
  const index = "assistant_rollback_" + uid.replaceAll("-", "");
  await client.$executeRawUnsafe(
    'CREATE UNIQUE INDEX "' +
      index +
      '" ON "BusinessObjective" ("title") WHERE "title" = ' +
      "'" +
      title +
      "'",
  );
  try {
    const batch = {
      version: 1,
      operations: [
        op("one", "objective", { title }),
        op("two", "objective", { title }),
      ],
    };
    await store(rollback.id, batch);
    const before = await client.changeEvent.count();
    await assert.rejects(
      acceptProposal(rollback.id, request(1, ["one", "two"]), null),
      /unique/i,
    );
    assert.equal(await client.businessObjective.count({ where: { title } }), 0);
    assert.equal(await client.changeEvent.count(), before);
    assert.equal((await getConversation(rollback.id)).receipts.length, 0);
    assert.equal((await getConversation(rollback.id)).revision, 1);
  } finally {
    await client.$executeRawUnsafe('DROP INDEX "' + index + '"');
  }
  console.log(
    "PASS checkpoint continuation, references, dependencies, stale workspace/assessment, partial and repeated acceptance, all ten native operation types, actual scenario figures, estimation drift, rollback",
  );
} finally {
  await client.$disconnect();
}
