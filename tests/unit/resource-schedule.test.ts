import test from "node:test";
import assert from "node:assert/strict";
import { resourceSchedule } from "../../src/lib/domain/resource-schedule";
import { staffingNeed } from "../../src/lib/domain/plan-need";
import { buildImprovementPlan } from "../../src/lib/domain/improvement-plan";
import { scenarioSchedule } from "../../src/lib/domain/scenario-schedule";
import {
  schedulingAssumptions,
  scenarioHorizon,
  scenarioAssumptions,
} from "../../src/lib/domain/scenario-assumptions";
import { defaultMethods } from "../../src/lib/domain/methods";
import { operationalHoursInYear } from "../../src/lib/domain/team-capacity";
import type {
  WorkforceData,
  PositionView,
} from "../../src/lib/domain/workforce";
import type { PlanningData, PlanningRow } from "../../src/lib/domain/planning";
import type { FinanceData, FinanceRow } from "../../src/lib/domain/finance";
function position(id = "p", patch: Partial<PositionView> = {}): PositionView {
  return {
    id,
    title: id,
    revision: "r",
    status: "filled",
    pillarId: null,
    fte: 1,
    annualCost: 100000,
    currency: "USD",
    startYear: null,
    justification: null,
    teamId: "team",
    productiveHours: 1200,
    ...patch,
  };
}
function improvement(
  id = "a",
  hours: number | null = 100,
  patch: PlanningRow["values"] = {},
): PlanningRow {
  return {
    id,
    revision: "r",
    kind: "initiative",
    values: {
      title: id,
      status: "planned",
      priority: 3,
      effortHours: hours,
      teamId: "team",
      dependencyIds: [],
      technologyIds: [],
      positionIds: [],
      capabilityIds: [],
      objectiveIds: [],
      ...patch,
    },
  };
}
function setup() {
  const workforce: WorkforceData = {
    positions: [position()],
    pillars: [],
    ownership: [],
    bauWork: [
      {
        id: "b",
        revision: "r",
        title: "operations",
        positionId: "p",
        active: true,
        hoursPerYear: 600,
        notes: "",
      },
    ],
  };
  return {
    startYear: 2027,
    fiscalStartMonth: 1,
    workforce,
    rows: [improvement()],
    selectedIds: ["a"],
    members: [],
    assumptions: schedulingAssumptions.parse({}),
    funding: {},
  } satisfies Parameters<typeof resourceSchedule>[0];
}

test("completed recurring allocations charge each team once instead of the initiative summary", () => {
  const input = setup();
  input.workforce.bauWork = [];
  input.workforce.positions.push(position("support", { teamId: "support" }));
  input.rows[0].values.status = "completed";
  input.rows[0].values.recurringHoursPerMonth = 999;
  input.rows[0].teamEfforts = [
    {
      teamId: "team",
      hours: 20,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
      recurringHoursPerMonth: 10,
    },
    {
      teamId: "support",
      hours: 20,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
      recurringHoursPerMonth: 25,
    },
  ];
  const result = resourceSchedule(input);
  assert.equal(
    result.resources.find((r) => r.id === "p")!.months[0].operational,
    10,
  );
  assert.equal(
    result.resources.find((r) => r.id === "support")!.months[0].operational,
    25,
  );
});
test("same-team operating demand and savings are netted before checking capacity", () => {
  for (const reverse of [false, true])
    for (const completed of [false, true]) {
      const input = setup();
      input.workforce.bauWork = [];
      input.rows[0].values.status = completed ? "completed" : "planned";
      const lines = [
        {
          teamId: "team",
          positionId: "p",
          hours: 10,
          role: "",
          startDate: null,
          endDate: null,
          notes: "",
          recurringHoursPerMonth: 120,
        },
        {
          teamId: "team",
          positionId: null,
          hours: 10,
          role: "",
          startDate: null,
          endDate: null,
          notes: "",
          recurringHoursPerMonth: -50,
        },
      ];
      input.rows[0].teamEfforts = reverse ? lines.reverse() : lines;
      const result = resourceSchedule(input);
      assert.equal(result.resources[0].months[1].operational, 70);
      if (!completed) assert.equal(result.improvements[0].feasible, true);
    }
});

test("planned recurring support demand survives an owner operating shortfall", () => {
  const input = setup();
  input.workforce.bauWork = [];
  input.workforce.positions.push(position("support", { teamId: "support" }));
  input.rows[0].values.recurringHoursPerMonth = 999;
  input.rows[0].teamEfforts = [
    {
      teamId: "team",
      hours: 10,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
      recurringHoursPerMonth: 120,
    },
    {
      teamId: "support",
      hours: 10,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
      recurringHoursPerMonth: 25,
    },
  ];
  const result = resourceSchedule(input);
  assert.equal(result.improvements[0].feasible, false);
  assert.equal(
    result.resources.find((r) => r.id === "p")!.months[1].operational,
    100,
  );
  assert.equal(
    result.resources.find((r) => r.id === "support")!.months[1].operational,
    25,
  );
  assert.equal(
    result.unvalidatedOperations!.find(
      (o) => o.teamId === "team" && o.month === 1,
    )!.hours,
    20,
  );
});

