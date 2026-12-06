import test from "node:test";
import assert from "node:assert/strict";
import {
  scenarioReport,
  type FinanceData,
  type FinanceRow,
  type Scenario,
} from "../../src/lib/domain/finance";
import {
  startingSelections,
  scenarioInputs,
} from "../../src/lib/domain/scenario-workspace";
import { readScenarioAssumptions } from "../../src/lib/domain/scenario-assumptions";
import {
  newBudgetLine,
  type BudgetsData,
  type BudgetLine,
} from "../../src/lib/domain/budgets";
import { defaultMethods } from "../../src/lib/domain/methods";
import type { PlanningData } from "../../src/lib/domain/planning";
import type { WorkforceData } from "../../src/lib/domain/workforce";
import type { CapabilityView } from "../../src/lib/domain/capabilities";
import { renewalFixture } from "../fixtures/renewal";
const scenario: Scenario = {
  title: "Synthetic",
  kind: "alternative-funding",
  source: "Isolated",
  methodVersionId: defaultMethods.id,
  startYear: 2027,
  fiscalStartMonth: 7,
  currency: "USD",
  active: true,
};
const row: FinanceRow = {
  id: "s",
  kind: "scenario",
  revision: "r",
  values: scenario,
};
const planning: PlanningData = {
  options: { functions: [], positions: [], capabilities: [], objectives: [] },
  rows: [
    {
      id: "t",
      kind: "technology",
      revision: "r",
      values: {
        title: "Shared technology",
        state: "existing",
        annualLicenseCost: 1200,
        annualOperatingCost: 600,
        currency: "USD",
        capabilityIds: [],
      },
    },
  ],
};
const workforce: WorkforceData = { positions: [], ownership: [], pillars: [] };
function budgets(patch: Partial<BudgetLine> = {}): BudgetsData {
  return {
    policy: "annual-budget-v1-fixed-fiscal",
    plans: [
      {
        id: "plan",
        label: "FY2028",
        periodStart: "2027-07-01",
        periodEnd: "2028-06-30",
        currency: "USD",
        status: "Draft",
        revision: "r",
      },
    ],
    accounts: [],
    lines: [
      {
        ...newBudgetLine("plan", "Software and SaaS", "account"),
        id: "b",
        revision: "r",
        expenditureId: "technology:t",
        technologyId: "t",
        component: "resource-license",
        requested: "1500.00",
        approved: null,
        revisedApproved: null,
        attribution: {},
        ...patch,
      },
    ],
  };
}
function report(
  budget = budgets(),
  perspective = "requested",
  extra: Partial<FinanceData> = {},
  scenarioPatch: Partial<Scenario> = {},
) {
  const selected = {
    ...row,
    values: {
      ...scenario,
      ...scenarioPatch,
      assumptions: JSON.stringify({ budgetIds: ["b"], perspective }),
    },
  };
  const data: FinanceData = {
    methods: [defaultMethods],
    rows: [selected],
    annualBudgets: budget,
    ...extra,
  };
  return scenarioReport(data, planning, workforce, [], selected);
}

