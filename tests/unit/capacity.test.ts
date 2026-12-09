import test from "node:test";
import assert from "node:assert/strict";
import {
  activityDemand,
  activityInput,
  allocationExceeded,
  yearFraction,
  capacityReport,
  constraintStatus,
  type Activity,
  type Assignment,
  type CapacityData,
  type Constraint,
} from "../../src/lib/domain/capacity";
import type { WorkforceData } from "../../src/lib/domain/workforce";
const activity: Activity = {
  title: "Unique service",
  source: "Synthetic estimate",
  active: true,
  workKey: "fixture",
  responsibilityId: "r",
  effectiveDate: "2026-11-24",
  provisional: true,
  year: 2027,
  volume: 10,
  frequency: 12,
  hoursPerUnit: 2,
  fixedHours: 60,
  projectHours: 100,
  growth: 1.1,
  outsourcedHours: 20,
  automatedHours: 20,
  productiveHoursPerFte: 1000,
  workType: "run",
  capabilityIds: ["a", "b"],
  niceIds: [],
};
const assignment: Assignment = {
  title: "Assignment",
  source: "Synthetic sourced hours",
  active: true,
  positionId: "p",
  responsibilityId: "r",
  startDate: "2027-01-01",
  endDate: null,
  allocatedFte: 0.5,
  paidHours: 2000,
  productiveHours: 1000,
  runShare: 0.8,
};
const workforce: WorkforceData = {
  positions: [
    {
      id: "p",
      status: "filled",
      fte: 1,
      title: "Position",
      pillarId: "pillar",
      annualCost: null,
      currency: "USD",
      startYear: null,
      justification: null,
      revision: "fixture",
    },
  ],
  pillars: [],
  ownership: [],
};
function data(): CapacityData {
  return {
    rows: [
      { id: "a", kind: "activity", revision: "r", values: { ...activity } },
      { id: "b", kind: "assignment", revision: "r", values: { ...assignment } },
    ],
    nice: [],
    niceRelations: [],
  };
}
test("workload uses unique inputs and explicit reductions; unknown is never zero", () => {
  const d = activityDemand(activity);
  assert.equal(d.gross, 440.00000000000006);
  assert.ok(Math.abs(d.hours! - 400) < 1e-8);
  assert.ok(Math.abs(d.fte! - 0.4) < 1e-8);
  assert.equal(activityDemand({ ...activity, volume: null }).hours, null);
  assert.equal(
    activityDemand({ ...activity, productiveHoursPerFte: null }).fte,
    null,
  );
  assert.equal(
    activityInput.safeParse({ ...activity, outsourcedHours: 500 }).success,
    false,
  );
  assert.equal(
    activityInput.safeParse({ ...activity, capabilityIds: ["a", "a"] }).success,
    false,
  );
});
test("dated allocations use inclusive boundaries and detect only overlapping FTE", () => {
  assert.equal(yearFraction("2028-01-01", "2028-12-31", 2028), 1);
  assert.equal(yearFraction("2028-02-29", "2028-02-29", 2028), 1 / 366);
  assert.equal(yearFraction("2029-01-01", null, 2028), 0);
  assert.equal(
    allocationExceeded(
      [
        { ...assignment, allocatedFte: 0.6 },
        { ...assignment, allocatedFte: 0.5 },
      ],
      1,
    ),
    true,
  );
  assert.equal(
    allocationExceeded(
      [
        { ...assignment, endDate: "2027-06-30", allocatedFte: 1 },
        { ...assignment, startDate: "2027-07-01", allocatedFte: 1 },
      ],
      1,
    ),
    false,
  );
  assert.equal(
    allocationExceeded(
      [
        { ...assignment, endDate: "2027-07-01", allocatedFte: 1 },
        { ...assignment, startDate: "2027-07-01", allocatedFte: 1 },
      ],
      1,
    ),
    true,
  );
});
test("mapping counts do not multiply workload; vacancy and proposal capacity stay zero", () => {
  const result = capacityReport(data(), workforce, 2027);
  assert.ok(Math.abs(result.knownHours - 400) < 1e-8);
  assert.equal(result.knownCapacity, 500);
  assert.equal(result.runCapacity, 400);
  assert.ok(Math.abs(result.changeCapacity - 100) < 1e-8);
  assert.equal(result.paidHours, 1000);
  const vacant = {
    ...workforce,
    positions: workforce.positions.map((p) => ({
      ...p,
      status: "vacant" as const,
    })),
  };
  assert.equal(capacityReport(data(), vacant, 2027).knownCapacity, 0);
  for (const status of [
    "approved_future",
    "proposed",
    "conditional",
    "eliminated",
  ] as const) {
    const planned = {
      ...workforce,
      positions: workforce.positions.map((p) => ({ ...p, status })),
    };
    assert.equal(capacityReport(data(), planned, 2027).knownCapacity, 0);
  }
  const incomplete = data();
  incomplete.rows[1].values.productiveHours = null;
  assert.equal(capacityReport(incomplete, workforce, 2027).shortfall, null);
});