test("external collaboration preserves calculated internal work without guaranteeing delivery", () => {
  const input = { ...setup(), horizonYears: 1 };
  input.rows[0].values.endDate = "2027-12-31";
  input.rows[0].teamEfforts = [
    {
      teamId: "team",
      positionId: "p",
      hours: 100,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
    },
    {
      teamId: "external-it",
      positionId: null,
      hours: 900,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
    },
  ];
  const schedule = resourceSchedule(input);
  const need = staffingNeed(schedule, 2027)[0];
  assert.equal(schedule.improvements[0].unmetHours, 900);
  assert.equal(schedule.improvements[0].internalStart, "2027-01-01");
  assert.equal(schedule.improvements[0].internalEnd, "2027-02-28");
  assert.equal(schedule.improvements[0].internalScheduled, true);
  assert.equal(schedule.improvements[0].end, null);
  assert.equal(
    schedule.improvements[0].allocations.reduce((sum, a) => sum + a.hours, 0),
    100,
  );
  assert.equal(schedule.improvements[0].feasible, false);
  assert.equal(need.fte, 0);
  assert.equal(need.unvalidatedHours, 900);
  assert.equal(need.externalHours, 900);
});

test("enterprise roadmap does not convert an unstaffed collaboration team into a security hiring requirement", () => {
  const input = setup();
  input.workforce.teams = [
    {
      id: "external-it",
      name: "External IT",
      pillarId: "other",
      active: true,
      description: "",
      revision: "r",
      responsibilityCount: 0,
    },
  ];
  input.rows[0].values.teamId = "external-it";
  input.rows[0].values.endDate = "2027-12-31";
  const data: PlanningData = {
    rows: input.rows,
    options: { functions: [], positions: [], capabilities: [], objectives: [] },
  };
  const plan = buildImprovementPlan(
    data,
    input.workforce,
    defaultMethods,
    "2027-01-01",
  );
  assert.equal(
    plan.teams.find((t) => t.id === "external-it")!.years[0].fteNeeded,
    null,
  );
});

test("known internal unmet capacity remains attributed to its actual team", () => {
  const input = { ...setup(), horizonYears: 1 };
  input.rows[0].values.effortHours = 1000;
  input.rows[0].values.endDate = "2027-12-31";
  const need = staffingNeed(resourceSchedule(input), 2027)[0];
  assert.equal(need.hours, 400);
  assert.equal(need.teams[0].teamId, "team");
  assert.equal(need.unvalidatedHours, 0);
});

test("infeasible ongoing operations retain phased demand and separate sustaining requirements without overbooking", () => {
  const input = { ...setup(), horizonYears: 1 };
  input.rows[0].values.effortHours = 1;
  input.rows[0].values.recurringHoursPerMonth = 120;
  input.rows[0].values.endDate = "2027-12-31";
  const schedule = resourceSchedule(input);
  assert.equal(schedule.improvements[0].end, null);
  assert.equal(schedule.improvements[0].feasible, false);
  assert.equal(schedule.improvements[0].unmetHours, 0);
  assert.equal(schedule.resources[0].months[1].operational, 100);
  assert.equal(schedule.resources[0].months[1].remaining, 0);
  assert.equal(staffingNeed(schedule, 2027)[0].unvalidatedHours, 770);
  assert.equal(
    schedule.unvalidatedOperations!.reduce((n, o) => n + o.hours, 0),
    770,
  );
  assert.equal(schedule.resourceRequirements!.teams[0].additionalHours, 721);
  assert.equal(schedule.resourceRequirements!.teams[0].sustainingHours, 840);
  assert.equal(schedule.resourceRequirements!.unmetOperationalHours, 770);
  assert.equal(schedule.resourceRequirements!.deliveryValidated, false);
});

test("external and unassigned ongoing operations remain visible in their actual years without internal hires", () => {
  for (const owner of ["external-it", null]) {
    const input = { ...setup(), horizonYears: 2 };
    input.workforce.bauWork = [];
    input.rows[0].values.teamId = owner;
    input.rows[0].values.recurringHoursPerMonth = 120;
    input.rows[0].values.endDate = "2027-12-31";
    input.rows[0].teamEfforts = [
      {
        teamId: "team",
        positionId: "p",
        hours: 100,
        role: "",
        startDate: null,
        endDate: null,
        notes: "",
      },
    ];
    const schedule = resourceSchedule(input),
      need = staffingNeed(schedule, 2027);
    assert.equal(schedule.improvements[0].feasible, false);
    assert.equal(need[0].fte, 0);
    assert.equal(need[0].externalHours, owner ? 1320 : 0);
    assert.equal(need[1].externalHours, owner ? 1440 : 0);
  }
});

