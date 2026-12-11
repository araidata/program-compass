import assert from "node:assert/strict";
import test from "node:test";
import {
  prepareProposal,
  evaluateProposal,
  snapshotIdentity,
} from "../../src/lib/domain/assistant-evaluation";
import { defaultMethods } from "../../src/lib/domain/methods";
import { scenarioReport } from "../../src/lib/domain/finance";
import { scenarioSchedule } from "../../src/lib/domain/scenario-schedule";
import type {
  AssistantSnapshot,
  ProposalOperation,
  ProposalBatch,
} from "../../src/lib/domain/assistant";
function snapshot(): AssistantSnapshot {
  return {
    planning: {
      rows: [],
      options: {
        functions: [],
        capabilities: [],
        positions: [],
        objectives: [],
      },
    },
    workforce: {
      positions: [],
      ownership: [],
      pillars: [{ id: "pillar", key: "secops", name: "Operations" }],
      teams: [
        {
          id: "unit",
          pillarId: "pillar",
          name: "Engineering",
          active: true,
          description: "",
          revision: "t1",
          responsibilityCount: 0,
        },
      ],
      jobGrades: [
        {
          code: "A",
          annualSalary: 100000,
          sortOrder: 1,
          revision: "g1",
          positionCount: 0,
        },
      ],
      defaultProductiveHours: 1200,
    },
    context: { positions: [], objectives: [], profile: null, threats: [] },
    capabilities: [],
    finance: { rows: [], methods: [defaultMethods] },
  };
}

test("draft calculations disclose initiatives not evaluated by any scenario", () => {
  const evaluation = evaluateProposal(snapshot(), {
    version: 1,
    operations: [
      op("uncovered", "initiative", {
        title: "Uncovered initiative",
        effortHours: 100,
      }),
    ],
  });
  assert.equal(evaluation.coverage.affectedImprovementIds.length, 1);
  assert.equal(evaluation.coverage.uncoveredImprovementIds.length, 1);
  assert.equal(evaluation.coverage.complete, false);
});

test("empty Test scenarios and BAU changes cannot certify an uncovered portfolio", () => {
  const source = prepareProposal(snapshot(), {
    version: 1,
    operations: [
      op(
        "person",
        "position",
        { title: "Proposed specialist", teamId: "unit", fte: 1 },
        { createId: "5f27adad-1f27-4c87-8e88-20d2dbd22501" },
      ),
      op(
        "saved",
        "initiative",
        { title: "Existing work", teamId: "unit", effortHours: 100 },
        { createId: "5f27adad-1f27-4c87-8e88-20d2dbd22502" },
      ),
    ],
  }).snapshot;
  const work = source.planning.rows.find((r) => r.kind === "initiative")!;
  const person = source.workforce.positions[0];
  const empty = evaluateProposal(source, {
    version: 1,
    operations: [op("test", "scenario", { title: "Test" })],
  });
  assert.equal(empty.coverage.complete, false);
  const changed = evaluateProposal(source, {
    version: 1,
    operations: [
      op("test", "scenario", { title: "Test" }),
      op("bau", "bau", {
        positionId: person.id,
        title: "New BAU",
        hoursPerYear: 1200,
        active: true,
        notes: "Measured annual work",
      }),
    ],
  });
  assert.ok(changed.coverage.affectedImprovementIds.includes(work.id));
  assert.ok(changed.coverage.uncoveredImprovementIds.includes(work.id));
  assert.equal(changed.coverage.complete, false);
});