test("scenario request replaces covered Technology component for its exact fiscal year, recurring fallback continues and funding stays unknown", () => {
  const r = report();
  assert.equal(r.annual[0].total, "2100.00");
  assert.equal(r.annual[1].total, "1800.00");
  assert.equal(r.cumulative, "9300.00");
  assert.equal(r.annual[0].incremental, "300.00");
  assert.equal(r.annual[0].budget, null);
  assert.equal(r.annual[0].overBudget, null);
  assert.equal(r.annual[0].details.filter((d) => d.sourceId === "b").length, 1);
});
test("request timing overrides suppress original-period coverage and preserve source request periods and other scenarios", () => {
  const budget = budgets();
  const before = JSON.stringify(budget);
  const s = {
    ...row,
    values: {
      ...scenario,
      assumptions: JSON.stringify({
        budgetIds: ["b"],
        budgetYears: { b: 2028 },
      }),
    },
  };
  const shifted = scenarioReport(
    { methods: [defaultMethods], rows: [s], annualBudgets: budget },
    planning,
    workforce,
    [],
    s,
  );
  assert.equal(shifted.annual[0].total, "600.00");
  assert.equal(shifted.annual[1].total, "2100.00");
  assert.equal(shifted.annual[2].total, "1800.00");
  assert.equal(report(budget).annual[0].total, "2100.00");
  assert.equal(JSON.stringify(budget), before);
});
test("unknown approval remains incomplete; explicit zero wins; independent expenses do not replace their referenced resource", () => {
  const unknown = report(budgets(), "approved");
  assert.equal(unknown.complete, false);
  assert.equal(unknown.annual[0].missing.length, 1);
  assert.equal(unknown.annual[0].total, "600.00");
  assert.equal(
    report(budgets({ approved: "0.00" }), "approved").annual[0].total,
    "600.00",
  );
  assert.equal(
    report(
      budgets({
        additionalExpense: true,
        expenditureId: "budget:b",
        component: "additional",
      }),
    ).annual[0].total,
    "3300.00",
  );
  assert.equal(
    report(
      budgets({
        additionalExpense: true,
        expenditureId: "budget:b",
        component: "additional",
      }),
    ).annual[0].details.find((d) => d.sourceId === "b")?.existing,
    false,
  );
});
test("known requested expense cannot manufacture an incremental change from an unknown baseline", () => {
  const unknown = {
    ...planning,
    rows: planning.rows.map((r) => ({
      ...r,
      values: { ...r.values, annualLicenseCost: null },
    })),
  };
  const s = {
    ...row,
    values: { ...scenario, assumptions: JSON.stringify({ budgetIds: ["b"] }) },
  };
  const r = scenarioReport(
    { rows: [s], methods: [defaultMethods], annualBudgets: budgets() },
    unknown,
    workforce,
    [],
    s,
  );
  assert.equal(r.annual[0].total, "2100.00");
  assert.equal(r.annual[0].baselineComplete, false);
  assert.equal(r.complete, false);
  assert.equal(
    r.annual[0].details.find((d) => d.sourceId === "b")?.baseline,
    null,
  );
});
test("unrecorded future standalone renewals remain unknown rather than becoming zero or confirmed forecasts", () => {
  const renewals: NonNullable<FinanceData["renewals"]> = {
    policy: "renewals-v1-monthly",
    asOf: "2027-07-01",
    cycles: [
      {
        ...renewalFixture,
        serviceStart: "2027-07-01",
        serviceEnd: "2028-06-30",
        confirmedCost: "1000.00",
        confirmedOn: "2027-06-01",
      },
    ],
    obligations: [
      {
        id: renewalFixture.obligationId,
        technologyId: null,
        coverage: "additional",
        currency: "USD",
      },
    ],
    comments: [],
    history: [],
  };
  const s = { ...row, values: scenario };
  const r = scenarioReport(
    { rows: [s], methods: [defaultMethods], renewals },
    { ...planning, rows: [] },
    workforce,
    [],
    s,
  );
  assert.equal(r.annual[0].total, "1000.00");
  assert.equal(r.annual[0].missing.length, 0);
  assert.equal(
    r.annual[1].details.find((d) => d.basis === "future amount unknown")?.total,
    null,
  );
  assert.equal(r.complete, false);
});
test("native renewal ownership lets a technology request replace covered service costs once; exclusion and source observations remain isolated", () => {
  const renewals: NonNullable<FinanceData["renewals"]> = {
    policy: "renewals-v1-monthly",
    asOf: "2027-07-01",
    cycles: [
      {
        ...renewalFixture,
        quotedCost: null,
        confirmedCost: "1000.00",
        confirmedOn: "2027-06-01",
        serviceStart: "2027-07-01",
        serviceEnd: "2028-06-30",
      },
    ],
    obligations: [
      {
        id: renewalFixture.obligationId,
        technologyId: "t",
        coverage: "resource-license",
        currency: "USD",
      },
    ],
    comments: [],
    history: [],
  };
  const original = JSON.stringify(renewals);
  assert.equal(
    report(budgets(), "requested", { renewals }).annual[0].total,
    "2100.00",
  );
  const s = {
    ...row,
    values: {
      ...scenario,
      assumptions: JSON.stringify({
        excludedRenewalIds: [renewalFixture.obligationId],
      }),
    },
  };
  const r = scenarioReport(
    { methods: [defaultMethods], rows: [s], renewals },
    planning,
    workforce,
    [],
    s,
  );
  assert.equal(r.annual[0].total, "600.00");
  assert.equal(r.annual[1].total, "1800.00");
  assert.equal(JSON.stringify(renewals), original);
});
test("unmatched fiscal periods are visible constraints; currency mismatches and aggregate overlap cannot be silently included", () => {
  const b = budgets();
  b.plans[0].periodStart = "2027-01-01";
  b.plans[0].periodEnd = "2027-12-31";
  const r = report(b);
  assert.equal(r.annual[0].total, "1800.00");
  assert.equal(r.constraints[0].type, "Budget period not included");
  const foreign = budgets();
  foreign.plans[0].currency = "EUR";
  assert.throws(() => report(foreign), /currency/);
  assert.throws(
    () => report(budgets(), "requested", {}, { baselineAnnualCost: "2000.00" }),
    /aggregate baseline/,
  );
  const duplicate = budgets();
  duplicate.plans.push({ ...duplicate.plans[0], id: "other" });
  duplicate.lines.push({ ...duplicate.lines[0], id: "c", planId: "other" });
  const s = {
    ...row,
    values: {
      ...scenario,
      assumptions: JSON.stringify({ budgetIds: ["b", "c"] }),
    },
  };
  assert.throws(
    () =>
      scenarioReport(
        { methods: [defaultMethods], rows: [s], annualBudgets: duplicate },
        planning,
        workforce,
        [],
        s,
      ),
    /one Annual Budget plan/,
  );
});
test("starting points preserve approved versus funded distinctions and exclude retired, cancelled and conditional investments", () => {
  const p: PlanningData = {
    ...planning,
    rows: [
      ...planning.rows,
      {
        id: "i",
        kind: "initiative",
        revision: "r",
        values: {
          title: "Approved work",
          investmentState: "approved",
          status: "planned",
        },
      },
      {
        id: "cancel",
        kind: "initiative",
        revision: "r",
        values: {
          title: "Cancelled",
          investmentState: "approved",
          status: "cancelled",
        },
      },
    ],
  };
  const data: FinanceData = {
    methods: [defaultMethods],
    rows: [],
    annualBudgets: budgets({ approved: "0.00" }),
  };
  const current = startingSelections("Current Staffing and Funding", data, p);
  assert.equal(
    current.items.find((i) => i.initiativeId === "i")?.included,
    false,
  );
  // Only improvements are decisions; commitments are never written as items.
  assert.ok(current.items.every((i) => i.initiativeId));
  const approved = startingSelections("Approved Investments", data, p);
  assert.equal(
    approved.items.find((i) => i.initiativeId === "i")?.included,
    true,
  );
  assert.equal(
    approved.items.find((i) => i.initiativeId === "cancel")?.included,
    false,
  );
  assert.deepEqual(readScenarioAssumptions(approved.assumptions).budgetIds, [
    "b",
  ]);
  assert.equal(
    readScenarioAssumptions(approved.assumptions).perspective,
    "approved",
  );
});
test("scenario financial timing, personnel and strongest maturity outcomes remain isolated and Level 6 / unknown are preserved", () => {
  const p: PlanningData = {
    ...planning,
    rows: [
      ...planning.rows,
      {
        id: "i",
        kind: "initiative",
        revision: "r",
        values: {
          title: "Work",
          expectedMaturity: 6,
          investmentState: "approved",
          status: "planned",
          startDate: "2027-07-01",
          endDate: "2028-01-01",
          oneTimeCost: 100,
          recurringCost: 0,
          currency: "USD",
          dependencyIds: [],
          technologyIds: ["t"],
          positionIds: [],
          objectiveIds: [],
          issueIds: [],
          capabilityIds: ["c"],
        },
        uplifts: [{ capabilityId: "c", uplift: 2, rationale: "Test" }],
      },
    ],
  };
  const w = {
    ...workforce,
    positions: [
      {
        id: "p",
        title: "Proposed",
        status: "proposed",
        annualCost: 12000,
        currency: "USD",
        fte: 0.5,
        startYear: 2027,
      },
    ],
  } as WorkforceData;
  const item = (id: string, key: string): FinanceRow => ({
    id,
    kind: "item",
    revision: "r",
    values: {
      title: id,
      scenarioId: "s",
      included: true,
      initiativeId: key === "initiativeId" ? "i" : null,
      positionId: key === "positionId" ? "p" : null,
      technologyId: null,
      startDate: "2028-07-01",
      endDate: key === "initiativeId" ? "2029-01-01" : null,
      source: "Test",
      deferral: "",
    },
  });
  const data: FinanceData = {
    methods: [defaultMethods],
    rows: [row, item("mi", "initiativeId"), item("mp", "positionId")],
  };
  const caps = [
    {
      id: "c",
      code: "C",
      name: "Capability",
      applicable: true,
      currentLevel: 4,
      targetLevel: 6,
    },
    {
      id: "u",
      code: "U",
      name: "Unknown",
      applicable: true,
      currentLevel: null,
      targetLevel: 6,
    },
  ] as CapabilityView[];
  const before = JSON.stringify({ data, p, w });
  const r = scenarioReport(data, p, w, caps, row);
  assert.equal(r.annual[0].total, "1800.00");
  assert.equal(r.annual[1].total, "13900.00");
  assert.equal(r.annual[1].gaps[0].projected, 6);
  assert.equal(r.annual[1].gaps[1].projected, null);
  assert.equal(JSON.stringify({ data, p, w }), before);
  assert.equal(scenarioInputs(data, row).items.length, 2);
  const saved = JSON.parse(JSON.stringify(r));
  p.rows[0].values.annualLicenseCost = 99999;
  assert.equal(saved.annual[0].total, "1800.00");
});