test("a fixed window blocked by a completed predecessor discloses all unplaced work", () => {
  const input = setup();
  input.rows = [
    improvement("done", 0, { status: "completed", endDate: "2027-06-30" }),
    improvement("fixed", 100, {
      investmentState: "approved",
      startDate: "2027-01-01",
      endDate: "2027-03-31",
      dependencyIds: ["done"],
    }),
  ];
  input.selectedIds = ["fixed"];
  const need = staffingNeed(resourceSchedule(input), 2027)[0];
  assert.equal(need.fte, 0);
  assert.equal(need.unvalidatedHours, 100);
});

test("pillar leader and team member labor consume their own unique position capacity", () => {
  const input = setup();
  input.workforce.bauWork = [];
  input.workforce.positions = [
    position("leader", { teamId: null, pillarId: "security" }),
    position("member", { pillarId: "security" }),
  ];
  input.rows[0].teamEfforts = [
    {
      teamId: null,
      pillarId: "security",
      positionId: "leader",
      hours: 100,
      role: "Leader",
      startDate: null,
      endDate: null,
      notes: "",
    },
    {
      teamId: "team",
      positionId: "member",
      hours: 100,
      role: "Member",
      startDate: null,
      endDate: null,
      notes: "",
    },
  ];
  const result = resourceSchedule(input);
  assert.equal(result.improvements[0].unmetHours, 0);
  assert.equal(result.improvements[0].end, "2027-01-31");
  assert.deepEqual(
    result.improvements[0].allocations
      .map((a) => [a.positionId, a.hours])
      .sort(),
    [
      ["leader", 100],
      ["member", 100],
    ],
  );
  input.rows[0].teamEfforts = [
    {
      teamId: null,
      pillarId: "security",
      positionId: null,
      hours: 150,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
    },
  ];
  const pooled = resourceSchedule(input);
  assert.equal(pooled.improvements[0].end, "2027-02-28");
  assert.ok(
    pooled.improvements[0].allocations.every((a) => a.positionId === "leader"),
  );
});
test("monthly operational demand is deducted first; stable deterministic allocations never exceed known capacity", () => {
  const input = setup();
  input.rows = [improvement("b", 100), improvement("a", 150)];
  input.selectedIds = ["b", "a"];
  const before = JSON.stringify(input),
    r = resourceSchedule(input);
  assert.equal(r.resources[0].months[0].productive, 100);
  assert.equal(r.resources[0].months[0].operational, 50);
  assert.equal(r.improvements.find((i) => i.id === "a")!.end, "2027-03-31");
  assert.equal(r.improvements.find((i) => i.id === "b")!.start, "2027-04-01");
  assert.ok(r.resources.every((p) => p.months.every((m) => m.remaining >= 0)));
  assert.deepEqual(
    r,
    resourceSchedule({ ...input, rows: [...input.rows].reverse() }),
  );
  assert.equal(JSON.stringify(input), before);
});
test("vacancies supply no automatic capacity; included proposed hires require dates and prorate partial month and year", () => {
  const input = setup();
  input.workforce.bauWork = [];
  input.workforce.positions = [position("p", { status: "vacant" })];
  assert.equal(
    resourceSchedule(input).resources[0].months.reduce(
      (s, m) => s + m.productive,
      0,
    ),
    0,
  );
  input.workforce.positions = [position("p", { status: "proposed" })];
  input.members = [
    { positionId: "p", included: true, startDate: "2027-07-16" },
  ] as never;
  const r = resourceSchedule(input),
    months = r.resources[0].months;
  assert.equal(
    months.slice(0, 6).reduce((s, m) => s + m.productive, 0),
    0,
  );
  assert.ok(Math.abs(months[6].productive - (100 * 16) / 31) < 1e-8);
  assert.ok(r.improvements[0].start! >= "2027-07-16");
  assert.equal(
    months.slice(7, 12).reduce((s, m) => s + m.productive, 0),
    500,
  );
});
test("multi-position and pooled team effort share residual capacity without duplication", () => {
  const input = setup();
  input.workforce.bauWork = [];
  input.workforce.positions.push(position("q"));
  input.rows[0].teamEfforts = [
    {
      positionId: "p",
      teamId: "team",
      hours: 150,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
    },
    {
      positionId: null,
      teamId: "team",
      hours: 250,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
    },
  ];
  const r = resourceSchedule(input);
  assert.equal(r.improvements[0].end, "2027-02-28");
  assert.equal(
    r.improvements[0].allocations.reduce((s, a) => s + a.hours, 0),
    400,
  );
  assert.ok(
    r.resources.every((p) =>
      p.months.every((m) => m.allocated <= m.productive),
    ),
  );
});
test("dependencies precede work, omitted/deferred dependencies block and cycles are explicit", () => {
  const input = setup();
  input.rows = [
    improvement("a", 50, { dependencyIds: ["b"] }),
    improvement("b", 50),
  ];
  input.selectedIds = ["a", "b"];
  let r = resourceSchedule(input);
  assert.equal(r.improvements.find((i) => i.id === "a")!.start, "2027-02-01");
  input.rows[1].values.dependencyIds = ["a"];
  r = resourceSchedule(input);
  assert.ok(
    r.improvements.every(
      (i) => !i.feasible && i.constraints.some((c) => c.type === "invalid"),
    ),
  );
  input.selectedIds = ["a"];
  assert.ok(
    resourceSchedule(input).improvements[0].constraints.some(
      (c) => c.type === "dependency",
    ),
  );
});
test("funding availability delays work; unknown funding and unverified external resources prevent feasibility", () => {
  const input = setup();
  let r = resourceSchedule({
    ...input,
    funding: { a: { from: "2028-01-01" } },
  });
  assert.equal(r.improvements[0].start, "2028-01-01");
  r = resourceSchedule({
    ...input,
    funding: { a: { from: null, message: "Unknown cost" } },
  });
  assert.equal(r.improvements[0].end, null);
  assert.match(r.improvements[0].constraints[0].message, /Unknown cost/);
  input.assumptions.teamKinds.team = "external";
  r = resourceSchedule(input);
  assert.equal(r.improvements[0].feasible, false);
  assert.ok(r.improvements[0].constraints.some((c) => c.type === "external"));
});
test("fixed commitments expose overload, requested dates stay intact; missing estimates and horizon overruns stay explicit", () => {
  const input = setup();
  input.rows = [
    improvement("a", 150, {
      startDate: "2027-01-01",
      endDate: "2027-01-31",
      investmentState: "approved",
    }),
  ];
  let r = resourceSchedule(input);
  assert.equal(r.improvements[0].targetEnd, "2027-01-31");
  assert.equal(r.improvements[0].feasible, false);
  assert.ok(r.improvements[0].constraints.some((c) => c.type === "commitment"));
  assert.equal(r.resources[0].months[0].remaining, -100);
  input.rows = [improvement("a", null)];
  r = resourceSchedule(input);
  assert.ok(r.improvements[0].constraints.some((c) => c.type === "estimate"));
  input.rows = [improvement("a", 4000)];
  r = resourceSchedule(input);
  assert.equal(r.improvements[0].unmetHours, 1000);
  assert.ok(r.improvements[0].constraints.some((c) => c.type === "horizon"));
});
test("dates on proposed or planned work are desired, not commitments", () => {
  const input = setup();
  for (const status of ["proposed", "planned"]) {
    input.rows = [
      improvement("a", 150, {
        status,
        investmentState: "proposed",
        startDate: "2027-01-01",
        endDate: "2027-01-31",
      }),
    ];
    const r = resourceSchedule(input).improvements[0];
    assert.equal(r.fixed, false);
    assert.equal(r.targetEnd, "2027-01-31");
    assert.ok(!r.constraints.some((c) => c.type === "commitment"));
  }
});
test("priority, in-progress reservations, defaults, dated BAU and scenario workload overrides use existing records", () => {
  const input = setup();
  input.workforce.positions[0].productiveHours = null;
  input.workforce.defaultProductiveHours = 1500;
  input.workforce.bauWork![0].startDate = "2027-07-01";
  input.assumptions.operationalMultiplier = 0.5;
  input.rows = [
    improvement("a", 100, { priority: 5 }),
    improvement("b", 100, { status: "in-progress", priority: 1 }),
  ];
  input.selectedIds = ["a", "b"];
  const r = resourceSchedule(input);
  assert.equal(r.defaultProductiveHours, 1500);
  assert.equal(r.resources[0].months[0].operational, 0);
  assert.equal(r.resources[0].months[6].operational, 25);
  assert.equal(r.improvements.find((i) => i.id === "b")!.start, "2027-01-01");
  assert.equal(r.improvements.find((i) => i.id === "a")!.end, "2027-02-28");
});
test("scenario adapter never gates work on funding; required technology timing and snapshots are independent values", () => {
  const input = setup();
  const planning: PlanningData = {
    rows: [
      improvement("a", 100, {
        technologyIds: ["t"],
        oneTimeCost: 0,
        recurringCost: 0,
        startDate: "2027-01-01",
        currency: "USD",
      }),
      {
        id: "t",
        kind: "technology",
        revision: "r",
        values: {
          title: "Purchase",
          state: "proposed",
          startDate: "2027-01-01",
          implementationCost: 100,
          annualLicenseCost: 0,
          annualOperatingCost: 0,
          currency: "USD",
        },
      },
    ],
    options: { functions: [], positions: [], capabilities: [], objectives: [] },
  };
  const row: FinanceRow = {
    id: "s",
    kind: "scenario",
    revision: "r",
    values: {
      title: "Scenario",
      kind: "alternative-funding",
      methodVersionId: defaultMethods.id,
      startYear: 2027,
      fiscalStartMonth: 1,
      currency: "USD",
      active: true,
      source: "",
    },
  };
  const finance: FinanceData = {
    methods: [defaultMethods],
    rows: [
      row,
      ...["a", "t"].map((id): FinanceRow => ({
        id: `item:${id}`,
        kind: "item",
        revision: "r",
        values: {
          scenarioId: "s",
          title: id,
          initiativeId: id === "a" ? id : null,
          technologyId: id === "t" ? id : null,
          positionId: null,
          included: true,
          startDate: id === "t" ? "2028-01-01" : null,
          endDate: null,
          source: "",
          deferral: "",
        },
      })),
    ],
  };
  // No funding limit at all: requirements and delivery are still calculated.
  let r = scenarioSchedule(finance, planning, input.workforce, [], row);
  assert.equal(r.improvements[0].feasible, true);
  assert.equal(r.improvements[0].start, "2028-01-01");
  assert.ok(!r.improvements[0].constraints.some((c) => c.type === "funding"));
  for (let year = 2027; year < 2032; year++)
    finance.rows.push({
      id: `budget:${year}`,
      kind: "budget",
      revision: "r",
      values: {
        title: "Limit",
        scenarioId: "s",
        year,
        amount: "1000000",
        source: "",
      },
    });
  const before = JSON.stringify({
    finance,
    planning,
    workforce: input.workforce,
  });
  r = scenarioSchedule(finance, planning, input.workforce, [], row);
  assert.equal(
    r.improvements[0].start,
    "2028-01-01",
    JSON.stringify(r.improvements[0]),
  );
  assert.equal(
    JSON.stringify({ finance, planning, workforce: input.workforce }),
    before,
  );
  const frozen = JSON.parse(JSON.stringify(r));
  input.workforce.positions[0].fte = 0.5;
  scenarioSchedule(finance, planning, input.workforce, [], row);
  assert.deepEqual(r, frozen);
  // An unknown cost leaves the ledger incomplete but never hides the delivery.
  planning.rows[1].values.implementationCost = null;
  input.workforce.positions[0].fte = 1; // undo the 0.5 FTE used only for the frozen-result check (it leaves no hours beside BAU)
  r = scenarioSchedule(finance, planning, input.workforce, [], row);
  assert.equal(
    r.improvements[0].feasible,
    true,
    JSON.stringify(r.improvements[0]),
  );
});
test("authorized vacancies supply hours from their anticipated fill date without a scenario selection", () => {
  const input = setup();
  input.workforce.bauWork = [];
  input.workforce.positions = [
    position("p", { status: "vacant", anticipatedFillDate: "2027-07-01" }),
  ];
  const r = resourceSchedule(input),
    months = r.resources[0].months;
  assert.equal(
    months.slice(0, 6).reduce((s, m) => s + m.productive, 0),
    0,
  );
  assert.equal(months[6].productive, 100);
  assert.ok(r.improvements[0].start! >= "2027-07-01");
  input.workforce.positions = [position("p", { status: "vacant" })];
  assert.match(
    resourceSchedule(input).resources[0].uncertainty!,
    /No anticipated fill date/,
  );
});

