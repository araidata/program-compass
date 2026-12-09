import assert from "node:assert/strict";
import test from "node:test";
import * as model from "../../src/components/planning/roadmap-model";
import { buildImprovementPlan } from "../../src/lib/domain/improvement-plan";
import { defaultMethods } from "../../src/lib/domain/methods";
import type { PlanningData } from "../../src/lib/domain/planning";
import * as pillars from "../../src/lib/pillars";
import * as dates from "../../src/lib/domain/maturity-projection";
import type { SnapshotDataset } from "../../src/lib/server/capture";

const planning: PlanningData = {
  rows: [
    {
      id: "one",
      kind: "initiative",
      revision: "1",
      values: {
        title: "Retain original assignment",
        teamId: "team",
        status: "planned",
        startDate: "2027-01-01",
        endDate: "2027-03-01",
        dependencyIds: [],
        capabilityIds: [],
        effortHours: 200,
      },
    },
  ],
  options: {
    functions: [],
    positions: [],
    objectives: [],
    capabilities: [],
    teams: [
      {
        id: "team",
        label: "Old team",
        active: true,
        pillarId: "p-id",
        pillar: "old-key",
      },
    ],
    pillars: [{ id: "p-id", key: "old-key", label: "Old pillar" }],
  },
};
const workforce = {
  positions: [],
  ownership: [],
  pillars: [
    { id: "p-id", key: "old-key", name: "Old pillar", departmentId: "dept" },
  ],
  teams: [
    {
      id: "team",
      name: "Old team",
      pillarId: "p-id",
      revision: "1",
      description: "",
      active: true,
      responsibilityCount: 0,
    },
  ],
};
test("stored Roadmap results retain captured placement, names, timing and capacity when the live team moves", () => {
  const live = structuredClone(planning);
  const source = structuredClone(workforce);
  const plan = buildImprovementPlan(live, source, defaultMethods, "2026-12-08");
  const saved = JSON.parse(
    JSON.stringify(
      model.captureRoadmapResults(
        live,
        source,
        plan,
        defaultMethods,
        "2026-12-08",
      ),
    ),
  );
  live.options.teams![0].pillarId = "new-pillar";
  live.rows[0].values.endDate = "2032-01-01";
  source.teams[0].name = "Renamed";
  assert.equal(saved.items.one.pillar, "old-key");
  assert.equal(saved.items.one.responsibleTeamLabel, "Old team");
  assert.equal(saved.items.one.end, "2027-03-01");
  assert.equal(saved.items.one.row, undefined);
  assert.equal(
    saved.capacity.lanes.find((l: { id: string }) => l.id === "team").name,
    "Old team",
  );
});
test("captured scope choices retain native identity and use only captured names, including older function-only captures", () => {
  const oldOptions = [{ key: "earlier", name: "Earlier group", functions: [] }];
  assert.deepEqual(
    pillars.capturedScopeOptions({ workforce, functionOptions: oldOptions }),
    [
      {
        id: "old-key",
        recordId: "p-id",
        name: "Old pillar",
        short: "Old pillar",
        departmentId: "dept",
      },
    ],
  );
  assert.deepEqual(
    pillars.capturedScopeOptions({
      workforce: null,
      functionOptions: oldOptions,
    }),
    [{ id: "earlier", name: "Earlier group", short: "Earlier group" }],
  );
  assert.deepEqual(pillars.capturedScopeOptions(null), []);
});
test("historical objective dates use the recorded Roadmap, then legacy saved dates, and leave missing results unknown", () => {
  const input = {
    planning,
    plannedDates: [{ id: "one", end: "2029-01-31" }],
    roadmapResults: {
      items: {
        one: { start: "2025-01-01", end: "2025-10-01", basis: "Forecast" },
      },
    },
  } as unknown as SnapshotDataset;
  assert.deepEqual(dates.capturedInitiativeTiming(input), [
    { id: "one", start: "2025-01-01", end: "2025-10-01", basis: "Forecast" },
  ]);
  assert.deepEqual(
    dates.capturedInitiativeTiming({ ...input, roadmapResults: undefined }),
    [{ id: "one", start: "2027-01-01", end: "2029-01-31", basis: "Captured" }],
  );
  assert.deepEqual(
    dates.capturedInitiativeTiming({
      ...input,
      roadmapResults: undefined,
      plannedDates: undefined,
      planning: undefined,
    }),
    [],
  );
});
import * as palette from "../../src/lib/domain/record-search";
test("history search matches captured position and initiative names and IDs when live names have changed", () => {
  const data = {
    planning,
    workforce: {
      ...workforce,
      positions: [{ id: "pos-1", title: "Archived title" }],
    },
    capabilities: [{ id: "domain-1", name: "Captured domain", code: "ARCH.1" }],
  } as unknown as SnapshotDataset;
  const docs = palette.capturedSearchRecords(data);
  assert.deepEqual(
    docs.find((d) => d.type === "Position"),
    {
      id: "pos-1",
      type: "Position",
      title: "Archived title",
      detail: "Position",
      href: "/workforce?view=positions&search=Archived%20title",
    },
  );
  assert.equal(docs.find((d) => d.type === "Initiative")?.id, "one");
  assert.equal(docs.find((d) => d.type === "Domain")?.detail, "ARCH.1");
  assert.deepEqual(palette.capturedSearchRecords(null), []);
});
import * as workload from "../../src/lib/domain/captured-capacity";
test("a saved workload total remains fixed and unmatched scope, year, or selection cannot substitute it", () => {
  const stored = {
    capacityResults: {
      year: 2027,
      scopes: [
        {
          scope: "old-key",
          workspace: { report: { knownCapacity: 721 }, coverage: {} },
          report: { report: { knownCapacity: 512 }, coverage: {} },
        },
      ],
    },
  } as unknown as SnapshotDataset;
  assert.equal(
    workload.capturedCapacityResult(stored, 2027, "old-key", "workspace")
      ?.report.knownCapacity,
    721,
  );
  assert.equal(
    workload.capturedCapacityResult(stored, 2027, "old-key", "report")?.report
      .knownCapacity,
    512,
  );
  assert.equal(
    workload.capturedCapacityResult(stored, 2027, "new-key", "report"),
    null,
  );
  assert.equal(
    workload.capturedCapacityResult(stored, 2028, "old-key", "report"),
    null,
  );
  assert.equal(
    workload.capturedCapacityResult(
      stored,
      2027,
      "old-key",
      "report",
      "scenario",
    ),
    null,
  );
  assert.equal(
    workload.capturedCapacityResult(null, 2027, null, "report"),
    null,
  );
  const results = workload.captureCapacityResults(
    { rows: [], nice: [], niceRelations: [] },
    planning,
    workforce,
    2027,
  );
  assert.deepEqual(
    results.scopes.map((s) => s.scope),
    [null, "old-key"],
  );
  assert.equal(results.scopes[0].workspace.report.knownHours, 0);
});