test("AI scenarios honor an explicit three-year October planning period", () => {
  const input = snapshot();
  const result = evaluateProposal(input, {
    version: 1,
    operations: [
      op("three", "scenario", {
        title: "Three-year strategy",
        startYear: 2027,
        assumptions: JSON.stringify({ horizonYears: 3 }),
      }),
    ],
  }).scenarios[0];
  assert.equal(result.start, "2026-10-01");
  assert.equal(result.end, "2029-09-30");
  assert.equal(result.annual.length, 3);
  assert.equal(result.staffing.length, 3);
});
function op(
  id: string,
  kind: ProposalOperation["kind"],
  values: ProposalOperation["values"],
  extra: Partial<ProposalOperation> = {},
): ProposalOperation {
  return { id, kind, recordId: null, dependsOn: [], values, ...extra };
}
const pack = {
  deliverable: "Pilot",
  quantity: 2,
  hoursPerUnit: 10,
  teamId: "unit",
  positionId: "draft:hire",
  assumptions: "Two sites",
  uncertainty: "Site complexity",
  frequency: "implementation" as const,
};
const work = op(
  "work",
  "initiative",
  {
    title: "Deploy",
    effortHours: 900,
    technologyIds: ["draft:sensor"],
    startDate: "2026-10-01",
    endDate: "2027-09-30",
    oneTimeCost: 100,
    recurringCost: 0,
  },
  {
    workBreakdown: [
      pack,
      { ...pack, deliverable: "Rollout", quantity: 3 },
      { ...pack, frequency: "monthly", quantity: 1, hoursPerUnit: 2 },
    ],
  },
);
const choice = (id: string) => ({
  title: id,
  initiativeId: "draft:" + id,
  positionId: null,
  technologyId: null,
  included: true,
  startDate: null,
  endDate: null,
  source: "Planner",
  deferral: "",
  scenarioId: "draft:plan",
});
const batch: ProposalBatch = {
  version: 3,
  operations: [
    op(
      "select",
      "scenarioDecisions",
      { items: [choice("work"), choice("follow")] },
      { recordId: "draft:plan" },
    ),
    op("goal", "objective", {
      title: "Detect intrusions",
      initiativeIds: ["draft:work"],
      priority: 5,
    }),
    work,
    op("follow", "initiative", {
      title: "Extend coverage",
      technologyIds: ["draft:sensor"],
      effortHours: 20,
      teamId: "unit",
      positionIds: ["draft:hire"],
      oneTimeCost: 0,
      recurringCost: 0,
    }),
    op("plan", "scenario", { title: "Hiring alternative" }),
    op("hire", "position", {
      title: "Engineer",
      teamId: "unit",
      jobGradeCode: "A",
      startYear: 2027,
    }),
    op("sensor", "technology", {
      title: "Sensor",
      annualLicenseCost: 1200,
      annualOperatingCost: 0,
      implementationCost: 500,
    }),
    op("base", "scenario", { title: "No headcount" }),
  ],
};
test("connected estimates replace summary hours, preserve recurring ownership, and synchronize inverse links", () => {
  const before = snapshot(),
    copy = structuredClone(before);
  const prepared = prepareProposal(before, batch);
  assert.deepEqual(before, copy);
  const initiative = prepared.snapshot.planning.rows.find(
    (r) => r.id === "draft:work",
  )!;
  assert.equal(initiative.values.effortHours, 50);
  assert.equal(initiative.values.recurringHoursPerMonth, 2);
  assert.equal(initiative.values.teamId, "unit");
  assert.equal(initiative.teamEfforts?.[0].hours, 50);
  assert.deepEqual(initiative.values.objectiveIds, ["draft:goal"]);
  assert.equal(prepared.snapshot.workforce.positions[0].annualCost, 130450);
  assert.equal(prepared.snapshot.workforce.positions[0].pillarId, "pillar");
  assert.equal(prepared.snapshot.workforce.bauWork?.length ?? 0, 0);
});
test("native report and staffing determine the FY outlook and unique requirements", () => {
  const input = snapshot();
  const result = evaluateProposal(input, batch, {
    calculatedAt: "2026-12-07T00:00:00Z",
  });
  const hiring = result.scenarios.find((r) => r.id === "draft:plan")!,
    base = result.scenarios.find((r) => r.id === "draft:base")!;
  const overlay = prepareProposal(input, batch).snapshot;
  const row = overlay.finance.rows.find((r) => r.id === hiring.id)!;
  const report = scenarioReport(
    overlay.finance,
    overlay.planning,
    overlay.workforce,
    overlay.capabilities,
    row,
  );
  const schedule = scenarioSchedule(
    overlay.finance,
    overlay.planning,
    overlay.workforce,
    overlay.capabilities,
    row,
    report,
  );
  assert.equal(hiring.annual[0].end, "2027-09-30");
  assert.equal(hiring.annual[0].knownCost, report.annual[0].total);
  assert.equal(hiring.annual[0].completed, schedule.annual[0].completed);
  assert.equal("maturity" in hiring, false);
  assert.equal(
    hiring.requirements.filter((r) => r.id === "draft:sensor").length,
    1,
  );
  assert.equal(
    hiring.requirements.filter((r) => r.id === "draft:hire").length,
    1,
  );
  assert.equal(base.requirements.length, 0);
  assert.ok(
    hiring.improvements.some((i) => i.id === "draft:work" && i.feasible),
  );
  assert.equal(result.inputIdentity, snapshotIdentity(input));
  assert.equal(result.version, 3);
  assert.ok(result.comparison.length >= 2);
});
test("unknown grade compensation and missing labor stay visible", () => {
  const input = snapshot();
  const graph: ProposalBatch = {
    version: 1,
    operations: batch.operations.map((o) =>
      o.id === "hire"
        ? { ...o, values: { ...o.values, jobGradeCode: null } }
        : o,
    ),
  };
  const result = evaluateProposal(input, graph);
  assert.ok(
    result.scenarios.find((r) => r.id === "draft:plan")!.unknowns.length,
  );
});
test("protected approvals, unauthorized schedule overrides and invalid links are rejected before native writes", () => {
  const input = snapshot();
  for (const operation of [
    op("a", "initiative", { title: "A", investmentState: "approved" }),
    op("a", "position", { title: "A", status: "filled" }),
    op("a", "scenario", {
      title: "A",
      assumptions: JSON.stringify({ scheduling: { productiveHours: 2000 } }),
    }),
    op("a", "objective", { title: "A", initiativeIds: ["ghost"] }),
    op("a", "issue", { title: "A", risk: "invented" }),
    op("a", "scenario", { title: "A", evidenceStatus: "approved" }),
    op("a", "budgetLine", { approved: "100.00" }),
  ])
    assert.throws(() =>
      prepareProposal(input, { version: 1, operations: [operation] }),
    );
});
test("edits merge with native fields and verify source revisions", () => {
  const input = prepareProposal(snapshot(), {
    version: 1,
    operations: [
      op("x", "issue", { title: "Original", description: "Keep this" }),
    ],
  }).snapshot;
  const current = input.planning.rows[0];
  current.id = "old";
  current.revision = "r1";
  const patch = op(
    "edit",
    "issue",
    { title: "Changed" },
    { recordId: "old", revision: "r1" },
  );
  assert.equal(
    prepareProposal(input, { version: 1, operations: [patch] }).operations[0]
      .values.description,
    "Keep this",
  );
  assert.throws(
    () =>
      prepareProposal(input, {
        version: 1,
        operations: [{ ...patch, revision: "outdated" }],
      }),
    /changed|revision|stale/i,
  );
});