test("dated operational annualization reconciles the team view with monthly schedules including leap February", () => {
  const input = setup();
  input.startYear = 2028;
  const b = input.workforce.bauWork![0];
  b.startDate = "2028-02-15";
  b.endDate = "2028-07-31";
  const r = resourceSchedule(input);
  const operational = r.resources[0].months
    .slice(0, 12)
    .reduce((s, m) => s + m.operational, 0);
  assert.equal(operational, operationalHoursInYear(b, 2028));
  assert.ok(
    Math.abs(r.resources[0].months[1].operational - (50 * 15) / 29) < 1e-8,
  );
});
test("resource availability and retirement limit eligibility; infeasible operations preserve demand without changing implementation allocations", () => {
  const input = setup();
  input.workforce.bauWork = [];
  input.workforce.positions.push(position("q", { teamId: "other" }));
  input.rows = [improvement("a", 50, { positionIds: ["q"] })];
  let r = resourceSchedule({
    ...input,
    members: [{ positionId: "q", included: true, startDate: "2028-01-01" }],
  });
  assert.equal(r.improvements[0].start, "2028-01-01");
  input.rows = [improvement("a", 50, { recurringHoursPerMonth: 200 })];
  r = resourceSchedule(input);
  assert.equal(r.improvements[0].feasible, false);
  assert.ok(r.improvements[0].constraints.some((c) => c.type === "capacity"));
  assert.equal(r.resources.find((p) => p.id === "p")!.months[1].remaining, 0);
  assert.equal(
    r.resources.find((p) => p.id === "p")!.months[1].operational,
    100,
  );
  assert.equal(r.unvalidatedOperations!.find((o) => o.month === 1)!.hours, 100);
  assert.equal(
    r.improvements[0].allocations.reduce((s, a) => s + a.hours, 0),
    50,
  );
  input.rows = [improvement("a", 0)];
  r = resourceSchedule({ ...input, funding: { a: { from: "2033-01-01" } } });
  assert.equal(r.improvements[0].end, null);
  assert.ok(r.improvements[0].constraints.some((c) => c.type === "horizon"));
  input.rows = [improvement("a", 250)];
  r = resourceSchedule({
    ...input,
    funding: { a: { from: "2027-01-01", until: "2027-01-31" } },
  });
  assert.equal(r.improvements[0].end, null);
});
test("unknown staffing finance cannot create new capacity; assumptions validate rather than accepting negative hours", () => {
  const input = setup();
  input.workforce.positions[0].status = "proposed";
  const r = resourceSchedule({
    ...input,
    members: [{ positionId: "p", included: true, startDate: "2027-01-01" }],
    resourceFunding: { p: { from: null, message: "Personnel cost unknown" } },
  });
  assert.equal(r.resources[0].months[0].productive, 0);
  assert.match(r.resources[0].uncertainty!, /Personnel cost unknown/);
  assert.equal(r.improvements[0].feasible, false);
  assert.equal(
    schedulingAssumptions.safeParse({ productiveHours: -1 }).success,
    false,
  );
  assert.equal(
    schedulingAssumptions.safeParse({ improvements: { a: { priority: 6 } } })
      .success,
    false,
  );
});
test("hundreds of initiatives and multiple resource streams remain deterministic without excess allocations", () => {
  const input = setup();
  input.workforce.bauWork = [];
  input.workforce.positions = Array.from({ length: 12 }, (_, n) =>
    position(`p${n}`),
  );
  input.rows = Array.from({ length: 500 }, (_, n) =>
    improvement(`improvement-${String(n).padStart(3, "0")}`, 100, {
      priority: (n % 5) + 1,
    }),
  );
  input.selectedIds = input.rows.map((r) => r.id);
  const before = performance.now(),
    r = resourceSchedule(input),
    elapsed = performance.now() - before;
  assert.equal(r.improvements.length, 500);
  assert.ok(
    r.resources.every((p) =>
      p.months.every((m) => m.allocated <= m.productive + 1e-6),
    ),
  );
  assert.ok(elapsed < 5000, `500 initiatives took ${elapsed} ms`);
  assert.deepEqual(
    r,
    resourceSchedule({ ...input, rows: [...input.rows].reverse() }),
  );
});

