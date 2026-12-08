import test from "node:test";
import assert from "node:assert/strict";
import { teamCapacity } from "../../src/lib/domain/team-capacity";
import { resourceSchedule } from "../../src/lib/domain/resource-schedule";
import { schedulingAssumptions } from "../../src/lib/domain/scenario-assumptions";
import { headcountTemplates } from "../../src/lib/domain/priority-schedule";
import { planningWorkforce } from "../../src/lib/domain/planning-boundary";
import { isDeliveryPosition } from "../../src/lib/domain/position-status";
import { costLines } from "../../src/lib/domain/finance";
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
  role("cio", "CIO"),
  role("cpo", "CPO"),
  role("ciso", "CISO"),
  role("director", "IT Director, Infrastructure & Operations"),
  role("assistant", "Asst. Director, Data + AI"),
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

test("executives and directors retain occupancy and finances but supply no delivery hours", () => {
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
  assert.equal(cap.capacityHours, 1500);
  assert.equal(cap.availableHours, 1500);
  assert.equal(cap.filledFte, 1);
  for (const r of cap.roles.filter((r) => r.positionId !== "engineer")) {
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

test("native scheduler and headcount templates cannot turn leadership into delivery capacity", () => {
  const schedule = resourceSchedule({
    startYear: 2027,
    fiscalStartMonth: 10,
    horizonYears: 1,
    workforce,
    rows: [],
    selectedIds: [],
    members: [],
    funding: {},
    assumptions: schedulingAssumptions.parse({ positionHours: { ciso: 2000 } }),
  });
  assert.deepEqual(
    schedule.resources.map((p) => p.id),
    ["engineer"],
  );
  assert.equal(
    schedule.resources[0].months.reduce((n, m) => n + m.productive, 0),
    1500,
  );
  assert.equal(headcountTemplates(workforce).get("team")?.id, "engineer");
});

test("leadership matching supports expanded titles without excluding ordinary officers", () => {
  for (const title of [
    "Chief Information Officer",
    "Chief Privacy Officer",
    "Chief Information Security Officer",
    "Assistant Director",
    "director, systems",
  ]) {
    assert.equal(isDeliveryPosition({ title }), false, title);
  }
  for (const title of [
    "Security Officer",
    "Directorate Analyst",
    "Senior Security Engineer",
  ]) {
    assert.equal(isDeliveryPosition({ title }), true, title);
  }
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