test("explicit zero excludes assigned coverage independently of position title", () => {
  const c: Constraint = {
    title: "Coverage",
    source: "Synthetic",
    active: true,
    responsibilityId: "r",
    conflictingResponsibilityId: null,
    kind: "minimum-coverage",
    minimumPeople: 1,
    minimumFte: null,
    niceElementId: null,
    minimumSkill: null,
    consequence: "",
    alternatives: "",
  };
  for (const title of ["CIO", "CPO", "CISO", "Director"]) {
    const leadership = {
      ...workforce,
      positions: workforce.positions.map((p) => ({
        ...p,
        title,
        productiveHours: title === "CISO" ? null : 0,
      })),
    };
    assert.equal(
      capacityReport(data(), leadership, 2027).knownCapacity,
      title === "CISO" ? 500 : 0,
    );
    assert.equal(
      constraintStatus(c, data(), leadership, "2027-03-01").people,
      title === "CISO" ? 1 : 0,
    );
    assert.equal(leadership.positions[0].status, "filled");
    assert.equal(data().rows.filter((r) => r.kind === "assignment").length, 1);
  }
});
test("minimum coverage, expertise and separation remain independent of workload FTE", () => {
  const c: Constraint = {
    title: "Continuity",
    source: "Synthetic coverage need",
    active: true,
    responsibilityId: "r",
    conflictingResponsibilityId: null,
    kind: "continuity",
    minimumPeople: 2,
    minimumFte: null,
    niceElementId: null,
    minimumSkill: null,
    consequence: "No backup",
    alternatives: "Managed service",
  };
  assert.equal(
    constraintStatus(c, data(), workforce, "2027-12-31").status,
    "Unmet",
  );
  assert.equal(
    constraintStatus(
      { ...c, minimumPeople: 1 },
      data(),
      workforce,
      "2027-12-31",
    ).status,
    "Met (planning)",
  );
  assert.equal(
    constraintStatus(
      {
        ...c,
        kind: "expertise",
        minimumPeople: 1,
        niceElementId: "nice",
        minimumSkill: 3,
      },
      data(),
      workforce,
      "2027-12-31",
    ).status,
    "Unmet",
  );
  const d = data();
  d.rows.push({
    id: "other",
    kind: "assignment",
    revision: "r",
    values: { ...assignment, responsibilityId: "r2" },
  });
  assert.equal(
    constraintStatus(
      { ...c, kind: "separation-of-duties", conflictingResponsibilityId: "r2" },
      d,
      workforce,
      "2027-12-31",
    ).status,
    "Conflict",
  );
  assert.equal(
    capacityReport(data(), workforce, 2027).requiredFte,
    activityDemand(activity).fte,
  );
});
test("responsibility capacity respects configured personnel boundary and shared fraction", () => {
  const input: WorkforceData = {
    ...workforce,
    pillars: [{ id: "security", key: "sec", name: "Security" }],
    positions: [
      ...workforce.positions,
      { ...workforce.positions[0], id: "outside" },
    ],
    configuration: {
      capacity: {
        gross_hours: null,
        holidays: null,
        vacation: null,
        sick: null,
        training: null,
        administration: null,
      },
      budget: {},
      context: {},
      defaultPlanningBoundary: {
        kind: "pillar",
        id: "security",
        sharedPositions: [{ positionId: "p", allocation: 0.25 }],
      },
    },
  };
  const records = data();
  records.rows.push({
    id: "outside-assignment",
    kind: "assignment",
    revision: "r",
    values: { ...assignment, positionId: "outside" },
  });
  const result = capacityReport(records, input, 2027);
  assert.equal(result.availableFte, 0.125);
  assert.equal(result.knownCapacity, 125);
  assert.equal(input.positions.length, 2);
});

test("coverage applies default and explicit boundaries and shared FTE once", () => {
  const input: WorkforceData = {
    ...workforce,
    pillars: [
      { id: "inside", key: "inside", name: "Inside" },
      { id: "outside", key: "outside", name: "Outside" },
    ],
    positions: [
      { ...workforce.positions[0], id: "p", pillarId: "outside" },
      { ...workforce.positions[0], id: "internal", pillarId: "inside" },
      { ...workforce.positions[0], id: "excluded", pillarId: "outside" },
      {
        ...workforce.positions[0],
        id: "zero",
        pillarId: "inside",
        productiveHours: 0,
      },
    ],
    configuration: {
      defaultPlanningBoundary: {
        kind: "pillar",
        id: "inside",
        sharedPositions: [
          { positionId: "p", allocation: 0.25 },
          { positionId: "internal", allocation: 0.25 },
        ],
      },
    } as WorkforceData["configuration"],
  };
  const records = data();
  for (const id of ["internal", "excluded", "zero"])
    records.rows.push({
      id,
      kind: "assignment",
      revision: "r",
      values: { ...assignment, positionId: id },
    });
  const constraint: Constraint = {
    title: "Capacity",
    source: "",
    active: true,
    responsibilityId: "r",
    conflictingResponsibilityId: null,
    kind: "continuity",
    minimumPeople: null,
    minimumFte: 0.7,
    niceElementId: null,
    minimumSkill: null,
    consequence: "",
    alternatives: "",
  };
  const result = constraintStatus(constraint, records, input, "2027-12-31");
  assert.equal(result.fte, 0.625);
  assert.equal(result.people, 2);
  assert.equal(result.status, "Unmet");
  const enterprise = constraintStatus(
    constraint,
    records,
    input,
    "2027-12-31",
    { kind: "enterprise" },
  );
  assert.equal(enterprise.fte, 1.5);
  assert.equal(enterprise.people, 3);
  assert.equal(enterprise.status, "Met (planning)");
  assert.equal(capacityReport(records, input, 2027).availableFte, result.fte);
});