test("in-progress commitments starting before the horizon reserve their remaining estimate inside the horizon", () => {
  const input = setup();
  input.rows = [
    improvement("a", 100, {
      status: "in-progress",
      startDate: "2026-11-01",
      endDate: "2027-02-28",
    }),
  ];
  const r = resourceSchedule(input);
  assert.equal(r.improvements[0].feasible, true);
  assert.equal(r.improvements[0].end, "2027-02-28");
  assert.equal(
    r.improvements[0].allocations.reduce((s, a) => s + a.hours, 0),
    100,
  );
});

test("recurring effort savings cannot create capacity beyond productive hours", () => {
  const input = setup();
  input.rows = [
    improvement("a", 50, { recurringHoursPerMonth: -500 }),
    improvement("b", 500),
  ];
  input.selectedIds = ["a", "b"];
  let r = resourceSchedule(input);
  assert.ok(
    r.resources.every((p) =>
      p.months.every(
        (m) => m.operational >= 0 && m.allocated <= m.productive + 1e-6,
      ),
    ),
  );
  input.rows[0].values.status = "completed";
  r = resourceSchedule(input);
  assert.equal(r.resources[0].months[0].operational, 0);
  assert.ok(
    r.resources.every((p) =>
      p.months.every((m) => m.remaining <= m.productive),
    ),
  );
});

