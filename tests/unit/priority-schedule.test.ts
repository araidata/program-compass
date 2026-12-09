import test from "node:test";
import assert from "node:assert/strict";
import {
  formatHeadcount,
  parseHeadcount,
  priorityCapacitySchedule,
  scheduleImpact,
  deliveryOutcome,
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

test("Capacity Plan applies the saved boundary once with shared fractions and internal precedence", () => {
  const scoped: WorkforceData = {
    ...workforce,
    pillars: [
      { id: "internal", key: "internal", name: "Internal" },
      { id: "outside", key: "outside", name: "Outside" },
    ],
    positions: [
      position("internal", { pillarId: "internal", productiveHours: 1500 }),
      position("shared", { pillarId: "outside", productiveHours: 1500 }),
      position("excluded", { pillarId: "outside", productiveHours: 1500 }),
    ],
    configuration: {
      defaultPlanningBoundary: {
        kind: "pillar",
        id: "internal",
        sharedPositions: [
          { positionId: "internal", allocation: 0.25 },
          { positionId: "shared", allocation: 0.25 },
        ],
      },
    } as WorkforceData["configuration"],
  };
  const before = structuredClone(scoped);
  const schedule = priorityCapacitySchedule({
    ...base,
    workforce: scoped,
    horizonYears: 1,
    planning: planning([]),
  });
  assert.deepEqual(
    schedule.resources.map((p) => p.id),
    ["internal", "shared"],
  );
  assert.equal(
    schedule.resources
      .flatMap((p) => p.months)
      .reduce((s, m) => s + m.productive, 0),
    1875,
  );
  assert.equal(
    schedule.resources.find((p) => p.id === "shared")!.months[0].fte,
    0.25,
  );
  assert.deepEqual(scoped, before);
});

test("what-if templates prefer filled stable native identity regardless of titles or array order", () => {
  const positions = [
    position("z", { title: "Popular" }),
    position("b", { title: "Popular" }),
    position("a", { title: "Zebra" }),
    position("0", { status: "vacant" }),
    position("zero", { productiveHours: 0 }),
    position("unknown", { productiveHours: null }),
  ];
  const w = { ...workforce, positions };
  assert.equal(headcountTemplates(w).get("eng")?.id, "a");
  assert.equal(
    headcountTemplates({
      ...w,
      positions: positions
        .toReversed()
        .map((p) => ({ ...p, title: "Director" })),
    }).get("eng")?.id,
    "a",
  );
  assert.deepEqual(headcountTemplates(w).get("eng"), positions[2]);
});

test("Capacity Plan corrects 177000 enterprise hours to the configured 16500 boundary", () => {
  const scoped: WorkforceData = {
    ...workforce,
    pillars: [
      { id: "security", key: "security", name: "Security" },
      { id: "other", key: "other", name: "Other" },
    ],
    positions: Array.from({ length: 118 }, (_, i) =>
      position(`p${i}`, {
        pillarId: i < 11 ? "security" : "other",
        productiveHours: 1500,
      }),
    ),
    configuration: {
      defaultPlanningBoundary: { kind: "pillar", id: "security" },
    } as WorkforceData["configuration"],
  };
  const sum = (w: WorkforceData) =>
    priorityCapacitySchedule({
      ...base,
      workforce: w,
      horizonYears: 1,
      planning: planning([]),
    })
      .resources.flatMap((p) => p.months)
      .reduce((s, m) => s + m.productive, 0);
  assert.equal(sum({ ...scoped, configuration: undefined }), 177000);
  assert.equal(sum(scoped), 16500);
});

test("Capacity Plan retains outside collaborators without borrowing supply", () => {
  const w: WorkforceData = {
    ...workforce,
    pillars: [
      { id: "inside", key: "inside", name: "Inside" },
      { id: "outside", key: "outside", name: "Outside" },
    ],
    teams: [
      {
        id: "eng",
        pillarId: "inside",
        name: "Engineering",
        description: "",
        active: true,
        revision: "r",
        responsibilityCount: 0,
      },
    ],
    positions: [
      position("p1", { pillarId: "inside" }),
      position("collaborator", { pillarId: "outside", teamId: null }),
    ],
    configuration: {
      defaultPlanningBoundary: { kind: "pillar", id: "inside" },
    } as WorkforceData["configuration"],
  };
  const s = priorityCapacitySchedule({
    ...base,
    workforce: w,
    planning: planning([
      improvement("a", 3, { effortHours: 80, positionIds: ["collaborator"] }),
    ]),
  });
  assert.equal(
    s.improvements[0].allocations.reduce((n, a) => n + a.hours, 0),
    80,
  );
  assert.ok(s.improvements[0].constraints.some((c) => c.type === "external"));
  assert.deepEqual(
    s.resources.map((r) => r.id),
    ["p1"],
  );
});

test("delivery outcome reports a completion date only when every initiative is scheduled", () => {
  const imp = (id: string, patch: Record<string, unknown>) =>
    ({
      id,
      title: id,
      state: "scheduled",
      end: "2027-06-30",
      late: false,
      constraints: [],
      allocations: [],
      unmetHours: 0,
      ...patch,
    }) as never;
  const schedule = (improvements: never[]) =>
    ({ improvements }) as unknown as Parameters<typeof deliveryOutcome>[0];
  const partial = deliveryOutcome(
    schedule([
      imp("a", { end: "2028-03-31", late: true }),
      imp("b", {
        state: "unscheduled",
        end: null,
        unallocated: [{ teamId: "eng", hours: 120, reason: "capacity" }],
      }),
      imp("c", { state: "completed" }),
    ]),
  );
  assert.equal(partial.active, 2);
  assert.equal(partial.scheduled, 1);
  assert.equal(partial.unscheduled, 1);
  assert.equal(partial.unplacedHours, 120);
  assert.equal(partial.late, 1);
  assert.equal(partial.lastScheduledEnd, "2028-03-31");
  assert.equal(partial.allComplete, null);
  const full = deliveryOutcome(
    schedule([imp("a", {}), imp("b", { end: "2027-09-30" })]),
  );
  assert.equal(full.allComplete, "2027-09-30");
});
