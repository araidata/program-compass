import test from "node:test";
import assert from "node:assert/strict";
import { teamCapacity } from "../../src/lib/domain/team-capacity";
import { resourceSchedule } from "../../src/lib/domain/resource-schedule";
import { schedulingAssumptions } from "../../src/lib/domain/scenario-assumptions";
import { headcountTemplates } from "../../src/lib/domain/priority-schedule";
import { planningWorkforce } from "../../src/lib/domain/planning-boundary";
import { isDeliveryPosition } from "../../src/lib/domain/position-status";
import { scheduleCapacity } from "../../src/lib/domain/capacity-strip";
import { staffingNeed } from "../../src/lib/domain/plan-need";
import { costLines } from "../../src/lib/domain/finance";
import { positionInput } from "../../src/lib/domain/workforce";
import type {
  PositionView,
  WorkforceData,
} from "../../src/lib/domain/workforce";

const role = (id: string, title: string): PositionView => ({
  id,
  title,
  status: "filled",
  revision: "r",
  pillarId: "security",
  teamId: "team",
  fte: 1,
  annualCost: 123456.78,
  currency: "USD",
  startYear: null,
  justification: null,
});
const positions = [
  { ...role("cio", "CIO"), productiveHours: 0 },
  { ...role("cpo", "CPO"), productiveHours: 0 },
  role("ciso", "CISO"),
  {
    ...role("director", "IT Director, Infrastructure & Operations"),
    productiveHours: 0,
  },
  { ...role("assistant", "Asst. Director, Data + AI"), productiveHours: 0 },
  role("engineer", "Senior Security Engineer"),
];
const workforce: WorkforceData = {
  positions,
  pillars: [{ id: "security", key: "security", name: "Information Security" }],
  ownership: [],
  defaultProductiveHours: 1500,
  teams: [
    {
      id: "team",
      name: "Delivery",
      pillarId: "security",
      active: true,
      description: "",
      revision: "r",
      responsibilityCount: 0,
    },
  ],
  bauWork: [
    {
      id: "bau",
      revision: "r",
      positionId: "ciso",
      title: "Leadership",
      hoursPerYear: 1000,
      active: true,
      notes: "",
    },
  ],
};

test("CISO supplies standard capacity less BAU while explicit zero positions remain excluded", () => {
  const before = structuredClone(workforce);
  const cap = teamCapacity(
    { id: "team" },
    {
      positions,
      bauWork: workforce.bauWork!,
      defaultProductiveHours: 1500,
      efforts: [],
    },
    2027,
  );
  assert.equal(cap.filledRoles, 6);
  assert.equal(cap.openRoles, 0);
  assert.equal(cap.capacityHours, 3000);
  assert.ok(Math.abs(cap.bauHours - 1000) < 1e-9);
  assert.equal(cap.availableHours, 2000);
  assert.equal(cap.filledFte, 2);
  const ciso = cap.roles.find((r) => r.positionId === "ciso")!;
  assert.equal(ciso.productiveHours, 1500);
  assert.ok(Math.abs(ciso.availableHours - 500) < 1e-9);
  for (const r of cap.roles.filter(
    (r) => !["engineer", "ciso"].includes(r.positionId),
  )) {
    assert.equal(r.capacityHours, 0);
    assert.equal(r.availableHours, 0);
  }
  const projected = planningWorkforce(workforce);
  assert.deepEqual(
    projected.positions.map((p) => [p.id, p.annualCost]),
    positions.map((p) => [p.id, p.annualCost]),
  );
  assert.deepEqual(workforce, before);
});

test("native scheduler counts CISO once and deducts its BAU from inherited hours", () => {
  const schedule = resourceSchedule({
    startYear: 2027,
    fiscalStartMonth: 10,
    horizonYears: 1,
    workforce,
    rows: [],
    selectedIds: [],
    members: [],
    funding: {},
    assumptions: schedulingAssumptions.parse({}),
  });
  assert.deepEqual(
    schedule.resources.map((p) => p.id),
    ["ciso", "engineer"],
  );
  assert.equal(
    schedule.resources[0].months.reduce((n, m) => n + m.productive, 0),
    1500,
  );
  const ciso = schedule.resources.find((r) => r.id === "ciso")!;
  assert.ok(
    Math.abs(ciso.months.reduce((n, m) => n + m.operational, 0) - 1000) < 1e-9,
  );
  assert.equal(schedule.resources.filter((r) => r.id === "ciso").length, 1);
  assert.equal(
    headcountTemplates({
      ...workforce,
      positions: positions.filter((p) => p.id === "ciso"),
    }).get("team")?.id,
    "ciso",
  );
});