test("rounds financial and labor inputs to the native stored precision before evaluating", () => {
  const input = snapshot();
  const graph = {
    version: 1,
    operations: [
      op("i", "initiative", {
        title: "Work",
        oneTimeCost: 100.015,
        recurringHoursPerMonth: 3.445,
        effortHours: 4.11115,
      }),
      op("b", "bau", {
        title: "Triage",
        positionId: "draft:p",
        hoursPerYear: 120.125,
      }),
      op("p", "position", { title: "Engineer", productiveHours: 1550.125 }),
    ],
  };
  const { operations } = prepareProposal(input, graph);
  assert.equal(
    operations.find((o) => o.id === "i")?.values.oneTimeCost,
    100.02,
  );
  assert.equal(
    operations.find((o) => o.id === "i")?.values.recurringHoursPerMonth,
    3.45,
  );
  assert.equal(
    operations.find((o) => o.id === "i")?.values.effortHours,
    4.1112,
  );
  assert.equal(
    operations.find((o) => o.id === "b")?.values.hoursPerYear,
    120.13,
  );
  assert.equal(
    operations.find((o) => o.id === "p")?.values.productiveHours,
    1550.13,
  );
});
test("the same position-owned operation cannot be both a recurring package and BAU", () => {
  const graph = {
    ...batch,
    operations: [
      ...batch.operations,
      op("bau", "bau", {
        title: "Pilot",
        positionId: "draft:hire",
        hoursPerYear: 24,
      }),
    ],
  };
  assert.throws(
    () => prepareProposal(snapshot(), graph),
    /ongoing|recurring|BAU/i,
  );
});
test("unknown organization capacity stays unvalidated", () => {
  const s = snapshot();
  s.workforce.defaultProductiveHours = null;
  const result = evaluateProposal(s, batch);
  assert.ok(
    result.scenarios
      .find((r) => r.id === "draft:plan")!
      .unknowns.some((m) => m.includes("Capacity remains unknown")),
  );
});
test("snapshots with unordered relationship reads retain one identity, changed estimates invalidate it", () => {
  const s = prepareProposal(snapshot(), batch).snapshot;
  const same = structuredClone(s);
  same.planning.rows.reverse();
  same.context.positions.reverse();
  same.workforce.positions.reverse();
  assert.equal(snapshotIdentity(s), snapshotIdentity(same));
  same.workforce.positions[0].productiveHours = 75;
  assert.notEqual(snapshotIdentity(s), snapshotIdentity(same));
});
test("native draft budget worksheet prices and funding coverage apply to the linked initiative", () => {
  const s = snapshot();
  s.finance.annualBudgets = {
    policy: "annual-budget-v1-fixed-fiscal",
    plans: [
      {
        id: "fy27",
        label: "2027",
        periodStart: "2026-10-01",
        periodEnd: "2027-09-30",
        currency: "USD",
        status: "Draft",
        revision: "r",
      },
    ],
    accounts: [
      {
        id: "train",
        name: "Training",
        code: "T",
        worksheet: "Training",
        active: true,
        sortOrder: 0,
      },
    ],
    lines: [],
  };
  const graph = {
    ...batch,
    operations: [
      ...batch.operations,
      op("request", "budgetLine", {
        planId: "fy27",
        worksheet: "Training",
        accountId: "train",
        title: "Training",
        initiativeId: "draft:work",
        details: { training: "Workshop", quantity: 2, costCents: 2050 },
      }),
    ],
  };
  const overlay = prepareProposal(s, graph).snapshot;
  assert.equal(overlay.finance.annualBudgets!.lines[0].requested, "41.00");
  assert.equal(
    evaluateProposal(s, graph).scenarios.find((r) => r.id === "draft:plan")!
      .annual[0].coverage.draft,
    "41.00",
  );
});
test("workforce views and budget feasibility agree with the native row estimates", () => {
  const overlay = prepareProposal(snapshot(), batch).snapshot;
  assert.equal(
    overlay.workforce.teamEfforts?.find((e) => e.initiativeId === "draft:work")
      ?.hours,
    50,
  );
  assert.equal(overlay.workforce.jobGrades?.[0].positionCount, 1);
});

