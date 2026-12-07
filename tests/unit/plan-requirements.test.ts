import test from "node:test";
import assert from "node:assert/strict";
import { planRequirements } from "../../src/lib/domain/plan-requirements";
import {
  scenarioReport,
  type FinanceData,
  type FinanceRow,
  type Scenario,
  type ScenarioItem,
} from "../../src/lib/domain/finance";
import { defaultMethods } from "../../src/lib/domain/methods";
import type { PlanningData, PlanningRow } from "../../src/lib/domain/planning";
import type {
  PositionView,
  WorkforceData,
} from "../../src/lib/domain/workforce";
import { renewalFixture } from "../fixtures/renewal";

const scenario: Scenario = {
  title: "Plan",
  kind: "alternative-funding",
  source: "Test",
  methodVersionId: defaultMethods.id,
  startYear: 2027,
  fiscalStartMonth: 1,
  currency: "USD",
  active: true,
};
const scenarioRow: FinanceRow = {
  id: "s",
  kind: "scenario",
  revision: "r",
  values: scenario,
};
function improvement(id: string, values: PlanningRow["values"] = {}) {
  return {
    id,
    kind: "initiative",
    revision: "r",
    values: {
      title: id,
      status: "planned",
      currency: "USD",
      oneTimeCost: 0,
      recurringCost: 0,
      dependencyIds: [],
      technologyIds: [],
      positionIds: [],
      capabilityIds: [],
      objectiveIds: [],
      ...values,
    },
  } satisfies PlanningRow;
}
function technology(id: string, values: PlanningRow["values"] = {}) {
  return {
    id,
    kind: "technology",
    revision: "r",
    values: {
      title: id,
      state: "proposed",
      currency: "USD",
      implementationCost: null,
      annualLicenseCost: null,
      annualOperatingCost: null,
      productOptions: [],
      selectedOption: null,
      alternativeIds: [],
      decision: "acquisition",
      capabilityIds: [],
      ...values,
    },
  } satisfies PlanningRow;
}
function position(id: string, patch: Partial<PositionView> = {}): PositionView {
  return {
    id,
    title: id,
    revision: "r",
    status: "filled",
    pillarId: null,
    fte: 1,
    annualCost: 120000,
    currency: "USD",
    startYear: null,
    justification: null,
    teamId: "team",
    productiveHours: 1200,
    ...patch,
  };
}
const planningOf = (rows: PlanningRow[]): PlanningData => ({
  rows,
  options: { functions: [], positions: [], capabilities: [], objectives: [] },
});
const workforceOf = (positions: PositionView[]): WorkforceData => ({
  positions,
  ownership: [],
  pillars: [],
});
function choose(
  ids: string[],
  extra: Partial<ScenarioItem>[] = [],
): ScenarioItem[] {
  return [
    ...ids.map((id) => ({
      scenarioId: "s",
      title: id,
      initiativeId: id,
      technologyId: null,
      positionId: null,
      included: true,
      startDate: null,
      endDate: null,
      source: "",
      deferral: "",
    })),
    ...extra.map((e) => ({
      scenarioId: "s",
      title: "extra",
      initiativeId: null,
      technologyId: null,
      positionId: null,
      included: true,
      startDate: null,
      endDate: null,
      source: "",
      deferral: "",
      ...e,
    })),
  ];
}
const financeOf = (items: ScenarioItem[], extra: Partial<FinanceData> = {}) =>
  ({
    methods: [defaultMethods],
    rows: [
      scenarioRow,
      ...items.map((values, n): FinanceRow => ({
        id: `item:${n}`,
        kind: "item",
        revision: "r",
        values,
      })),
    ],
    ...extra,
  }) satisfies FinanceData;