test("delivery eligibility follows explicit hours and is invariant under title changes", () => {
  for (const title of [
    "CIO",
    "CPO",
    "Chief Information Officer",
    "Assistant Director",
    "Director",
    "Engineer",
  ]) {
    assert.equal(isDeliveryPosition({ title, productiveHours: 0 }), false);
    assert.equal(isDeliveryPosition({ title, productiveHours: null }), true);
  }
});

test("zero is accepted while null inherits defaults and unknown hours preserve filled FTE", () => {
  const p = { ...role("p", "Director"), productiveHours: 0 };
  const { id: _id, revision: _revision, ...input } = p;
  assert.equal(positionInput.safeParse(input).success, true);
  assert.equal(
    positionInput.safeParse({ ...input, productiveHours: -1 }).success,
    false,
  );
  const calculate = (hours: number | null) =>
    teamCapacity(
      { id: "team" },
      {
        positions: [{ ...p, productiveHours: null }],
        bauWork: [],
        efforts: [],
        defaultProductiveHours: hours,
      },
      2027,
    );
  assert.equal(calculate(1500).capacityHours, 1500);
  assert.equal(calculate(null).missingCapacity, 1);
  assert.equal(calculate(null).filledFte, 1);
  assert.equal(calculate(null).roles[0].capacityKnown, false);
});

test("legacy scenario overrides cannot restore explicit zero capacity", () => {
  const schedule = resourceSchedule({
    startYear: 2027,
    fiscalStartMonth: 1,
    horizonYears: 1,
    workforce,
    rows: [],
    selectedIds: [],
    members: [],
    funding: {},
    assumptions: schedulingAssumptions.parse({
      productiveHours: 2000,
      positionHours: { cio: 2500 },
    }),
  });
  assert.equal(
    schedule.resources.some((p) => p.id === "cio"),
    false,
  );
});

test("native personnel cost lines retain excluded leaders and their exact compensation", () => {
  const lines = costLines(
    { rows: [], methods: [] },
    {
      rows: [],
      options: {
        functions: [],
        positions: [],
        capabilities: [],
        objectives: [],
      },
    },
    workforce,
    {
      title: "Strategic plan",
      kind: "existing-funding",
      source: "",
      methodVersionId: "method",
      startYear: 2027,
      fiscalStartMonth: 10,
      currency: "USD",
      active: true,
    },
  );
  assert.equal(lines.length, positions.length);
  for (const p of positions) {
    assert.equal(lines.find((l) => l.positionId === p.id)?.amount, "123456.78");
  }
});

test("scheduler exposes missing hours as unknown without manufacturing supply", () => {
  const schedule = resourceSchedule({
    startYear: 2027,
    fiscalStartMonth: 1,
    horizonYears: 1,
    workforce: {
      ...workforce,
      defaultProductiveHours: null,
      positions: [role("unknown", "Director")],
    },
    rows: [],
    selectedIds: [],
    members: [],
    funding: {},
    assumptions: schedulingAssumptions.parse({}),
  });
  assert.equal(
    scheduleCapacity(schedule, () => "Team").lanes[0].available[0],
    null,
  );
  assert.equal(staffingNeed(schedule, 2027)[0].fte, null);
  assert.equal(schedule.defaultProductiveHours, null);
  assert.equal(schedule.resources[0].productiveHours, null);
  assert.match(
    schedule.resources[0].uncertainty!,
    /productive hours.*unknown/i,
  );
  assert.equal(
    schedule.resources[0].months.reduce((sum, m) => sum + m.productive, 0),
    0,
  );
});

test("explicit zero preserves BAU demand without scenario supply", () => {
  const zero = { ...role("zero", "Any title"), productiveHours: 0 };
  const w = {
    ...workforce,
    positions: [zero],
    bauWork: [
      { ...workforce.bauWork![0], positionId: "zero", hoursPerYear: 120 },
    ],
  };
  const cap = teamCapacity(
    { id: "team" },
    {
      positions: w.positions,
      bauWork: w.bauWork,
      efforts: [],
      defaultProductiveHours: 1500,
    },
    2027,
  );
  assert.equal(cap.capacityHours, 0);
  assert.equal(cap.bauHours, 120);
  assert.equal(cap.availableHours, -120);
  const s = resourceSchedule({
    startYear: 2027,
    fiscalStartMonth: 1,
    horizonYears: 1,
    workforce: w,
    rows: [],
    selectedIds: [],
    members: [],
    funding: {},
    assumptions: schedulingAssumptions.parse({
      productiveHours: 2000,
      positionHours: { zero: 2500 },
    }),
  });
  assert.equal(s.resources.length, 1);
  assert.equal(s.resources[0].productiveHours, 0);
  assert.equal(
    s.resources[0].months.reduce((n, m) => n + m.productive, 0),
    0,
  );
  assert.ok(
    Math.abs(
      s.resources[0].months.reduce((n, m) => n + m.operational, 0) - 120,
    ) < 1e-7,
  );
});