test("later inverse links do not leak forward IDs into earlier native writes", () => {
  const graph = {
    version: 1,
    operations: [
      op("issue", "issue", { title: "Coverage gap" }),
      op("fix", "initiative", { title: "Fix gap", issueIds: ["draft:issue"] }),
      op("s", "scenario", { title: "Plan" }),
      op(
        "d",
        "scenarioDecisions",
        {
          assumptions: JSON.stringify({
            scheduling: { improvements: { "draft:fix": { priority: 5 } } },
          }),
        },
        { recordId: "draft:s" },
      ),
    ],
  };
  const prepared = prepareProposal(snapshot(), graph);
  assert.deepEqual(
    prepared.operations.find((o) => o.id === "issue")!.values.initiativeIds,
    [],
  );
  assert.deepEqual(
    JSON.parse(
      String(prepared.operations.find((o) => o.id === "s")!.values.assumptions),
    ),
    { fundingLimitBasis: "new-investment" },
  );
  assert.deepEqual(
    prepared.snapshot.planning.rows.find((r) => r.id === "draft:issue")!.values
      .initiativeIds,
    ["draft:fix"],
  );
});
test("evaluated plans preserve manual assessments without automated maturity forecasts", () => {
  const s = snapshot();
  s.capabilities = [
    {
      id: "c",
      code: "C",
      groupCode: "GV",
      name: "C",
      description: null,
      applicable: true,
      currentLevel: 1,
      targetLevel: 3,
      confidence: null,
      rationale: null,
      reviewState: "draft",
      targetDate: null,
      accountableFunctionId: null,
      accountableFunctionName: null,
      assessedAt: null,
      assessedByName: null,
      pillarKeys: [],
      indicators: [],
    },
  ];
  const result = evaluateProposal(s, batch);
  for (const row of result.scenarios) {
    assert.equal("maturity" in row, false);
    assert.equal(row.annual[0].gaps[0].actual, 1);
    assert.equal(s.capabilities[0].currentLevel, 1);
    assert.equal(s.capabilities[0].targetLevel, 3);
  }
});

test("removing an objective restores the assessed domain's own timing and review provenance", () => {
  const s = snapshot();
  const cap = {
    id: "c",
    code: "C",
    groupCode: "GV",
    name: "C",
    description: null,
    applicable: true,
    currentLevel: 1,
    targetLevel: 3,
    confidence: null,
    rationale: null,
    reviewState: "draft" as const,
    targetDate: "2027-09-30",
    targetPeriod: "FY2027",
    targetSource: "objective" as const,
    recordedTargetPeriod: "FY2029",
    recordedTargetDate: "2029-09-30",
    revision: "2026-12-07T01:00:00.000Z",
    accountableFunctionId: null,
    accountableFunctionName: null,
    assessedAt: null,
    assessedByName: null,
    pillarKeys: [],
    indicators: [],
  };
  s.capabilities = [cap];
  const current = prepareProposal(s, {
    version: 1,
    operations: [
      op("goal", "objective", {
        title: "Protect",
        targetPeriod: "FY2027",
      }),
      op(
        "delivery",
        "initiative",
        {
          title: "Delivery",
          capabilityIds: ["c"],
          objectiveIds: ["draft:goal"],
        },
        { dependsOn: ["goal"] },
      ),
    ],
  }).snapshot;
  const goal = current.context.objectives[0];
  goal.id = "real-goal";
  goal.revision = "r1";
  for (const r of current.planning.rows)
    if (r.kind === "initiative") r.values.objectiveIds = [goal.id];
  const graph = {
    version: 1,
    operations: [
      op(
        "remove",
        "objective",
        { initiativeIds: [] },
        { recordId: goal.id, revision: goal.revision },
      ),
      op(
        "assess",
        "capability",
        { currentLevel: 2 },
        { recordId: "c", revision: cap.revision },
      ),
    ],
  };
  const evaluated = prepareProposal(
    current,
    graph,
    undefined,
    "2026-12-08T01:00:00Z",
  ).snapshot;
  assert.equal(evaluated.capabilities[0].targetPeriod, "FY2029");
  assert.equal(evaluated.capabilities[0].targetSource, "capability");
  assert.equal(evaluated.capabilities[0].lastReviewed, "2026-12-08");
});
test("recorded work-package evidence follows native labor changes in the hypothetical view", () => {
  const source = prepareProposal(snapshot(), batch).snapshot;
  const row = source.planning.rows.find((r) => r.id === "draft:work")!;
  assert.equal(row.estimationEvidence?.stale, false);
  row.id = "work-id";
  row.revision = "v1";
  const result = prepareProposal(source, {
    version: 2,
    operations: [
      op(
        "revise",
        "initiative",
        { recurringHoursPerMonth: 100 },
        { recordId: row.id, revision: "v1" },
      ),
    ],
  });
  assert.equal(
    result.snapshot.planning.rows.find((r) => r.id === "work-id")
      ?.estimationEvidence?.stale,
    true,
  );
});

