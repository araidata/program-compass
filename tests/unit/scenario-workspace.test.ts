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
import {
  planScheduling,
  readScenarioAssumptions,
} from "../../src/lib/domain/scenario-assumptions";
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
  // FY2028 = July 2027 – June 2028 (labelled by its ending year).
  startYear: 2028,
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
// A selected improvement that needs proposed technology "n": new non-personnel spending.
const withNew: PlanningData = {
  ...planning,
  rows: [
    ...planning.rows,
    {
      id: "n",
      kind: "technology",
      revision: "r",
      values: {
        title: "New platform",
        state: "proposed",
        startDate: "2027-07-01",
        implementationCost: 1000,
        annualLicenseCost: 500,
        annualOperatingCost: 200,
        currency: "USD",
        capabilityIds: [],
      },
    },
    {
      id: "i",
      kind: "initiative",
      revision: "r",
      values: {
        title: "Adopt platform",
        status: "planned",
        startDate: "2027-07-01",
        oneTimeCost: 0,
        recurringCost: 0,
        currency: "USD",
        technologyIds: ["n"],
        positionIds: [],
        dependencyIds: [],
        capabilityIds: [],
      },
    },
  ],
};
const item: FinanceRow = {
  id: "item",
  kind: "item",
  revision: "r",
  values: {
    scenarioId: "s",
    title: "Adopt platform",
    initiativeId: "i",
    technologyId: null,
    positionId: null,
    included: true,
    startDate: null,
    endDate: null,
    source: "",
    deferral: "",
  },
};
function report(budget?: BudgetsData, extra: Partial<FinanceData> = {}) {
  const data: FinanceData = {
    methods: [defaultMethods],
    rows: [row, item],
    annualBudgets: budget,
    ...extra,
  };
  return scenarioReport(data, withNew, workforce, [], row);
}
const newLine = (patch: Partial<BudgetLine> = {}) =>
  budgets({ expenditureId: "technology:n", technologyId: "n", ...patch });
const withStatus = (b: BudgetsData, status: string) => {
  b.plans[0].status = status;
  return b;
};

