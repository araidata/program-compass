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

test("objective priority leads saved initiative priority without changing planning inputs", () => {
  const data = planning([
    improvement("low-objective", 5, { objectiveIds: ["low"] }),
    improvement("high-objective", 1, { objectiveIds: ["high"] }),
    improvement("independent", 3, {
      teamId: "arch",
      objectiveIds: ["separate"],
    }),
  ]);
  data.options.objectives = [
    { id: "low", label: "Low", priority: 2 },
    { id: "high", label: "High", priority: 5 },
    { id: "separate", label: "Separate", priority: 2 },
  ];
  const original = structuredClone(data);
  const input = {
    ...base,
    workforce: {
      ...workforce,
      positions: [position("p1"), position("architect", { teamId: "arch" })],
    },
    planning: data,
  };
  const s = priorityCapacitySchedule(input);
  const high = s.improvements.find((i) => i.id === "high-objective")!;
  const low = s.improvements.find((i) => i.id === "low-objective")!;
  const independent = s.improvements.find((i) => i.id === "independent")!;
  assert.equal(high.start, "2027-01-01");
  assert.equal(low.start, "2028-01-01");
  assert.equal(independent.start, high.start);
  const added = priorityCapacitySchedule({ ...input, added: { eng: 1 } });
  assert.equal(
    added.improvements.find((i) => i.id === "low-objective")!.start,
    "2027-07-01",
  );
  assert.deepEqual(data, original);
});

test("equal objective ranks use initiative priority and prerequisites still precede outcomes", () => {
  const data = planning([
    improvement("a-low", 1, { objectiveIds: ["goal"] }),
    improvement("z-high", 5, {
      objectiveIds: ["goal"],
      dependencyIds: ["prereq"],
    }),
    improvement("prereq", 1, { effortHours: 100 }),
  ]);
  data.options.objectives = [{ id: "goal", label: "Goal", priority: 4 }];
  const s = priorityCapacitySchedule({ ...base, planning: data });
  const byId = new Map(s.improvements.map((i) => [i.id, i]));
  assert.ok(byId.get("prereq")!.end! < byId.get("z-high")!.start!);
  assert.ok(byId.get("z-high")!.start! < byId.get("a-low")!.start!);
});

test("objective priority reserves scarce capacity while independent teams proceed without a common start", () => {
  const data = planning([
    improvement("high", 1, { objectiveIds: ["first"] }),
    improvement("low-eng", 5, { objectiveIds: ["later"], effortHours: 100 }),
    improvement("low-arch", 4, {
      objectiveIds: ["later"],
      teamId: "arch",
      effortHours: 100,
    }),
  ]);
  data.options.objectives = [
    { id: "first", label: "First", priority: 5 },
    { id: "later", label: "Later", priority: 2 },
  ];
  const input = {
    ...base,
    planning: data,
    workforce: {
      ...workforce,
      defaultProductiveHours: 1200,
      positions: [position("eng"), position("arch", { teamId: "arch" })],
    },
  };
  const before = priorityCapacitySchedule(input);
  assert.equal(
    before.improvements.find((i) => i.id === "low-eng")!.start,
    "2028-01-01",
  );
  assert.equal(
    before.improvements.find((i) => i.id === "low-arch")!.start,
    "2027-01-01",
  );
  const after = priorityCapacitySchedule({ ...input, added: { eng: 1 } });
  assert.equal(
    after.improvements.find((i) => i.id === "low-eng")!.start,
    "2027-07-01",
  );
  assert.equal(
    after.improvements.find((i) => i.id === "low-arch")!.start,
    "2027-01-01",
  );
  assert.equal(
    before.improvements.reduce(
      (n, i) => n + i.allocations.reduce((h, a) => h + a.hours, 0),
      0,
    ),
    1400,
  );
  assert.ok(
    data.rows.every((r) => (r.values.dependencyIds as string[]).length === 0),
  );
});