test("comparison against the saved scenario reports native known-cost changes and reviewed input revisions", () => {
  const s = snapshot();
  const existing = prepareProposal(s, {
    version: 1,
    operations: [
      op("existing", "scenario", { title: "Saved" }),
      op("task", "initiative", {
        title: "Existing task",
        oneTimeCost: 100,
        recurringCost: 0,
        startDate: "2026-10-01",
        endDate: "2027-09-30",
      }),
    ],
  }).snapshot;
  const row = existing.planning.rows[0];
  row.id = "native-task";
  row.revision = "v1";
  const scenario = existing.finance.rows[0];
  scenario.id = "native-plan";
  scenario.revision = "s1";
  existing.finance.rows.push({
    id: "item",
    kind: "item",
    revision: "i1",
    values: {
      title: "Existing task",
      initiativeId: row.id,
      scenarioId: scenario.id,
      positionId: null,
      technologyId: null,
      included: true,
      startDate: null,
      endDate: null,
      source: "Planner",
      deferral: "",
    },
  });
  const result = evaluateProposal(existing, {
    version: 3,
    operations: [
      op(
        "cost",
        "initiative",
        { oneTimeCost: 125.65 },
        { recordId: row.id, revision: "v1" },
      ),
    ],
  });
  const diff = result.comparison[0].changeFromSaved;
  assert.equal(diff?.knownCostDifference, "25.65");
  assert.equal(diff?.annual[0].knownCostDifference, "25.65");
  assert.equal(result.sourceRevisions[0].revision, "v1");
  assert.equal(result.scenarios[0].sourceRevision, "s1");
});
function retainedWorkload() {
  const source = snapshot();
  source.workforce.positions.push({
    id: "engineer",
    revision: "r1",
    title: "Engineer",
    status: "filled",
    pillarId: "pillar",
    teamId: "unit",
    annualCost: null,
    fte: 1,
    currency: "USD",
    justification: null,
    startYear: null,
  });
  const monthly = {
    ...pack,
    positionId: "engineer",
    frequency: "monthly" as const,
  };
  const saved = prepareProposal(source, {
    version: 1,
    operations: [
      op(
        "improve",
        "initiative",
        { title: "Deploy infrastructure" },
        { workBreakdown: [monthly] },
      ),
      op("ops", "bau", {
        title: "Triage",
        positionId: "engineer",
        hoursPerYear: 50,
      }),
    ],
  }).snapshot;
  // A native reload returns accepted IDs with the same retained estimation evidence.
  const initiative = saved.planning.rows[0];
  initiative.id = "accepted-improvement";
  initiative.revision = "r1";
  const bau = saved.workforce.bauWork![0];
  bau.id = "accepted-bau";
  bau.revision = "r1";
  return { saved, monthly };
}
test("a later BAU-only batch cannot duplicate monthly work retained on an accepted initiative", () => {
  const { saved } = retainedWorkload();
  const request = op("more-ops", "bau", {
    title: "  PILOT ",
    positionId: "engineer",
    hoursPerYear: 120,
  });
  assert.throws(
    () => prepareProposal(saved, { version: 2, operations: [request] }),
    /recurring.*BAU/i,
  );
  assert.doesNotThrow(() =>
    prepareProposal(saved, {
      version: 2,
      operations: [
        {
          ...request,
          values: { ...request.values, title: "Pilot onboarding" },
        },
      ],
    }),
  );
  assert.doesNotThrow(() =>
    prepareProposal(saved, {
      version: 2,
      operations: [
        { ...request, values: { ...request.values, active: false } },
      ],
    }),
  );
  saved.planning.rows[0].values.recurringHoursPerMonth = 0;
  assert.doesNotThrow(() =>
    prepareProposal(saved, { version: 2, operations: [request] }),
  );
});
test("monthly work and BAU edits compare both final identities regardless of write order", () => {
  const { saved, monthly } = retainedWorkload();
  const revise = op(
    "edit-work",
    "initiative",
    {},
    {
      recordId: "accepted-improvement",
      revision: "r1",
      workBreakdown: [{ ...monthly, deliverable: "Triage" }],
    },
  );
  const rename = op(
    "edit-bau",
    "bau",
    { title: "Pilot" },
    { recordId: "accepted-bau", revision: "r1" },
  );
  for (const operations of [
    [revise, rename],
    [rename, revise],
  ])
    assert.doesNotThrow(() =>
      prepareProposal(saved, { version: 2, operations }),
    );
  assert.throws(
    () =>
      prepareProposal(saved, {
        version: 2,
        operations: [revise, { ...rename, values: { title: "Triage" } }],
      }),
    /recurring.*BAU/i,
  );
});
test("reserved native IDs decide tied capacity allocations before acceptance and resolve scenario aliases", (t) => {
  // Live schedules start no earlier than the current month.
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-10-05") });
  const { saved } = retainedWorkload();
  saved.planning.rows = [];
  saved.workforce.bauWork = [];
  const firstId = "00000000-0000-4000-8000-000000000001",
    secondId = "00000000-0000-4000-8000-000000000002",
    scenarioId = "00000000-0000-4000-8000-000000000003";
  const labor = {
    title: "Deliver work",
    teamId: "unit",
    effortHours: 100,
    startDate: "2026-10-01",
    endDate: "2027-09-30",
  };
  const graph = {
    version: 1,
    operations: [
      op(
        "alpha",
        "initiative",
        { ...labor, title: "Alpha" },
        { createId: secondId },
      ),
      op(
        "zulu",
        "initiative",
        { ...labor, title: "Zulu" },
        { createId: firstId },
      ),
      op("plan", "scenario", { title: "Tie" }, { createId: scenarioId }),
      op(
        "choose",
        "scenarioDecisions",
        { items: [choice("alpha"), choice("zulu")] },
        { recordId: "draft:plan" },
      ),
    ],
  };
  const { snapshot: overlay, operations } = prepareProposal(saved, graph);
  const decisions = operations.find((o) => o.id === "choose")!;
  assert.equal(decisions.recordId, scenarioId);
  assert.deepEqual(
    (decisions.values.items as { initiativeId: string }[]).map(
      (i) => i.initiativeId,
    ),
    [secondId, firstId],
  );
  const reviewed = evaluateProposal(saved, graph, {
    scenarioIds: ["draft:plan"],
  }).scenarios[0];
  assert.equal(reviewed.id, scenarioId);
  assert.equal(reviewed.sourceRevision, null);
  assert.equal(
    reviewed.improvements.find((i) => i.id === firstId)?.start,
    "2026-10-01",
  );
  assert.equal(
    reviewed.improvements.find((i) => i.id === secondId)?.start,
    "2026-11-01",
  );
  const native = scenarioSchedule(
    overlay.finance,
    overlay.planning,
    overlay.workforce,
    overlay.capabilities,
    overlay.finance.rows.find((r) => r.id === scenarioId)!,
  );
  assert.deepEqual(
    native.improvements.map((i) => [i.id, i.end]),
    reviewed.improvements.map((i) => [i.id, i.end]),
  );
});
test("reserved IDs cannot overwrite existing records, be reused by two creates or appear on patches", () => {
  const { saved } = retainedWorkload(),
    id = "00000000-0000-4000-8000-000000000005";
  saved.planning.rows[0].id = id;
  const add = op(
    "new",
    "issue",
    { title: "Another deficiency" },
    { createId: id },
  );
  assert.throws(
    () => prepareProposal(saved, { version: 1, operations: [add] }),
    /already|collision|in use/i,
  );
  assert.throws(
    () =>
      prepareProposal(snapshot(), {
        version: 1,
        operations: [add, { ...add, id: "another" }],
      }),
    /duplicate|already|collision/i,
  );
  assert.throws(
    () =>
      prepareProposal(saved, {
        version: 1,
        operations: [
          { ...add, kind: "initiative", recordId: id, revision: "r1" },
        ],
      }),
    /creat/i,
  );
});
test("allocated IDs carry through team work, retained evidence, inverse links and scenario priority keys", () => {
  const ids: Record<string, string> = {};
  batch.operations
    .filter((o) => !o.recordId)
    .forEach((o, n) => {
      ids[o.id] = "00000000-0000-4000-8000-" + String(n + 1).padStart(12, "0");
    });
  const allocated = {
    ...batch,
    operations: batch.operations.map((o) =>
      o.kind === "scenarioDecisions"
        ? {
            ...o,
            values: {
              ...o.values,
              assumptions: JSON.stringify({
                scheduling: { improvements: { "draft:work": { priority: 2 } } },
              }),
            },
          }
        : { ...o, createId: ids[o.id] },
    ),
  };
  const prepared = prepareProposal(snapshot(), allocated);
  const row = prepared.snapshot.planning.rows.find((r) => r.id === ids.work)!;
  assert.equal(row.teamEfforts?.[0].positionId, ids.hire);
  assert.equal(row.estimationEvidence?.workBreakdown[0].positionId, ids.hire);
  assert.deepEqual(row.values.objectiveIds, [ids.goal]);
  assert.deepEqual(row.values.technologyIds, [ids.sensor]);
  const data = JSON.parse(
    String(
      prepared.operations.find((o) => o.id === "select")!.values.assumptions,
    ),
  );
  assert.equal(data.scheduling.improvements[ids.work].priority, 2);
  const graph = {
    version: 2,
    operations: [
      op("new", "position", { title: "Unaccepted" }, { createId: ids.hire }),
      op("assign", "issue", { title: "Incident", ownerId: ids.hire }),
    ],
  };
  assert.throws(
    () => prepareProposal(snapshot(), graph, ["assign"]),
    /Select required proposal/,
  );
});
test("replacing an accepted mixed estimate removes only the omitted package-owned component", () => {
  const { saved, monthly } = retainedWorkload();
  const implementation = {
    ...monthly,
    frequency: "implementation" as const,
    hoursPerUnit: 12,
  };
  const revise = (
    workBreakdown: NonNullable<ProposalOperation["workBreakdown"]>,
    values: ProposalOperation["values"] = {},
  ) =>
    op("revise", "initiative", values, {
      recordId: "accepted-improvement",
      revision: "r1",
      workBreakdown,
    });
  const accepted = prepareProposal(saved, {
    version: 1,
    operations: [revise([implementation, monthly])],
  }).snapshot;
  for (const [packages, expectedImplementation, expectedRecurring] of [
    [[implementation], 24, null],
    [[monthly], null, 20],
  ] as const) {
    const prepared = prepareProposal(accepted, {
      version: 2,
      operations: [revise([...packages])],
    });
    const command = prepared.operations[0],
      row = prepared.snapshot.planning.rows[0];
    assert.equal(command.values.effortHours, expectedImplementation);
    assert.equal(command.values.recurringHoursPerMonth, expectedRecurring);
    assert.deepEqual(
      command.teamEfforts?.map((line) => line.hours),
      expectedImplementation === null ? [] : [24],
    );
    assert.equal(row.values.effortHours, command.values.effortHours);
    assert.equal(
      row.values.recurringHoursPerMonth,
      command.values.recurringHoursPerMonth,
    );
    assert.deepEqual(row.teamEfforts, command.teamEfforts);
    assert.equal(row.estimationEvidence?.stale, false);
  }
  const repeatedNativeLines = {
    ...revise([monthly]),
    teamEfforts: accepted.planning.rows[0].teamEfforts,
  };
  const allocated = structuredClone(accepted);
  Object.assign(allocated.planning.rows[0].teamEfforts![0], {
    recurringHoursPerMonth: 7,
    contributionRole: "Responsible",
    supportOrder: 0,
  });
  const retained = prepareProposal(allocated, {
    version: 2,
    operations: [revise([implementation])],
  });
  assert.equal(
    retained.operations[0].teamEfforts![0].recurringHoursPerMonth,
    7,
  );
  assert.equal(
    retained.operations[0].teamEfforts![0].contributionRole,
    "Responsible",
  );
  assert.equal(retained.operations[0].teamEfforts![0].supportOrder, 0);
  assert.equal(retained.operations[0].values.recurringHoursPerMonth, 7);
  assert.deepEqual(
    prepareProposal(accepted, { version: 2, operations: [repeatedNativeLines] })
      .operations[0].teamEfforts,
    [],
  );
  const independent = structuredClone(accepted),
    row = independent.planning.rows[0];
  row.values.recurringHoursPerMonth = 0; // Workforce confirmed that no ongoing hours are needed.
  row.teamEfforts!.push({
    ...row.teamEfforts![0],
    positionId: null,
    hours: 6,
    notes: "Independent team estimate",
  });
  row.values.effortHours = 30;
  row.estimationEvidence!.stale = true;
  const monthlyOnly = prepareProposal(independent, {
    version: 2,
    operations: [revise([monthly])],
  });
  assert.equal(monthlyOnly.operations[0].values.effortHours, 6);
  assert.deepEqual(
    monthlyOnly.operations[0].teamEfforts?.map((e) => e.notes),
    ["Independent team estimate"],
  );
  const implementOnly = prepareProposal(independent, {
    version: 2,
    operations: [revise([implementation])],
  });
  assert.equal(implementOnly.operations[0].values.recurringHoursPerMonth, 0);
  assert.equal(implementOnly.operations[0].values.effortHours, 30);
  assert.deepEqual(
    implementOnly.operations[0].teamEfforts?.map((line) => [
      line.positionId,
      line.hours,
      line.notes,
    ]),
    [
      ["engineer", 24, ""],
      [null, 6, "Independent team estimate"],
    ],
  );
  // One native estimate per resource: a conflicting manual change must be
  // reconciled explicitly; adding two individual totals would double count.
  row.teamEfforts![0] = {
    ...row.teamEfforts![0],
    hours: 27,
    notes: "Expanded native scope",
  };
  assert.throws(
    () =>
      prepareProposal(independent, {
        version: 2,
        operations: [revise([implementation])],
      }),
    /reconcile|independent/i,
  );
  const reconciled = prepareProposal(independent, {
    version: 2,
    operations: [
      revise([
        { ...implementation, quantity: 1, hoursPerUnit: 12 },
        {
          ...implementation,
          deliverable: "Extended",
          quantity: 1,
          hoursPerUnit: 15,
        },
      ]),
    ],
  });
  assert.equal(reconciled.operations[0].values.effortHours, 33);
  assert.equal(
    reconciled.operations[0].teamEfforts?.find(
      (e) => e.positionId === "engineer",
    )?.notes,
    "Expanded native scope",
  );
  row.teamEfforts = [];
  row.values.effortHours = 0;
  assert.equal(
    prepareProposal(independent, {
      version: 2,
      operations: [revise([monthly])],
    }).operations[0].values.effortHours,
    0,
  );
});