test("new spending is covered automatically by status with the best available amount", () => {
  // Commitment 1,800 (existing t) + implementation 1,000 + licence 500 + operating 200.
  const none = report();
  assert.equal(none.annual[0].total, "3500.00");
  assert.equal(none.annual[0].coverage.notRequested, "1700.00");
  assert.equal(none.annual[0].coverage.approved, "0.00");
  // A draft request keeps the estimate but shows the licence as draft.
  const draft = report(newLine({ requested: "700.00" }));
  assert.equal(draft.annual[0].total, "3500.00");
  assert.equal(draft.annual[0].coverage.draft, "500.00");
  assert.equal(draft.annual[0].coverage.notRequested, "1200.00");
  // A submitted request replaces the estimate once.
  const submitted = report(
    withStatus(newLine({ requested: "700.00" }), "Submitted"),
  );
  assert.equal(submitted.annual[0].total, "3700.00");
  assert.equal(submitted.annual[0].coverage.submitted, "700.00");
  // An approved amount wins over the request; without one it is still awaiting approval.
  const approved = withStatus(
    newLine({ requested: "700.00", approved: "650.00" }),
    "Approved",
  );
  assert.equal(report(approved).annual[0].coverage.approved, "650.00");
  assert.equal(report(approved).annual[0].total, "3650.00");
  const pending = withStatus(newLine({ requested: "700.00" }), "Approved");
  assert.equal(report(pending).annual[0].coverage.submitted, "700.00");
  // No selection is stored or needed.
  assert.equal(
    report(approved).annual[0].details.filter((d) => d.coverage === "Approved")
      .length,
    1,
  );
});
test("Workforce, Maintenance and existing technology are never matched to Annual Budget", () => {
  const original = budgets();
  const before = JSON.stringify(original);
  // A request for existing technology t neither replaces nor adds to its committed cost.
  for (const status of ["Draft", "Submitted", "Approved"]) {
    const r = report(withStatus(budgets({ approved: "9.00" }), status));
    assert.equal(r.annual[0].total, "3500.00");
    assert.equal(
      r.annual[0].details.filter((d) => d.existing && d.coverage).length,
      0,
    );
  }
  // Additional and renewal-linked requests are separate submissions, not plan costs.
  assert.equal(
    report(
      budgets({
        additionalExpense: true,
        expenditureId: "budget:b",
        component: "additional",
        technologyId: null,
      }),
    ).annual[0].total,
    "3500.00",
  );
  assert.equal(JSON.stringify(original), before);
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
  const sourced = JSON.stringify(renewals);
  // The Maintenance renewal (1,000) owns t's licence; the budget request adds nothing.
  const r = report(withStatus(budgets({ approved: "1500.00" }), "Approved"), {
    renewals,
  });
  assert.equal(r.annual[0].total, "3300.00");
  assert.equal(JSON.stringify(renewals), sourced);
});
test("approved or requested amounts below the estimate never hide the shortfall", () => {
  // Licence estimate 500, only 400 approved: plan keeps 500 and shows 100 still needed.
  const short = report(
    withStatus(
      newLine({ requested: "450.00", approved: "400.00" }),
      "Approved",
    ),
  );
  assert.equal(short.annual[0].total, "3500.00");
  assert.equal(short.annual[0].coverage.approved, "400.00");
  assert.equal(short.annual[0].coverage.notRequested, "1300.00");
  const licence = short.annual[0].details.find(
    (d) => d.coverage === "Approved",
  )!;
  assert.equal(licence.total, "500.00");
  assert.equal(licence.gap, "100.00");
  // A submitted request below the estimate behaves the same way.
  const submitted = report(
    withStatus(newLine({ requested: "300.00" }), "Submitted"),
  );
  assert.equal(submitted.annual[0].total, "3500.00");
  assert.equal(submitted.annual[0].coverage.submitted, "300.00");
  assert.equal(submitted.annual[0].coverage.notRequested, "1400.00");
  // A recurring request below its split estimates: 600 against 500 + 200.
  const recurring = report(
    withStatus(
      newLine({ component: "resource-recurring", requested: "600.00" }),
      "Submitted",
    ),
  );
  assert.equal(recurring.annual[0].total, "3500.00");
  assert.equal(recurring.annual[0].coverage.submitted, "600.00");
  assert.equal(recurring.annual[0].coverage.notRequested, "1100.00");
});
test("scenario scheduling inherits Settings, Workforce and Roadmap values; only deferral and priority are kept", () => {
  const stored = readScenarioAssumptions(
    JSON.stringify({
      scheduling: {
        productiveHours: 900,
        operationalMultiplier: 2,
        improvements: {
          a: {
            earliestStart: "2030-01-01",
            priority: 1,
            fixed: true,
            effortMultiplier: 3,
            deferred: false,
          },
          b: {
            earliestStart: null,
            priority: null,
            fixed: false,
            effortMultiplier: 1,
            deferred: true,
          },
        },
      },
    }),
  ).scheduling;
  const plan = planScheduling(stored);
  // Scenario priority is kept so alternative plans can order work differently.
  assert.deepEqual(Object.keys(plan.improvements), ["a", "b"]);
  assert.equal(plan.improvements.a.priority, 1);
  assert.equal(plan.improvements.a.fixed, false);
  assert.equal(plan.improvements.a.earliestStart, null);
  assert.equal(plan.improvements.a.effortMultiplier, 1);
  assert.equal(plan.improvements.b.deferred, true);
  assert.equal(plan.improvements.b.effortMultiplier, 1);
  assert.equal(plan.improvements.b.earliestStart, null);
  assert.equal(plan.productiveHours, null);
  assert.equal(plan.operationalMultiplier, 1);
  assert.equal(stored.productiveHours, 900);
});
test("a recurring request covers split estimates once; conflicts become notices, never errors", () => {
  const recurring = withStatus(
    newLine({ component: "resource-recurring", requested: "900.00" }),
    "Submitted",
  );
  const r = report(recurring);
  // Licence 500 + operating 200 replaced by one 900 request.
  assert.equal(r.annual[0].total, "3700.00");
  assert.equal(r.annual[0].coverage.submitted, "900.00");
  const foreign = withStatus(newLine({ requested: "700.00" }), "Submitted");
  foreign.plans[0].currency = "EUR";
  const f = report(foreign);
  assert.equal(f.annual[0].total, "3500.00");
  assert.match(f.fundingNotices.join(" "), /currency/);
  const duplicate = withStatus(newLine({ requested: "700.00" }), "Draft");
  duplicate.plans.push({
    ...duplicate.plans[0],
    id: "other",
    status: "Approved",
  });
  duplicate.lines.push({
    ...duplicate.lines[0],
    id: "c",
    planId: "other",
    approved: "600.00",
  });
  const d = report(duplicate);
  assert.equal(d.annual[0].coverage.approved, "600.00");
  assert.match(d.fundingNotices.join(" "), /Several Annual Budget plans/);
  // A plan for a different period never applies.
  const other = withStatus(newLine({ requested: "700.00" }), "Submitted");
  other.plans[0].periodStart = "2027-01-01";
  other.plans[0].periodEnd = "2027-12-31";
  assert.equal(report(other).annual[0].coverage.notRequested, "1700.00");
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
  // Annual Budget coverage is automatic: no budget selection is stored.
  assert.deepEqual(readScenarioAssumptions(approved.assumptions).budgetIds, []);
});
test("scenario financial timing and personnel stay isolated while manual assessments and historical mappings are preserved", () => {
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
  assert.equal(r.annual[1].gaps[0].projected, 4);
  assert.equal(p.rows.find((r) => r.id === "i")!.values.expectedMaturity, 6);
  assert.equal(r.annual[1].gaps[1].projected, null);
  assert.equal(JSON.stringify({ data, p, w }), before);
  assert.equal(scenarioInputs(data, row).items.length, 2);
  const saved = JSON.parse(JSON.stringify(r));
  p.rows[0].values.annualLicenseCost = 99999;
  assert.equal(saved.annual[0].total, "1800.00");
});