test("selected improvements bring their technology, new positions and unfinished prerequisites; commitments are never members", () => {
  const planning = planningOf([
    improvement("a", {
      startDate: "2027-04-01",
      technologyIds: ["t", "e"],
      positionIds: ["n", "later"],
      dependencyIds: ["b", "done"],
    }),
    improvement("b", { technologyIds: ["u"] }),
    improvement("done", { status: "completed" }),
    technology("t"),
    technology("u"),
    technology("e", { state: "existing" }),
  ]);
  planning.rows[0].teamEfforts = [
    {
      positionId: "f",
      teamId: "team",
      hours: 100,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
    },
  ];
  const workforce = workforceOf([
    position("f"),
    position("n", { status: "proposed" }),
    position("later", { status: "proposed", startYear: 2029 }),
  ]);
  const plan = planRequirements(choose(["a"]), planning, workforce, scenario);
  const keys = plan.members
    .map(
      (m) =>
        m.initiativeId ?? m.technologyId ?? m.positionId ?? "unknown member",
    )
    .sort();
  assert.deepEqual(keys, ["a", "b", "later", "n", "t", "u"]);
  const req = (id: string) => plan.requirements.find((r) => r.id === id)!;
  assert.deepEqual(req("b").requiredBy, ["a"]);
  assert.equal(req("t").startDate, "2027-04-01");
  assert.equal(req("n").startDate, "2027-04-01");
  // A recorded position start wins over the need date.
  assert.equal(req("later").startDate, "2029-01-01");
  // The prerequisite starts at the horizon when it has no dates of its own.
  assert.equal(req("u").startDate, "2027-01-01");
  assert.equal(plan.unmet.length, 0);
});

test("team-level labor needs no position; only a named position becomes a requirement", () => {
  const planning = planningOf([improvement("a")]);
  planning.rows[0].teamEfforts = [
    {
      positionId: null,
      teamId: "team",
      hours: 400,
      role: "",
      startDate: null,
      endDate: null,
      notes: "",
    },
  ];
  const workforce = workforceOf([position("p", { status: "proposed" })]);
  const plan = planRequirements(choose(["a"]), planning, workforce, scenario);
  assert.deepEqual(plan.requirements, []);
  assert.deepEqual(plan.unmet, []);
  assert.deepEqual(
    plan.members.map((m) => m.initiativeId),
    ["a"],
  );
});

test("requirements the plan cannot supply are reported once, never silently dropped", () => {
  const planning = planningOf([
    improvement("a", {
      technologyIds: ["old"],
      positionIds: ["gone", "maybe"],
      dependencyIds: ["stopped"],
    }),
    improvement("stopped", { status: "cancelled" }),
    technology("old", { state: "retired" }),
  ]);
  const workforce = workforceOf([
    position("gone", { status: "eliminated", effectiveDate: "2026-01-01" }),
    position("maybe", { status: "conditional", startYear: 2028 }),
  ]);
  const plan = planRequirements(choose(["a"]), planning, workforce, scenario);
  assert.equal(plan.unmet.length, 4);
  assert.ok(plan.unmet.some((u) => /retired/.test(u.message)));
  assert.ok(plan.unmet.some((u) => /eliminated/.test(u.message)));
  assert.ok(plan.unmet.some((u) => /conditional/.test(u.message)));
  assert.ok(plan.unmet.some((u) => /cancelled/.test(u.message)));
  const illustrative = planRequirements(choose(["a"]), planning, workforce, {
    ...scenario,
    conditional: true,
    evidenceStatus: "illustrative",
  });
  assert.ok(illustrative.members.some((m) => m.positionId === "maybe"));
});

test("competing technology alternatives are counted once and product options are never summed", () => {
  const rows = [
    improvement("a", { startDate: "2027-01-01", technologyIds: ["x", "y"] }),
    technology("x", {
      decision: "optimization",
      implementationCost: 1000,
      alternativeIds: ["y"],
    }),
    technology("y", {
      decision: "optimization",
      implementationCost: 3000,
      productOptions: [
        { name: "Cheap", oneTimeCost: 200, annualCost: 0, notes: "" },
        { name: "Premium", oneTimeCost: 900, annualCost: 0, notes: "" },
      ],
    }),
  ];
  const workforce = workforceOf([]);
  let plan = planRequirements(
    choose(["a"]),
    planningOf(rows),
    workforce,
    scenario,
  );
  const techs = plan.members.filter((m) => m.technologyId);
  assert.deepEqual(
    techs.map((m) => m.technologyId),
    ["y"],
  );
  assert.match(plan.requirements[0].note!, /Pending selection/);
  // Undecided: the higher estimate counts, never both.
  let report = scenarioReport(
    financeOf(choose(["a"])),
    planningOf(rows),
    workforce,
    [],
    scenarioRow,
  );
  assert.equal(report.annual[0].total, "3000.00");
  // Once a product is selected only that product is costed.
  (rows[2].values as Record<string, unknown>).selectedOption = "Cheap";
  plan = planRequirements(choose(["a"]), planningOf(rows), workforce, scenario);
  assert.equal(plan.requirements[0].note, null);
  report = scenarioReport(
    financeOf(choose(["a"])),
    planningOf(rows),
    workforce,
    [],
    scenarioRow,
  );
  assert.equal(report.annual[0].total, "200.00");
  // An acquiring decision on the other option wins over an undecided estimate.
  (rows[2].values as Record<string, unknown>).selectedOption = null;
  (rows[1].values as Record<string, unknown>).decision = "acquisition";
  plan = planRequirements(choose(["a"]), planningOf(rows), workforce, scenario);
  assert.deepEqual(
    plan.members.filter((m) => m.technologyId).map((m) => m.technologyId),
    ["x"],
  );
});

