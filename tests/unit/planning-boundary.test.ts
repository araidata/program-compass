import { scenarioSchedule } from "../../src/lib/domain/scenario-schedule";
import { buildImprovementPlan } from "../../src/lib/domain/improvement-plan";
import { defaultMethods } from "../../src/lib/domain/methods";
import type { FinanceData, FinanceRow } from "../../src/lib/domain/finance";
import type { PlanningData } from "../../src/lib/domain/planning";
import test from "node:test";
import assert from "node:assert/strict";
import {
  planningWorkforce,
  planningBoundarySchema,
  validatePlanningBoundary,
  defaultPlanningBoundary,
} from "../../src/lib/domain/planning-boundary";
import type {
  WorkforceData,
  PositionView,
} from "../../src/lib/domain/workforce";
const position = (
  id: string,
  extra: Partial<PositionView> = {},
): PositionView => ({
  id,
  revision: "r",
  title: "Arbitrary title",
  status: "filled",
  pillarId: null,
  fte: 1,
  annualCost: 100.01,
  currency: "USD",
  startYear: null,
  justification: null,
  ...extra,
});
const workforce: WorkforceData = {
  departments: [{ id: "it", name: "IT", description: "", revision: "r" }],
  pillars: [
    { id: "security", key: "security", name: "Security", departmentId: "it" },
  ],
  positions: [
    position("cio", { departmentId: "it" }),
    position("head", { pillarId: "security", managerPositionId: "cio" }),
    position("analyst", { pillarId: "security", teamId: "soc" }),
    position("shared"),
  ],
  teams: [
    {
      id: "soc",
      name: "SOC",
      pillarId: "security",
      description: "",
      active: true,
      responsibilityCount: 0,
      revision: "r",
    },
  ],
  bauWork: [
    {
      id: "bau",
      revision: "r",
      positionId: "shared",
      title: "BAU",
      hoursPerYear: 100,
      notes: "",
      active: true,
    },
  ],
  ownership: [],
};
test("boundary membership uses placement, counts internal resources once, and preserves source", () => {
  const before = structuredClone(workforce);
  const scoped = planningWorkforce(workforce, {
    kind: "pillar",
    id: "security",
    sharedPositions: [
      { positionId: "head", allocation: 0.2 },
      { positionId: "shared", allocation: 0.25 },
    ],
  });
  assert.deepEqual(
    scoped.positions.map((p) => p.id),
    ["head", "analyst", "shared"],
  );
  assert.equal(scoped.positions[0].fte, 1);
  assert.equal(scoped.positions[2].fte, 0.25);
  assert.equal(scoped.positions[2].annualCost, 25);
  assert.equal(scoped.bauWork?.[0].hoursPerYear, 25);
  assert.equal(scoped.positions[1].teamId, "soc");
  assert.deepEqual(workforce, before);
  assert.deepEqual(
    planningWorkforce(workforce, {
      kind: "department",
      id: "it",
    }).positions.map((p) => p.id),
    ["cio", "head", "analyst"],
  );
});
test("missing saved boundary means enterprise despite configured default", () => {
  const configured = {
    ...workforce,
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
      defaultPlanningBoundary: { kind: "pillar" as const, id: "security" },
    },
  };
  assert.equal(planningWorkforce(configured).positions.length, 4);
  assert.deepEqual(defaultPlanningBoundary(configured), {
    kind: "pillar",
    id: "security",
  });
});
test("invalid boundaries and references reject instead of broadening scope", () => {
  for (const allocation of [0, -0.1, 1.1])
    assert.equal(
      planningBoundarySchema.safeParse({
        kind: "enterprise",
        sharedPositions: [{ positionId: "shared", allocation }],
      }).success,
      false,
    );
  assert.equal(
    planningBoundarySchema.safeParse({ kind: "pillar" }).success,
    false,
  );
  assert.match(
    validatePlanningBoundary(workforce, { kind: "team", id: "unknown" })!,
    /not found/i,
  );
  assert.throws(
    () => planningWorkforce(workforce, { kind: "pillar", id: "unknown" }),
    /not found/i,
  );
  assert.match(
    validatePlanningBoundary(workforce, {
      kind: "enterprise",
      sharedPositions: [{ positionId: "unknown", allocation: 1 }],
    })!,
    /not found/i,
  );
  assert.equal(
    planningBoundarySchema.safeParse({
      kind: "enterprise",
      sharedPositions: [
        { positionId: "shared", allocation: 0.2 },
        { positionId: "shared", allocation: 0.3 },
      ],
    }).success,
    false,
  );
});