test("captured workforce metrics remain at captured date and retain zero-hour demand", async () => {
  const { captureWorkforceResults, workforceSetKey } =
    await import("../../src/lib/domain/captured-workforce");
  const source = {
    ...workforce,
    defaultProductiveHours: 1500,
    positions: [
      {
        id: "p",
        title: "CIO",
        status: "approved_future" as const,
        effectiveDate: "2027-01-01",
        productiveHours: 0,
        fte: 1,
        teamId: "team",
        pillarId: "p-id",
        currency: "USD",
        annualCost: 100,
        revision: "r",
        startYear: null,
        justification: null,
      },
    ],
    bauWork: [
      {
        id: "b",
        positionId: "p",
        hoursPerYear: 120,
        active: true,
        title: "Operations",
        notes: "",
        revision: "r",
      },
    ],
  };
  const frozen = captureWorkforceResults(source, "2026-12-08");
  const original = structuredClone(frozen);
  source.positions[0].title = "Renamed";
  source.positions[0].effectiveDate = "2025-01-01";
  source.positions[0].productiveHours = 1500;
  assert.deepEqual(frozen, original);
  assert.equal(
    frozen.sets[workforceSetKey(source.positions)].counts.authorizedFte,
    0,
  );
  assert.equal(frozen.teams[2026].team.capacityHours, 0);
  assert.equal(frozen.teams[2026].team.roles[0].bauHours, 120);
});

test("captured scoped service coverage retains collaborating assignments and exact selected totals", async () => {
  const { captureCapacityResults, capturedCapacityResult } =
    await import("../../src/lib/domain/captured-capacity");
  const w = {
    ...workforce,
    defaultProductiveHours: 1000,
    positions: [
      {
        id: "p",
        title: "Contributor",
        status: "filled" as const,
        fte: 1,
        teamId: null,
        pillarId: "other",
        currency: "USD",
        annualCost: null,
        revision: "r",
        startYear: null,
        justification: null,
      },
    ],
    pillars: [
      ...workforce.pillars,
      { id: "other", key: "other", name: "Other" },
    ],
  };
  const p = structuredClone(planning);
  p.rows = ["a", "b"].map((id) => ({
    id,
    revision: "r",
    kind: "responsibility" as const,
    values: { title: id, active: true, functionId: "team" },
  }));
  const assignment = {
    title: "Delivery",
    source: "",
    active: true,
    positionId: "p",
    startDate: "2027-01-01",
    endDate: null,
    allocatedFte: 0.5,
    paidHours: 1000,
    productiveHours: 1000,
    runShare: 0,
  };
  const c = {
    title: "Independent",
    source: "",
    active: true,
    responsibilityId: "a",
    conflictingResponsibilityId: "b",
    kind: "separation-of-duties",
    minimumPeople: null,
    minimumFte: null,
    niceElementId: null,
    minimumSkill: null,
    consequence: "",
    alternatives: "",
  };
  const data = {
    rows: [
      {
        id: "aa",
        kind: "assignment",
        revision: "r",
        values: { ...assignment, responsibilityId: "a" },
      },
      {
        id: "ab",
        kind: "assignment",
        revision: "r",
        values: { ...assignment, responsibilityId: "b" },
      },
      { id: "c", kind: "constraint", revision: "r", values: c },
    ],
    nice: [],
    niceRelations: [],
  } as unknown as import("../../src/lib/domain/capacity").CapacityData;
  const saved = captureCapacityResults(data, p, w, 2027);
  const dataset = { capacityResults: saved } as SnapshotDataset;
  assert.equal(
    capturedCapacityResult(dataset, 2027, "old-key", "workspace")?.coverage.c
      .status,
    "Conflict",
  );
  assert.equal(
    capturedCapacityResult(dataset, 2027, "old-key", "workspace", "a")?.coverage
      .c.status,
    "Conflict",
  );
  assert.equal(
    capturedCapacityResult(dataset, 2027, null, "workspace", "a")?.report
      .knownCapacity,
    500,
  );
});