test("a committed window that ends before the plan starts says so instead of blaming capacity", () => {
  const input = setup();
  input.rows = [
    improvement("a", 100, {
      startDate: "2026-01-01",
      endDate: "2026-09-30",
      investmentState: "approved",
    }),
  ];
  const r = resourceSchedule(input).improvements[0];
  assert.equal(r.end, null);
  assert.ok(
    r.constraints.some(
      (c) =>
        c.type === "horizon" &&
        c.message.includes("before the plan starts (2027-01-01)"),
    ),
  );
  assert.ok(!r.constraints.some((c) => c.type === "capacity"));
  assert.equal(
    r.unallocated?.reduce((sum, line) => sum + line.hours, 0),
    100,
  );
});

test("repeated monthly constraints collapse into one line with a count and total hours", async () => {
  const { summarizeConstraints } =
    await import("../../src/lib/domain/resource-schedule");
  const message = "Analyst: fixed commitment exceeds monthly capacity.";
  const lines = summarizeConstraints([
    { type: "commitment", message, hours: 27.5 },
    { type: "commitment", message, hours: 27.5 },
    { type: "commitment", message, hours: 27.5 },
    { type: "funding", message: "Funding unverified." },
  ]);
  assert.deepEqual(
    lines.map((l) => l.message),
    [
      "Analyst: fixed commitment exceeds monthly capacity in 3 months: 82.5 h in total, about 27.5 h a month.",
      "Funding unverified.",
    ],
  );
});