test("a replacement keeps the old technology through migration and its contracted service, inside the scenario only", () => {
  const rows = [
    improvement("a", {
      startDate: "2027-01-01",
      endDate: "2027-06-30",
      technologyIds: ["new"],
    }),
    technology("new", {
      decision: "replacement",
      alternativeIds: ["old"],
      startDate: "2027-01-01",
      annualLicenseCost: 600,
    }),
    technology("old", {
      state: "existing",
      decision: "inventory",
      annualLicenseCost: 1200,
      annualOperatingCost: 240,
    }),
  ];
  const workforce = workforceOf([]);
  const plan = planRequirements(
    choose(["a"]),
    planningOf(rows),
    workforce,
    scenario,
  );
  assert.deepEqual(plan.displaced, [
    {
      technologyId: "old",
      title: "old",
      replacedBy: "new",
      goLive: "2027-07-01",
    },
  ]);
  const before = JSON.stringify(rows);
  let report = scenarioReport(
    financeOf(choose(["a"])),
    planningOf(rows),
    workforce,
    [],
    scenarioRow,
  );
  const line = (year: number, identity: string) =>
    report.annual[year].details.find((d) => d.identity === identity)!;
  // Migration overlap: both run January–June; the old one stops at go-live.
  assert.equal(line(0, "technology:new:resource-license").total, "600.00");
  assert.equal(line(0, "technology:old:resource-license").total, "600.00");
  assert.equal(line(0, "technology:old:resource-operating").total, "120.00");
  assert.equal(line(1, "technology:old:resource-license").total, "0.00");
  // Commitments stay visible as the comparison baseline.
  assert.equal(line(1, "technology:old:resource-license").baseline, "1200.00");
  assert.equal(JSON.stringify(rows), before);

  // A contract already under way at go-live runs to its end.
  const renewals: NonNullable<FinanceData["renewals"]> = {
    policy: "renewals-v1-monthly",
    asOf: "2027-01-01",
    cycles: [
      {
        ...renewalFixture,
        quotedCost: null,
        confirmedCost: "1000.00",
        confirmedOn: "2026-12-01",
        periodStart: "2027-01-01",
        periodEnd: "2027-12-31",
        serviceStart: "2027-01-01",
        serviceEnd: "2027-12-31",
      },
      {
        ...renewalFixture,
        id: "cycle-2",
        priorCycleId: "cycle-1",
        quotedCost: null,
        confirmedCost: "1100.00",
        confirmedOn: "2026-12-01",
        periodStart: "2028-01-01",
        periodEnd: "2028-12-31",
        serviceStart: "2028-01-01",
        serviceEnd: "2028-12-31",
      },
    ],
    obligations: [
      {
        id: renewalFixture.obligationId,
        technologyId: "old",
        coverage: "resource-license",
        currency: "USD",
      },
    ],
    comments: [],
    history: [],
  };
  const original = JSON.stringify(renewals);
  report = scenarioReport(
    financeOf(choose(["a"]), { renewals }),
    planningOf(rows),
    workforce,
    [],
    scenarioRow,
  );
  const renewal = (year: number) =>
    report.annual[year].details
      .filter((d) => d.renewalBasis?.cycleId)
      .reduce((s, d) => s + Number(d.total ?? 0), 0);
  assert.equal(renewal(0), 1000);
  assert.equal(renewal(1), 0);
  assert.equal(JSON.stringify(renewals), original);
});

test("commitments are counted even when an older scenario stored them as excluded", () => {
  const rows = [
    technology("e", { state: "existing", annualLicenseCost: 1200 }),
  ];
  const workforce = workforceOf([position("f", { annualCost: 12000 })]);
  const report = scenarioReport(
    financeOf(
      choose(
        [],
        [
          { technologyId: "e", included: false },
          { positionId: "f", included: false },
        ],
      ),
    ),
    planningOf(rows),
    workforce,
    [],
    scenarioRow,
  );
  assert.equal(report.annual[0].total, "13200.00");
  assert.equal(report.annual[0].incremental, "0.00");
});
