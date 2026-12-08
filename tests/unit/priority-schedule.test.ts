import test from "node:test";
import assert from "node:assert/strict";
import {
  formatHeadcount,
  parseHeadcount,
  priorityCapacitySchedule,
  scheduleImpact,
  teamPressure,
  headcountTemplates,
} from "../../src/lib/domain/priority-schedule";
import type {
  PositionView,
  WorkforceData,
} from "../../src/lib/domain/workforce";
import type { PlanningData, PlanningRow } from "../../src/lib/domain/planning";

const position = (id: string, patch: Partial<PositionView> = {}) =>
  ({
    id,
    title: "Security Engineer",
    revision: "r",
    status: "filled",
    pillarId: null,
    fte: 1,
    annualCost: 100000,
    currency: "USD",
    startYear: null,
    justification: null,
    teamId: "eng",
    productiveHours: 1200,
    ...patch,
  }) as PositionView;
const improvement = (
  id: string,
  priority: number,
  patch: PlanningRow["values"] = {},
): PlanningRow => ({
  id,
  revision: "r",
  kind: "initiative",
  values: {
    title: id,
    status: "approved",
    priority,
    effortHours: 1200,
    teamId: "eng",
    dependencyIds: [],
    technologyIds: [],
    positionIds: [],
    capabilityIds: [],
    objectiveIds: [],
    ...patch,
  },
});
const workforce: WorkforceData = {
  positions: [position("p1")],
  pillars: [],
  ownership: [],
  bauWork: [],
};
const planning = (rows: PlanningRow[]) =>
  ({ rows, options: { objectives: [] } }) as unknown as PlanningData;
const base = {
  workforce,
  startYear: 2027,
  fiscalStartMonth: 1,
  hireFrom: "2027-01-01",
};

test("priority and capacity, not entered dates, order unstarted work", () => {
  const rows = [
    improvement("low", 2, { startDate: "2027-01-01", endDate: "2027-12-31" }),
    improvement("high", 5, { startDate: "2029-01-01", endDate: "2029-12-31" }),
  ];
  const s = priorityCapacitySchedule({ ...base, planning: planning(rows) });
  const high = s.improvements.find((i) => i.id === "high")!;
  const low = s.improvements.find((i) => i.id === "low")!;
  assert.equal(high.fixed, false);
  assert.ok(high.start! < low.start!, "higher priority starts first");
  assert.ok(high.end! < "2028-01-01");
});

test("work in progress keeps its recorded dates", () => {
  const rows = [
    improvement("running", 1, {
      status: "in-progress",
      startDate: "2027-03-01",
      endDate: "2027-09-30",
    }),
  ];
  const s = priorityCapacitySchedule({ ...base, planning: planning(rows) });
  const running = s.improvements[0];
  assert.equal(running.start, "2027-03-01");
  assert.equal(running.end, "2027-09-30");
});

test("added headcount supplies hours from the hire date and finishes work sooner", () => {
  const rows = [1, 2, 3, 4].map((n) => improvement(`i${n}`, 3));
  const before = priorityCapacitySchedule({
    ...base,
    planning: planning(rows),
  });
  const after = priorityCapacitySchedule({
    ...base,
    planning: planning(rows),
    added: { eng: 1 },
  });
  const added = after.resources.filter((r) => r.title.startsWith("Added"));
  assert.equal(added.length, 1);
  assert.equal(added[0].teamId, "eng");
  const impact = scheduleImpact(before, after);
  assert.ok(impact.lastEnd.after! < impact.lastEnd.before!);
  assert.ok(impact.sooner > 0);
  assert.equal(impact.later, 0);
  const pressure = teamPressure(
    before,
    () => "Engineering",
    headcountTemplates(workforce),
  );
  assert.equal(pressure[0].id, "eng");
  assert.equal(pressure[0].role, "Security Engineer");
  assert.ok((pressure[0].utilization ?? 0) > 0.9);
});

test("headcount URL value round-trips and ignores malformed parts", () => {
  const value = parseHeadcount("eng:2,pillar:grc:1,bad,zero:0,x:abc");
  assert.deepEqual(value, { eng: 2, "pillar:grc": 1 });
  assert.equal(formatHeadcount(value), "eng:2,pillar:grc:1");
});