test("equal priority goes to the earlier intended or desired completion, not the record ID", () => {
  const input = setup();
  input.rows = [
    improvement("a", 150, { targetPeriod: "FY2029" }),
    improvement("b", 150, { targetPeriod: "FY2028" }),
  ];
  input.selectedIds = ["a", "b"];
  const r = resourceSchedule(input);
  const end = (id: string) => r.improvements.find((i) => i.id === id)!.end!;
  assert.ok(end("b") < end("a"));
  // Intended dates on proposed work order and target the work but never fix it.
  input.rows = [
    improvement("a", 150, { targetPeriod: "FY2027" }),
    improvement("b", 150, {
      status: "proposed",
      startDate: "2027-01-01",
      endDate: "2027-02-28",
    }),
  ];
  const s = resourceSchedule(input);
  const b = s.improvements.find((i) => i.id === "b")!;
  assert.equal(b.fixed, false);
  assert.equal(b.targetEnd, "2027-02-28");
});

test("three-year resource allocation stops at month 36 and keeps legacy five-year default", () => {
  const input = {
    ...setup(),
    startYear: 2027,
    fiscalStartMonth: 10,
    horizonYears: 3,
  };
  const result = resourceSchedule(input);
  assert.equal(result.months.length, 36);
  assert.equal(result.start, "2026-10-01");
  assert.equal(result.end, "2029-09-30");
  assert.ok(result.resources.every((r) => r.months.length === 36));
  assert.ok(
    result.improvements.every((r) => r.allocations.every((a) => a.month < 36)),
  );
  assert.equal(resourceSchedule(setup()).months.length, 60);
});

test("scenario duration validates one through five years and legacy defaults stay five", () => {
  assert.equal(scenarioHorizon({}), 5);
  for (let horizonYears = 1; horizonYears <= 5; horizonYears++) {
    assert.equal(
      scenarioHorizon({ assumptions: JSON.stringify({ horizonYears }) }),
      horizonYears,
    );
    assert.equal(
      resourceSchedule({ ...setup(), horizonYears }).months.length,
      horizonYears * 12,
    );
  }
  for (const horizonYears of [0, 6, 2.5])
    assert.equal(
      scenarioAssumptions.safeParse({ horizonYears }).success,
      false,
    );
});

test("unassigned implementation work is an assignment issue rather than external participation", () => {
  const input = setup();
  input.rows[0].values.teamId = null;
  const result = resourceSchedule(input).improvements[0];
  assert.ok(result.constraints.some((c) => c.type === "assignment"));
  assert.ok(!result.constraints.some((c) => c.type === "external"));
  assert.ok(!result.constraints.some((c) => c.type === "horizon"));
  assert.equal(result.unallocated?.[0].reason, "assignment");
  const need = staffingNeed(resourceSchedule(input), 2027)[0];
  assert.equal(need.fte, 0);
  assert.equal(need.externalHours, 0);
  assert.equal(need.unvalidatedHours, 100);
});

test("external resource messages use team names and never resource identifiers", () => {
  const input = setup();
  input.workforce.teams = [
    {
      id: "outside-uuid",
      name: "Network & Telecom",
      pillarId: "other",
      active: true,
      description: "",
      revision: "r",
      responsibilityCount: 0,
    },
  ];
  input.rows[0].values.teamId = "outside-uuid";
  const result = resourceSchedule(input).improvements[0];
  assert.ok(
    result.constraints.some((c) => c.message.includes("Network & Telecom")),
  );
  assert.ok(
    result.constraints.every((c) => !c.message.includes("outside-uuid")),
  );
});

test("mixed collaboration retains a genuine internal shortage without treating collaborator hours as hires", () => {
  const input = { ...setup(), horizonYears: 1 };
  input.rows[0].values.endDate = "2027-12-31";
  input.rows[0].teamEfforts = [
    {
      teamId: "team",
      positionId: "p",
      hours: 1000,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
    },
    {
      teamId: "external-it",
      positionId: null,
      hours: 900,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
    },
  ];
  const schedule = resourceSchedule(input),
    work = schedule.improvements[0];
  assert.equal(
    work.allocations.reduce((sum, a) => sum + a.hours, 0),
    600,
  );
  assert.equal(work.internalScheduled, false);
  assert.equal(work.internalEnd, null);
  assert.equal(work.unmetHours, 1300);
  const need = staffingNeed(schedule, 2027)[0];
  assert.equal(need.hours, 400);
  assert.equal(need.externalHours, 900);
});