test("AI scenario results retain calculated internal work while external delivery remains unconfirmed", () => {
  const input = snapshot();
  input.workforce.pillars.push({
    id: "outside",
    key: "outside",
    name: "Infrastructure",
  });
  input.workforce.teams!.push({
    id: "network",
    pillarId: "outside",
    name: "Network & Telecom",
    active: true,
    description: "",
    revision: "t2",
    responsibilityCount: 0,
  });
  const graph: ProposalBatch = {
    ...batch,
    operations: batch.operations.map((operation) =>
      operation.id === "work"
        ? {
            ...operation,
            workBreakdown: [
              ...operation.workBreakdown!,
              {
                ...pack,
                teamId: "network",
                positionId: null,
                deliverable: "Collaborator network validation",
                quantity: 1,
                hoursPerUnit: 20,
              },
            ],
          }
        : operation.id === "plan"
          ? {
              ...operation,
              values: {
                ...operation.values,
                assumptions: JSON.stringify({
                  planningBoundary: { kind: "pillar", id: "pillar" },
                }),
              },
            }
          : operation,
    ),
  };
  const evaluation = evaluateProposal(input, graph);
  const plan = evaluation.scenarios.find((s) => s.id === "draft:plan")!;
  const internal = plan.improvements.find((i) => i.id === "draft:work")!;
  assert.equal(internal.internalStart, "2027-01-01");
  assert.equal(internal.internalEnd, "2027-01-31");
  assert.equal(internal.internalScheduled, true);
  assert.equal(internal.end, null);
  assert.equal(internal.feasible, false);
  assert.equal(internal.unmetHours, 20);
  assert.ok(internal.constraints.some((c) => c.type === "external"));
  assert.equal(plan.staffing[0].externalHours, 20);
});

test("AI position proposals preserve explicit zero productive hours", () => {
  const prepared = prepareProposal(snapshot(), {
    version: 1,
    operations: [
      op("zero", "position", {
        title: "Director",
        teamId: "unit",
        productiveHours: 0,
      }),
    ],
  });
  assert.equal(prepared.snapshot.workforce.positions[0].productiveHours, 0);
});

test("pooled BAU cannot duplicate initiative-owned monthly work", () => {
  assert.throws(
    () =>
      prepareProposal(snapshot(), {
        ...batch,
        operations: [
          ...batch.operations,
          op("bau", "bau", {
            title: "Pilot",
            positionId: null,
            teamId: "unit",
            hoursPerYear: 24,
          }),
        ],
      }),
    /ongoing|recurring|BAU/i,
  );
});
