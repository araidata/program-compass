import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_LEVEL,
  isLevel,
  levelName,
  maturityLevels,
} from "../../src/lib/domain/maturity";
import {
  defaultMethods,
  methodValuesSchema,
} from "../../src/lib/domain/methods";
import { capabilityUpdateSchema } from "../../src/lib/validation";
import { targetInput } from "../../src/lib/domain/finance";
import {
  distribution,
  type CapabilityView,
} from "../../src/lib/domain/capabilities";
import {
  projectedLevel,
  type PlanningData,
  type PlanningRow,
} from "../../src/lib/domain/planning";
import { buildImprovementPlan } from "../../src/lib/domain/improvement-plan";
import type { WorkforceData } from "../../src/lib/domain/workforce";

test("Pioneering is an absolute outcome while historical method ceilings remain preserved metadata", () => {
  assert.equal(MAX_LEVEL, 6);
  assert.equal(levelName(6), "Pioneering");
  assert.ok(isLevel(6));
  assert.ok(!isLevel(7));
  assert.ok(
    capabilityUpdateSchema.safeParse({ currentLevel: 6, targetLevel: 6 })
      .success,
  );
  assert.ok(!capabilityUpdateSchema.safeParse({ currentLevel: 7 }).success);
  assert.ok(
    targetInput.safeParse({
      title: "Pioneering",
      scenarioId: "s",
      capabilityId: "c",
      year: 2027,
      level: 6,
    }).success,
  );
  const legacy = methodValuesSchema.parse({
    ...defaultMethods.values,
    levels: maturityLevels.slice(0, 6),
    projectionCap: 5,
  });
  const omittedCap: Record<string, unknown> = { ...legacy };
  delete omittedCap.projectionCap;
  assert.equal(methodValuesSchema.parse(omittedCap).projectionCap, 5);
  const rows = [
    {
      id: "i",
      kind: "initiative",
      revision: "r",
      values: {
        investmentState: "approved",
        status: "planned",
        capabilityIds: ["c"],
        expectedMaturity: 6,
        endDate: "2027-12-31",
      },
      uplifts: [
        { capabilityId: "c", uplift: 6, rationale: "Validated uplift" },
      ],
    },
  ] as PlanningRow[];
  assert.equal(projectedLevel(0, rows, "c", "2027-12-31"), 6);
  // Explicit absolute level 6 remains 6 at any known baseline; old method metadata is preserved.
  assert.equal(projectedLevel(5, rows, "c", "2027-12-31"), 6);
  assert.equal(projectedLevel(0, rows, "c", "2027-12-31", legacy), 6);
  assert.equal(projectedLevel(null, rows, "c", "2027-12-31"), null);
  const counts = distribution([
    { id: "c", applicable: true, currentLevel: 6, targetLevel: 6 },
  ] as CapabilityView[]);
  assert.equal(counts.current[6], 1);
  assert.equal(counts.target[6], 1);
});

test("completed recurring operations reduce annual team capacity once, separate from implementation hours", () => {
  const rows: PlanningRow[] = [
    {
      id: "operational",
      kind: "initiative",
      revision: "r",
      values: {
        title: "Completed service",
        status: "completed",
        teamId: "t",
        recurringHoursPerMonth: 10,
        capabilityIds: [],
        issueIds: [],
        technologyIds: [],
        dependencyIds: [],
        effortHours: 999,
      },
    },
    {
      id: "implementation",
      kind: "initiative",
      revision: "r",
      values: {
        title: "New work",
        status: "planned",
        teamId: "t",
        targetPeriod: "FY2027",
        effortHours: 999,
        capabilityIds: [],
        issueIds: [],
        technologyIds: [],
        dependencyIds: [],
      },
      teamEfforts: [
        {
          teamId: "t",
          hours: 950,
          role: "",
          startDate: null,
          endDate: null,
          notes: "",
        },
      ],
    },
  ];
  const workforce = {
    positions: [
      {
        id: "p",
        title: "Analyst",
        status: "filled",
        teamId: "t",
        fte: 1,
        productiveHours: 1000,
      },
    ],
    teams: [{ id: "t", name: "Team" }],
    bauWork: [],
    defaultProductiveHours: 1000,
  } as unknown as WorkforceData;
  const plan = buildImprovementPlan(
    { rows } as PlanningData,
    workforce,
    defaultMethods,
    "2027-01-01",
  );
  const team = plan.teams[0];
  assert.equal(team.availableHours, 1000);
  assert.equal(team.quarterCapacity, 220);
  assert.equal(team.years[0].recurring, 120);
  assert.equal(team.years[0].available, 880);
  assert.equal(team.years[0].demand, 950);
  assert.equal(team.years[0].shortfall, 70);
  assert.equal(team.totalDemand, 950);
  assert.equal(team.years[0].fteNeeded, 0.07);
});