test("conditional ongoing demand stays visible while external delivery is unconfirmed", () => {
  const input = { ...setup(), horizonYears: 1 };
  input.rows[0].values.recurringHoursPerMonth = 30;
  input.rows[0].teamEfforts = [
    {
      teamId: "team",
      positionId: "p",
      hours: 50,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
    },
    {
      teamId: "external-it",
      positionId: null,
      hours: 20,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
    },
  ];
  const schedule = resourceSchedule(input);
  assert.equal(schedule.improvements[0].internalEnd, "2027-01-31");
  assert.equal(schedule.improvements[0].end, null);
  assert.equal(
    schedule.unvalidatedOperations?.reduce((sum, op) => sum + op.hours, 0),
    330,
  );
  assert.equal(schedule.resources[0].months[1].operational, 50);
  assert.equal(staffingNeed(schedule, 2027)[0].externalHours, 20);
  assert.equal(staffingNeed(schedule, 2027)[0].unvalidatedHours, 350);
});

test("ongoing capacity failures keep prerequisites blocked without dropping dependent resource demand", () => {
  const input = { ...setup(), horizonYears: 1 };
  input.workforce.bauWork = [];
  input.workforce.positions.push(position("b", { teamId: "other" }));
  input.rows = [
    improvement("root", 100, { recurringHoursPerMonth: 200 }),
    improvement("child", 100, { teamId: "other", dependencyIds: ["root"] }),
  ];
  input.selectedIds = ["root", "child"];
  const s = resourceSchedule(input),
    root = s.improvements.find((i) => i.id === "root")!,
    child = s.improvements.find((i) => i.id === "child")!;
  assert.equal(root.feasible, false);
  assert.equal(root.internalScheduled, true);
  assert.equal(
    child.allocations.reduce((n, a) => n + a.hours, 0),
    0,
  );
  assert.equal(
    child.unallocated?.reduce((n, line) => n + line.hours, 0),
    100,
  );
  assert.equal(s.resourceRequirements?.implementationHours, 200);
  assert.equal(child.start, null);
  assert.ok(s.resources.every((r) => r.months.every((m) => m.remaining >= 0)));
  assert.equal(
    s.unvalidatedOperations!.reduce((n, o) => n + o.hours, 0),
    1100,
  );
});

test("pooled BAU uses the existing allocator once and preserves position-backed forecasts", () => {
  const input: Parameters<typeof resourceSchedule>[0] = setup();
  input.horizonYears = 1;
  input.strategic = true;
  const before = resourceSchedule(input);
  input.workforce.bauWork = input.workforce.bauWork!.map((b) => ({
    ...b,
    positionId: null,
    teamId: "team",
  }));
  const after = resourceSchedule(input);
  assert.deepEqual(after.improvements, before.improvements);
  assert.deepEqual(after.resources, before.resources);
  assert.deepEqual(
    after.requirements?.baselineOperational,
    before.requirements?.baselineOperational,
  );
  assert.deepEqual(after.resourceRequirements, before.resourceRequirements);
});

test("team BAU remains a staffing requirement before the first position exists", () => {
  const input: Parameters<typeof resourceSchedule>[0] = setup();
  input.horizonYears = 1;
  input.workforce.positions = [];
  input.workforce.defaultProductiveHours = 1200;
  input.workforce.bauWork = [
    {
      id: "pooled",
      revision: "r",
      title: "Operations",
      positionId: null,
      teamId: "team",
      hoursPerYear: 600,
      active: true,
      notes: "",
    },
  ];
  input.rows = [];
  input.selectedIds = [];
  const schedule = resourceSchedule(input);
  assert.equal(schedule.resources.length, 0);
  const requirement = schedule.resourceRequirements!.teams.find(
    (t) => t.teamId === "team",
  )!;
  assert.equal(requirement.operationalHours, 600);
  assert.equal(requirement.unmetOperationalHours, 600);
  assert.equal(schedule.resourceRequirements!.deliveryValidated, false);
  assert.equal(requirement.additionalFte, 0.5);
  assert.equal(requirement.sustainingFte, 0.5);
});

test("dated pooled BAU changes delivery without manufacturing capacity", () => {
  const input: Parameters<typeof resourceSchedule>[0] = setup();
  input.horizonYears = 1;
  input.strategic = true;
  input.workforce.bauWork = [
    {
      id: "pooled",
      revision: "r",
      title: "Operations",
      positionId: null,
      teamId: "team",
      hoursPerYear: 1200,
      startDate: "2027-01-01",
      endDate: "2027-03-31",
      active: true,
      notes: "",
    },
  ];
  const result = resourceSchedule(input);
  assert.equal(result.improvements[0].start, "2027-04-01");
  assert.equal(
    result.resources[0].months.reduce((n, m) => n + m.productive, 0),
    1200,
  );
  assert.equal(
    result.resources[0].months.reduce((n, m) => n + m.operational, 0),
    300,
  );
});
