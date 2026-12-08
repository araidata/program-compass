import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRoadmapItems,
  objectiveLanes,
  scenarioRoadmapItems,
  type RoadmapItem,
} from "../../src/components/planning/roadmap-model";
import type { ScheduledImprovement } from "../../src/lib/domain/resource-schedule";

function item(
  id: string,
  patch: Partial<RoadmapItem> = {},
  objectiveIds: string[] = [],
): RoadmapItem {
  return {
    row: {
      id,
      revision: "r",
      kind: "initiative",
      values: { title: id, objectiveIds },
    },
    title: id,
    short: id,
    start: "2027-01-01",
    end: "2027-06-30",
    basis: "Committed",
    fill: "funded",
    status: "planned",
    statusLabel: "Planned",
    pillar: null,
    dependencyIds: [],
    priority: null,
    hours: 100,
    teams: [],
    capabilities: [],
    forecast: undefined,
    forecastText: "",
    flags: [],
    late: false,
    oneTimeCost: null,
    recurringCost: null,
    currency: "USD",
    ...patch,
  };
}
function scheduled(
  id: string,
  patch: Partial<ScheduledImprovement> = {},
): ScheduledImprovement {
  return {
    id,
    title: id,
    state: "scheduled",
    requestedStart: "2027-01-01",
    targetEnd: "2027-06-30",
    earliestStart: "2027-01-01",
    start: "2027-02-01",
    end: "2027-09-30",
    durationMonths: 8,
    fixed: false,
    constraints: [],
    allocations: [],
    unmetHours: 0,
    late: false,
    feasible: true,
    ...patch,
  };
}

test("scenario items take calculated dates, keep requested dates when unscheduled and drop excluded work to the tray", () => {
  const [a, b, c] = scenarioRoadmapItems(
    [item("a"), item("b"), item("c")],
    [
      scheduled("a"),
      scheduled("b", {
        state: "unscheduled",
        start: null,
        end: null,
        feasible: false,
        constraints: [
          { type: "commitment", message: "Over.", hours: 2 },
          { type: "commitment", message: "Over.", hours: 2 },
        ],
      }),
    ],
  );
  assert.equal(a.start, "2027-02-01");
  assert.equal(a.end, "2027-09-30");
  assert.equal(a.basis, "Scenario schedule");
  assert.equal(b.start, "2027-01-01");
  assert.equal(b.end, "2027-06-30");
  assert.equal(b.fill, "proposed");
  assert.deepEqual(b.flags, ["Internal schedule pending"]);
  assert.equal(c.start, null);
  assert.equal(c.basis, "Not in this scenario");
});

test("objective lanes order by target, project completion from linked work and collect unlinked work", () => {
  const lanes = objectiveLanes(
    [
      item("a", { end: "2027-03-31" }, ["late"]),
      item("b", { end: "2027-12-31" }, ["late"]),
      item("c", { end: null }, ["open"]),
      item("d", { status: "cancelled", end: null }, ["done"]),
      item("e", { end: "2026-12-31" }, ["done"]),
      item("f"),
    ],
    [
      { id: "late", label: "Late", targetPeriod: "Q1 2027" },
      { id: "open", label: "Open", targetPeriod: null },
      { id: "done", label: "Done", targetPeriod: "FY2027" },
      { id: "gone", label: "Gone", active: false },
    ],
  );
  assert.deepEqual(
    lanes.map((l) => l.key),
    ["late", "done", "open", "none"],
  );
  const [late, done, open, none] = lanes;
  assert.equal(late.targetEnd, "2027-03-31");
  assert.equal(late.completion, "2027-12-31");
  assert.equal(late.late, true);
  assert.equal(done.completion, "2026-12-31");
  assert.equal(done.late, false);
  assert.equal(open.completion, null);
  assert.equal(open.undated, 1);
  assert.deepEqual(
    none.items.map((i) => i.row.id),
    ["f"],
  );
  const [scenarioLane] = objectiveLanes(
    [item("g", { end: "2027-06-30", unscheduled: true }, ["late"])],
    [{ id: "late", label: "Late", targetPeriod: "Q1 2027" }],
  );
  assert.equal(scenarioLane.completion, null);
  assert.equal(scenarioLane.undated, 1);
});

test("external participation preserves prominent internally calculated implementation dates without claiming completion", () => {
  const [result] = scenarioRoadmapItems(
    [item("internal")],
    [
      scheduled("internal", {
        state: "unscheduled",
        feasible: false,
        start: null,
        end: null,
        internalStart: "2027-03-01",
        internalEnd: "2027-07-31",
        internalScheduled: true,
        constraints: [
          {
            type: "external",
            message: "Network & Telecom participation needs coordination",
          },
        ],
      }),
    ],
  );
  assert.equal(result.start, "2027-03-01");
  assert.equal(result.end, "2027-07-31");
  assert.equal(result.fill, "proposed");
  assert.equal(result.unscheduled, true);
  assert.match(result.forecastText, /Internal work through Jul 2027/);
  assert.match(result.forecastText, /external coordination/);
  assert.deepEqual(result.flags, [
    "Network & Telecom participation needs coordination",
  ]);
});

test("pillar grouping follows accountable ownership before the largest contributing team", () => {
  const row = item("owned").row;
  row.values.ownerId = "architect";
  row.values.teamId = "operations";
  const [result] = buildRoadmapItems(
    [row],
    {
      fiscalStartMonth: 10,
      currentQ: 0,
      firstFy: 2027,
      defaultHoursPerFte: 1500,
      forecasts: {},
      readiness: {},
      teams: [],
      unassignedHours: 0,
      missingEstimates: 0,
    },
    {
      rows: [row],
      options: {
        functions: [],
        positions: [
          {
            id: "architect",
            label: "Security Architect",
            teamId: "architecture",
          },
        ],
        teams: [
          {
            id: "operations",
            label: "Security Operations",
            active: true,
            pillar: "secops",
          },
          {
            id: "architecture",
            label: "Security Architecture",
            active: true,
            pillar: "sae",
          },
        ],
        capabilities: [],
        objectives: [],
      },
    },
    () => [],
  );
  assert.equal(result.pillar, "sae");
});