test("objectives with equal priority reserve their full initiative group before the next objective", () => {
  const data = planning([
    improvement("a1", 5, { objectiveIds: ["a"], effortHours: 600 }),
    improvement("b1", 4, { objectiveIds: ["b"], effortHours: 600 }),
    improvement("a2", 1, { objectiveIds: ["a", "b"], effortHours: 600 }),
  ]);
  data.options.objectives = [
    { id: "a", label: "A", priority: 4 },
    { id: "b", label: "B", priority: 4 },
  ];
  const s = priorityCapacitySchedule({ ...base, planning: data });
  assert.equal(s.improvements.find((i) => i.id === "a2")!.start, "2027-07-01");
  assert.equal(s.improvements.find((i) => i.id === "b1")!.start, "2028-01-01");
  assert.equal(s.improvements.length, 3);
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

test("strategic BAU is pooled and extra staff do not duplicate existing workload", () => {
  const w: WorkforceData = {
    ...workforce,
    defaultProductiveHours: 1200,
    positions: [position("p1"), position("p2")],
    bauWork: [
      {
        id: "bau",
        revision: "r",
        title: "BAU",
        positionId: "p1",
        active: true,
        hoursPerYear: 1800,
        notes: "",
      },
    ],
  };
  const run = (added = {}) =>
    priorityCapacitySchedule({
      ...base,
      workforce: w,
      horizonYears: 1,
      planning: planning([improvement("work", 3, { effortHours: 600 })]),
      added,
    });
  const before = run();
  const after = run({ eng: 1 });
  assert.equal(before.improvements[0].state, "scheduled");
  const need = after.resourceRequirements!.teams[0];
  assert.equal(need.operationalHours, 1800);
  assert.equal(need.productiveHours, 3600);
  assert.equal(need.additionalFte, 0);
  assert.equal(
    teamPressure(after, () => "Engineering", headcountTemplates(w))[0]
      .utilization,
    2400 / 3600,
  );
});

test("blocked implementation remains delivery demand while future recurring work is checked separately", () => {
  const run = (added = {}) =>
    priorityCapacitySchedule({
      ...base,
      horizonYears: 1,
      workforce: { ...workforce, defaultProductiveHours: 1200 },
      added,
      planning: planning([
        improvement("blocked", 3, {
          effortHours: 1200,
          dependencyIds: ["missing"],
          recurringHoursPerMonth: 50,
        }),
      ]),
    });
  const before = run().resourceRequirements!.teams[0];
  const after = run({ eng: 1 }).resourceRequirements!.teams[0];
  assert.equal(before.implementationHours, 1200);
  assert.equal(before.operationalHours, 0);
  assert.equal(before.ongoingHoursPerMonth, 50);
  assert.equal(before.sustainingFte, 0);
  assert.equal(before.additionalFte, 0);
  assert.equal(after.additionalFte, 0);
});

test("adding Engineering and Architecture capacity cannot bring forward a recurring workload penalty", () => {
  const rows = Array.from({ length: 8 }, (_, n) =>
    improvement(String(n), 5 - (n % 3), {
      effortHours: 400,
      recurringHoursPerMonth: 8,
      dependencyIds: n === 7 ? ["0"] : [],
    }),
  );
  rows.push(
    improvement("architecture", 4, {
      teamId: "arch",
      effortHours: 500,
      recurringHoursPerMonth: 15,
    }),
  );
  const input = {
    ...base,
    horizonYears: 3,
    workforce: {
      ...workforce,
      defaultProductiveHours: 1200,
      positions: [position("p1"), position("architect", { teamId: "arch" })],
    },
    planning: planning(rows),
  };
  const before = priorityCapacitySchedule(input);
  const after = priorityCapacitySchedule({
    ...input,
    added: { eng: 2, arch: 1 },
  });
  assert.ok(
    deliveryOutcome(after).scheduled >= deliveryOutcome(before).scheduled,
  );
  assert.ok(
    after.resourceRequirements!.additionalFte <=
      before.resourceRequirements!.additionalFte,
  );
  for (const resource of after.resources)
    for (const m of resource.months)
      assert.ok(
        m.allocated <= Math.max(0, m.productive - m.operational) + 1e-6,
      );
});

test("supporting teams have conditional dates and retain full demand without invented capacity", () => {
  const first = improvement("a", 4, { effortHours: 120 });
  first.teamEfforts = [
    {
      teamId: "eng",
      hours: 120,
      recurringHoursPerMonth: 0,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
    },
    {
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
      teamId: "support",
      hours: 240,
      recurringHoursPerMonth: 20,
    },
  ] as PlanningRow["teamEfforts"];
  const s = priorityCapacitySchedule({
    ...base,
    planning: planning([
      first,
      improvement("b", 3, { dependencyIds: ["a"], effortHours: 100 }),
    ]),
  });
  assert.ok(s.improvements.every((i) => i.end && i.conditional && !i.feasible));
  assert.equal(deliveryOutcome(s).conditional, 2);
  assert.equal(deliveryOutcome(s).allComplete, null);
  const supporting = s.resourceRequirements!.teams.find(
    (t) => t.teamId === "support",
  )!;
  assert.equal(supporting.implementationHours, 240);
  assert.equal(supporting.ongoingHoursPerMonth, 20);
  assert.equal(supporting.productiveHours, null);
  assert.equal(supporting.additionalFte, null);
  assert.equal(s.resources.length, 1);
});

test("an empty supporting team inside the saved boundary has staffing demand and supports headcount simulation", () => {
  const w: WorkforceData = {
    ...workforce,
    defaultProductiveHours: 1200,
    pillars: [{ id: "p", key: "p", name: "Pillar" }],
    teams: [
      {
        id: "eng",
        name: "Engineering",
        pillarId: "p",
        description: "",
        active: true,
        revision: "r",
        responsibilityCount: 0,
      },
      {
        id: "support",
        name: "Support",
        pillarId: "p",
        description: "",
        active: true,
        revision: "r",
        responsibilityCount: 0,
      },
    ],
    positions: [position("p1", { pillarId: "p" })],
  };
  const input = {
    ...base,
    workforce: w,
    horizonYears: 1,
    planning: planning([
      improvement("support", 3, { teamId: "support", effortHours: 600 }),
    ]),
  };
  const before = priorityCapacitySchedule(input);
  const need = before.resourceRequirements!.teams.find(
    (t) => t.teamId === "support",
  )!;
  assert.equal(need.managed, true);
  assert.equal(need.additionalFte, 0.5);
  assert.equal(need.productiveHours, 0);
  const after = priorityCapacitySchedule({ ...input, added: { support: 1 } });
  assert.equal(after.improvements[0].state, "scheduled");
  assert.equal(after.improvements[0].conditional, undefined);
  assert.equal(
    after.resourceRequirements!.teams.find((t) => t.teamId === "support")!
      .additionalFte,
    0,
  );
  assert.equal(w.positions.length, 1);
});

test("future recurring demand starts after delivery and never before implementation or on blocked work", () => {
  const w = { ...workforce, defaultProductiveHours: 1200 };
  const s = priorityCapacitySchedule({
    ...base,
    workforce: w,
    horizonYears: 1,
    planning: planning([
      improvement("delivered", 5, {
        effortHours: 600,
        recurringHoursPerMonth: 20,
      }),
      improvement("blocked", 1, {
        effortHours: 100,
        recurringHoursPerMonth: 70,
        dependencyIds: ["missing"],
      }),
    ]),
  });
  assert.equal(
    s.improvements.find((i) => i.id === "delivered")!.end,
    "2027-06-30",
  );
  const months = s.resources[0].months;
  assert.deepEqual(
    months.slice(0, 6).map((m) => m.operational),
    Array(6).fill(0),
  );
  assert.deepEqual(
    months.slice(6).map((m) => m.operational),
    Array(6).fill(20),
  );
  const req = s.resourceRequirements!.teams[0];
  assert.equal(req.implementationHours, 700);
  assert.equal(req.ongoingHoursPerMonth, 90);
  assert.equal(req.operationalHours, 120);
  assert.equal(req.unscheduledHours, 100);
  assert.equal(req.additionalFte, 0);
  assert.equal(req.sustainingFte, 0);
  assert.equal(s.resourceRequirements!.deliveryValidated, false);
});

test("post-delivery operating shortfalls are conditional without erasing implementation or starting operations early", () => {
  const s = priorityCapacitySchedule({
    ...base,
    workforce: { ...workforce, defaultProductiveHours: 1200 },
    horizonYears: 1,
    planning: planning([
      improvement("work", 3, { effortHours: 100, recurringHoursPerMonth: 120 }),
    ]),
  });
  const i = s.improvements[0];
  assert.equal(i.end, "2027-01-31");
  assert.equal(i.state, "scheduled");
  assert.equal(i.conditional, true);
  assert.equal(i.feasible, false);
  assert.equal(s.resources[0].months[0].operational, 0);
  assert.equal(s.resources[0].months[1].operational, 100);
  assert.equal(
    s
      .unvalidatedOperations!.filter((o) => o.month === 1)
      .reduce((n, o) => n + o.hours, 0),
    20,
  );
  assert.equal(deliveryOutcome(s).allComplete, null);
  const req = s.resourceRequirements!;
  assert.equal(req.teams[0].operationalHours, 1320);
  assert.equal(req.unmetOperationalHours, 220);
  assert.equal(req.teams[0].peakMonthlyShortfall, 20);
  assert.equal(req.additionalFte, 0.2);
  assert.equal(req.sustainingFte, 0.2);
  assert.equal(req.deliveryValidated, false);
  assert.ok(
    i.constraints.some(
      (c) => c.type === "capacity" && c.message.includes("Ongoing operations"),
    ),
  );
});

test("timing repair resolves operating conflicts without displacing earlier objective reservations", () => {
  const prerequisite = improvement("prerequisite", 1, {
    teamId: "arch",
    effortHours: 100,
  });
  const high = improvement("high", 1, {
    objectiveIds: ["first"],
    effortHours: 1100,
    dependencyIds: ["prerequisite"],
  });
  const low = improvement("low", 5, {
    objectiveIds: ["later"],
    teamId: "arch",
    effortHours: 100,
  });
  low.teamEfforts = [
    {
      teamId: "arch",
      hours: 100,
      recurringHoursPerMonth: 0,
      role: "",
      notes: "",
      startDate: null,
      endDate: null,
    },
    {
      teamId: "eng",
      hours: 0,
      recurringHoursPerMonth: 10,
      role: "",
      notes: "",
      startDate: null,
      endDate: null,
    },
  ];
  const data = planning([low, high, prerequisite]);
  data.options.objectives = [
    { id: "first", label: "First", priority: 5 },
    { id: "later", label: "Later", priority: 2 },
  ];
  const original = structuredClone(data);
  const s = priorityCapacitySchedule({
    ...base,
    horizonYears: 1,
    planning: data,
    workforce: {
      ...workforce,
      positions: [
        position("eng"),
        position("arch", { teamId: "arch", productiveHours: 2400 }),
      ],
    },
  });
  const highResult = s.improvements.find((i) => i.id === "high")!;
  assert.equal(highResult.start, "2027-02-01");
  assert.equal(highResult.end, "2027-12-31");
  assert.equal(highResult.feasible, true);
  assert.equal(
    highResult.allocations.reduce((n, a) => n + a.hours, 0),
    1100,
  );
  assert.equal(s.improvements.find((i) => i.id === "low")!.end, "2027-12-31");
  assert.ok(!s.improvements.find((i) => i.id === "low")!.conditional);
  assert.equal(
    s.unvalidatedOperations!.reduce((n, o) => n + o.hours, 0),
    0,
  );
  assert.equal(
    s.resourceRequirements!.teams.find((t) => t.teamId === "eng")!
      .ongoingHoursPerMonth,
    10,
  );
  for (const resource of s.resources)
    for (const m of resource.months)
      assert.ok(
        m.allocated <= Math.max(0, m.productive - m.operational) + 1e-6,
      );
  assert.deepEqual(data, original);
});

const gateWorkforce = {
  ...workforce,
  defaultProductiveHours: 1200,
  pillars: [
    { id: "sec", key: "secops", name: "Information Security" },
    { id: "it", key: "it", name: "Infrastructure" },
  ],
  teams: [
    { id: "eng", name: "Engineering", pillarId: "sec" },
    { id: "arch", name: "Architecture", pillarId: "sec" },
    { id: "net", name: "Network", pillarId: "it" },
  ],
  positions: [
    position("p1", { pillarId: "sec" }),
    position("p2", { pillarId: "sec", teamId: "arch" }),
    position("p3", { pillarId: "it", teamId: "net" }),
  ],
} as unknown as WorkforceData;
const shared = (
  id: string,
  priority: number,
  hours: Record<string, number>,
  patch: PlanningRow["values"] = {},
): PlanningRow => ({
  ...improvement(id, priority, {
    teamId: Object.keys(hours)[0],
    effortHours: Object.values(hours).reduce((n, h) => n + h, 0),
    ...patch,
  }),
  teamEfforts: Object.entries(hours).map(([teamId, h]) => ({
    teamId,
    pillarId: null,
    positionId: null,
    role: "",
    hours: h,
    recurringHoursPerMonth: 0,
    startDate: null,
    endDate: null,
    notes: "",
  })) as unknown as PlanningRow["teamEfforts"],
});
const gateInput = (rows: PlanningRow[]) => ({
  ...base,
  workforce: gateWorkforce,
  planning: planning(rows),
  optimization: false as const,
});

test("work waits until every team of the chosen pillar has time", () => {
  const rows = [
    // Fills Engineering for the first three months.
    shared("first", 5, { eng: 300 }),
    shared("second", 3, { eng: 100, arch: 100, net: 100 }),
  ];
  const input = gateInput(rows);
  const find = (s: ReturnType<typeof priorityCapacitySchedule>) =>
    s.improvements.find((i) => i.id === "second")!;
  const open = find(priorityCapacitySchedule(input));
  assert.equal(open.start, "2027-01-01", "other teams start it at once");
  const schedule = priorityCapacitySchedule({
    ...input,
    waitForPillarId: "sec",
  });
  const held = find(schedule);
  assert.equal(held.start, "2027-04-01");
  assert.ok(held.allocations.every((a) => a.month >= 3));
  assert.equal(held.unmetHours, 0);
  assert.equal(held.end, open.end, "waiting does not delay this finish");
  assert.deepEqual(
    priorityCapacitySchedule({ ...input, waitForPillarId: "missing" }),
    priorityCapacitySchedule(input),
  );
});

test("work the chosen pillar never reaches holds no other team's time", () => {
  const rows = [
    shared("all", 5, { eng: 3600 }),
    shared("never", 3, { eng: 40, net: 60 }),
    shared("elsewhere", 1, { net: 100 }),
  ];
  const s = priorityCapacitySchedule({
    ...gateInput(rows),
    waitForPillarId: "sec",
  });
  const never = s.improvements.find((i) => i.id === "never")!;
  assert.equal(never.start, null);
  assert.equal(never.state, "unscheduled");
  assert.equal(never.waitingFor, "Information Security");
  assert.deepEqual(never.allocations, []);
  assert.deepEqual(never.unallocated, [
    { teamId: "eng", hours: 40, reason: "capacity" },
    { teamId: "net", hours: 60, reason: "blocked" },
  ]);
  // Work without the chosen pillar is never held.
  assert.equal(
    s.improvements.find((i) => i.id === "elsewhere")!.start,
    "2027-01-01",
  );
});

test("waiting leaves work in progress where it is", () => {
  const rows = [
    shared("busy", 5, { eng: 300 }),
    shared(
      "running",
      1,
      { eng: 20, net: 20 },
      {
        status: "in-progress",
        startDate: "2027-01-01",
        endDate: "2027-06-30",
      },
    ),
  ];
  const input = gateInput(rows);
  const pick = (s: ReturnType<typeof priorityCapacitySchedule>) =>
    s.improvements.find((i) => i.id === "running");
  assert.deepEqual(
    pick(priorityCapacitySchedule({ ...input, waitForPillarId: "sec" })),
    pick(priorityCapacitySchedule(input)),
  );
});