test("native scenario capacity, staffing and current forecast share the boundary projection", () => {
  const input: WorkforceData = {
    ...workforce,
    defaultProductiveHours: 1200,
    positions: workforce.positions.map((p) => ({
      ...p,
      teamId: p.id === "shared" ? "soc" : p.teamId,
    })),
  };
  const boundary = {
    kind: "pillar" as const,
    id: "security",
    sharedPositions: [{ positionId: "shared", allocation: 0.25 }],
  };
  const row: FinanceRow = {
    id: "s",
    kind: "scenario",
    revision: "r",
    values: {
      title: "Plan",
      kind: "alternative-funding",
      source: "",
      methodVersionId: defaultMethods.id,
      startYear: 2027,
      fiscalStartMonth: 1,
      currency: "USD",
      active: true,
      assumptions: JSON.stringify({ planningBoundary: boundary }),
    },
  };
  const data: FinanceData = { methods: [defaultMethods], rows: [row] };
  const planning: PlanningData = {
    rows: [],
    options: { functions: [], positions: [], capabilities: [], objectives: [] },
  };
  const result = scenarioSchedule(data, planning, input, [], row);
  assert.deepEqual(
    result.resources.map((p) => p.id),
    ["analyst", "head", "shared"],
  );
  assert.equal(result.staffing.filled, 3);
  assert.equal(result.annual[0].fte, 2.25);
  assert.equal(
    result.resources.find((p) => p.id === "shared")?.months[0].productive,
    25,
  );
  assert.ok(
    Math.abs(
      result.resources.find((p) => p.id === "shared")!.months[0].operational -
        25 / 12,
    ) < 1e-8,
  );
  const configured = {
    ...input,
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
      defaultPlanningBoundary: boundary,
    },
  };
  const forecast = buildImprovementPlan(
    planning,
    configured,
    defaultMethods,
    "2027-01-01",
  );
  assert.equal(
    forecast.teams.find((t) => t.id === "soc")?.availableHours,
    1475,
  );
  assert.equal(input.positions.length, 4);
});
test("excluded personnel requirements stay unavailable instead of entering the plan", () => {
  const planning: PlanningData = {
    rows: [
      {
        id: "work",
        kind: "initiative",
        revision: "r",
        values: {
          title: "Work",
          status: "planned",
          investmentState: "proposed",
          positionIds: ["cio"],
          technologyIds: [],
          dependencyIds: [],
          capabilityIds: [],
          objectiveIds: [],
          effortHours: 10,
          teamId: "soc",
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
      title: "Plan",
      kind: "alternative-funding",
      source: "",
      methodVersionId: defaultMethods.id,
      startYear: 2027,
      fiscalStartMonth: 1,
      currency: "USD",
      active: true,
      assumptions: JSON.stringify({
        planningBoundary: { kind: "pillar", id: "security" },
      }),
    },
  };
  const item: FinanceRow = {
    id: "item",
    kind: "item",
    revision: "r",
    values: {
      title: "Work",
      scenarioId: "s",
      initiativeId: "work",
      technologyId: null,
      positionId: null,
      included: true,
      startDate: null,
      endDate: null,
      source: "",
      deferral: "",
    },
  };
  const result = scenarioSchedule(
    { methods: [defaultMethods], rows: [row, item] },
    planning,
    workforce,
    [],
    row,
  );
  assert.equal(
    result.resources.some((p) => p.id === "cio"),
    false,
  );
  assert.equal(result.improvements[0].feasible, false);
  assert.ok(
    result.improvements[0].constraints.some((c) => c.type === "external"),
  );
});
