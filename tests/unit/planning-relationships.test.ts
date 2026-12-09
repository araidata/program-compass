import assert from "node:assert/strict";
import test from "node:test";
import {
  contextInput,
  objectiveCapabilities,
  objectiveDelivery,
  objectiveInput,
  domainResources,
} from "../../src/lib/domain/context";
import { capabilityUpdateSchema } from "../../src/lib/validation";
import type { PlanningData, PlanningRow } from "../../src/lib/domain/planning";

const objective = {
  ...objectiveInput.parse({
    title: "Outcome",
    rationale: "",
    active: true,
    ownerId: "former-owner",
    capabilityIds: ["stale"],
  }),
  id: "o",
  revision: "r",
};
const row = (id: string, patch: PlanningRow["values"] = {}): PlanningRow => ({
  id,
  kind: "initiative",
  revision: "r",
  values: {
    title: id,
    objectiveIds: ["o"],
    capabilityIds: ["domain"],
    positionIds: ["p"],
    ownerId: "p",
    teamId: "t",
    effortHours: 999,
    status: "planned",
    investmentState: "approved",
    startDate: "2027-01-01",
    endDate: "2027-03-31",
    ...patch,
  },
});
const planning = (rows: PlanningRow[]): PlanningData => ({
  rows,
  options: {
    positions: [{ id: "p", label: "Engineer", teamId: "t" }],
    functions: [{ id: "t", label: "Team" }],
    teams: [{ id: "t", label: "Team", active: true }],
    capabilities: [],
    objectives: [],
  },
});

test("objective domains derive exclusively from its initiatives, never legacy direct links or neighboring work", () => {
  assert.deepEqual(
    objectiveCapabilities(
      objective,
      planning([
        row("i"),
        row("unrelated", { objectiveIds: [], capabilityIds: ["other"] }),
      ]),
    ),
    ["domain"],
  );
  assert.deepEqual(objectiveCapabilities(objective, planning([])), []);
});

test("active writes reject direct Domain and Objective resource associations and Objective domain links", () => {
  const values = { title: "Outcome", rationale: "", active: true };
  assert.equal(
    contextInput.safeParse({ kind: "objective", values }).success,
    true,
  );
  for (const patch of [
    { ownerId: "p" },
    { capabilityIds: ["domain"] },
    { teamId: "t" },
    { roleId: "role" },
    { positionIds: ["p"] },
  ])
    assert.equal(
      contextInput.safeParse({
        kind: "objective",
        values: { ...values, ...patch },
      }).success,
      false,
    );
  for (const patch of [
    { ownerPositionId: "p" },
    { accountableFunctionId: "t" },
    { roleId: "role" },
  ])
    assert.equal(capabilityUpdateSchema.safeParse(patch).success, false);
});

test("objective resource summaries count named positions/teams once and use explicit labor without duplicating estimates", () => {
  const initiative = row("i");
  initiative.teamEfforts = [
    {
      teamId: "t",
      positionId: "p",
      role: "Engineer",
      hours: 80,
      startDate: null,
      endDate: null,
      notes: "",
    },
  ];
  const d = objectiveDelivery(
    objective,
    planning([initiative, row("other", { objectiveIds: [] })]),
    "2026-12-08",
  );
  assert.deepEqual(d.resources.positionIds, ["p"]);
  assert.deepEqual(d.resources.teamIds, ["t"]);
  assert.deepEqual(d.resources.roles, ["Engineer"]);
  assert.equal(d.resourceHours, 80);
  assert.equal(d.missingResourceHours, 0);
  assert.equal(d.startDate, "2027-01-01");
  assert.equal(d.endDate, "2027-03-31");
  assert.equal(initiative.values.effortHours, 999);
});

test("objective timing and requirements disclose incomplete data and exclude cancelled/deferred delivery", () => {
  const d = objectiveDelivery(
    objective,
    planning([
      row("known"),
      row("unknown", { effortHours: null, startDate: null, endDate: null }),
      row("cancelled", { status: "cancelled", endDate: "2099-01-01" }),
    ]),
    "2026-12-08",
  );
  assert.equal(d.resourceHours, 999);
  assert.equal(d.missingResourceHours, 1);
  assert.equal(d.startDate, "2027-01-01");
  assert.equal(d.endDate, null);
  assert.equal(d.unscheduledCount, 1);
});

test("objective scheduled dates use supplied native scenario results instead of entered timing", () => {
  const d = objectiveDelivery(
    objective,
    planning([row("i")]),
    "2026-12-08",
    10,
    [{ id: "i", start: "2027-05-01", end: "2027-08-31" }],
  );
  assert.equal(d.startDate, "2027-05-01");
  assert.equal(d.endDate, "2027-08-31");
});

test("an Initiative deadline alone does not create Objective execution dates", () => {
  const d = objectiveDelivery(
    objective,
    planning([row("i")]),
    "2026-12-08",
    10,
    [{ id: "i", start: "2027-01-01", end: "2027-12-31", basis: "Desired" }],
  );
  assert.equal(d.startDate, null);
  assert.equal(d.endDate, null);
  assert.equal(d.unscheduledCount, 1);
});

test("Domain contributors derive from captured Initiatives, excluding BAU and legacy ownership", () => {
  const legacy = {
    ...row("bau", { positionIds: ["former-owner"], capabilityIds: ["domain"] }),
    kind: "responsibility" as const,
  };
  const p = planning([
    row("i"),
    legacy,
    row("other", {
      capabilityIds: ["other"],
      positionIds: ["unrelated"],
      ownerId: null,
      teamId: null,
    }),
  ]);
  assert.deepEqual(domainResources("domain", p).positionIds, ["p"]);
  assert.deepEqual(domainResources("domain", p).teamIds, ["t"]);
  assert.deepEqual(
    domainResources("domain", planning([legacy])).positionIds,
    [],
  );
});
