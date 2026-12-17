import test from "node:test";
import assert from "node:assert/strict";
import {
  scenarioReport,
  type FinanceData,
  type FinanceRow,
  type Cost,
} from "../../src/lib/domain/finance";
import { strategicInvestment } from "../../src/lib/domain/strategic-investment";
import { defaultMethods } from "../../src/lib/domain/methods";
import type { PlanningData } from "../../src/lib/domain/planning";
import type { WorkforceData } from "../../src/lib/domain/workforce";
import { newBudgetLine, type BudgetsData } from "../../src/lib/domain/budgets";

const planning: PlanningData = {
  options: { functions: [], positions: [], capabilities: [], objectives: [] },
  rows: [
    {
      id: "i",
      kind: "initiative",
      revision: "r",
      values: {
        title: "Strategic execution",
        status: "planned",
        startDate: "2026-10-01",
        endDate: "2027-06-30",
        oneTimeCost: 1000,
        recurringCost: 1200,
        currency: "USD",
        positionIds: [],
        technologyIds: [],
        dependencyIds: [],
        capabilityIds: [],
        effortHours: 50000,
        recurringHoursPerMonth: 400,
      },
    },
    {
      id: "existing",
      kind: "technology",
      revision: "r",
      values: {
        title: "Existing platform",
        state: "existing",
        annualLicenseCost: 100000,
        annualOperatingCost: 20000,
        currency: "USD",
      },
    },
  ],
};
const workforce: WorkforceData = {
  ownership: [],
  pillars: [],
  positions: [
    {
      id: "employee",
      revision: "r",
      title: "Existing employee",
      pillarId: null,
      status: "filled",
      fte: 1,
      annualCost: 10000000,
      currency: "USD",
      startYear: null,
      justification: null,
    },
    {
      id: "hire",
      revision: "r",
      title: "Proposed employee",
      pillarId: null,
      status: "proposed",
      fte: 1,
      annualCost: 1000000,
      currency: "USD",
      startYear: 2027,
      justification: null,
    },
  ],
};
const scenario: FinanceRow = {
  id: "s",
  kind: "scenario",
  revision: "r",
  values: {
    title: "Investment",
    kind: "alternative-funding",
    methodVersionId: defaultMethods.id,
    startYear: 2027,
    fiscalStartMonth: 10,
    currency: "USD",
    active: true,
    source: "Test",
  },
};
const item = (id: string, position = false): FinanceRow => ({
  id,
  kind: "item",
  revision: "r",
  values: {
    title: id,
    scenarioId: "s",
    initiativeId: position ? null : "i",
    positionId: position ? "hire" : null,
    technologyId: null,
    included: true,
    startDate: null,
    endDate: null,
    source: "Test",
    deferral: "",
  },
});
function cost(id: string, patch: Partial<Cost>): FinanceRow {
  return {
    id,
    kind: "cost",
    revision: "r",
    values: {
      title: id,
      identity: id,
      initiativeId: "i",
      positionId: null,
      technologyId: null,
      capabilityId: null,
      component: "additional",
      category: "managed-service",
      frequency: "annual",
      amount: "1200.00",
      currency: "USD",
      startDate: "2029-04-01",
      endDate: null,
      escalationPercent: 0,
      baseline: false,
      saving: false,
      source: "Test",
      active: true,
      ...patch,
    },
  };
}
function fixture(extra: FinanceRow[] = [], source = planning) {
  const data: FinanceData = {
    methods: [defaultMethods],
    rows: [scenario, item("i"), item("hire", true), ...extra],
  };
  return scenarioReport(data, source, workforce, [], scenario);
}

test("strategic totals exclude all payroll, baseline expenses, savings and monetized salary overrides", () => {
  const report = fixture([
    cost("consultant", {
      frequency: "once",
      amount: "500.00",
      startDate: "2027-02-01",
      category: "implementation",
    }),
    cost("pay-disguised-as-initiative", {
      category: "salary",
      amount: "900000.00",
    }),
    cost("baseline-service", { baseline: true, amount: "900000.00" }),
    cost("avoided-cost", {
      saving: true,
      amount: "900000.00",
      category: "savings",
    }),
  ]);
  const before = JSON.stringify(report);
  const investment = strategicInvestment(report, planning);
  assert.deepEqual(
    investment.annual.slice(0, 3).map((a) => a.total),
    ["2700.00", "1200.00", "1200.00"],
  );
  assert.equal(investment.threeYearTotal, "5100.00");
  assert.equal(investment.oneTimeTotal, "1500.00");
  assert.equal(investment.recurringTotal, "3600.00");
  assert.equal(investment.annualRecurringCommitment, "1200.00");
  assert.ok(Number(report.annual[0].total) > 10000000);
  assert.equal(JSON.stringify(report), before);
  assert.equal(investment.complete, true);
});

test("a half-year recurring service is prorated but its closing commitment is annualized", () => {
  const investment = strategicInvestment(
    fixture([cost("managed-service", {})]),
    planning,
  );
  assert.equal(investment.annual[2].recurring, "1800.00");
  assert.equal(investment.threeYearTotal, "5200.00");
  assert.equal(investment.annualRecurringCommitment, "2400.00");
  assert.equal(investment.annual[0].year, 2027);
});

test("recurring commitment respects expiry, future activation and monthly anniversary escalation", () => {
  const investment = strategicInvestment(
    fixture([
      cost("expired", { startDate: "2027-01-01", endDate: "2029-08-31" }),
      cost("future", { startDate: "2029-10-01" }),
      cost("escalated", { startDate: "2028-04-01", escalationPercent: 10 }),
    ]),
    planning,
  );
  // Base 1200 + active service escalated once to 1320. Expired/future = zero.
  assert.equal(investment.annualRecurringCommitment, "2520.00");
  assert.equal(investment.annual[2].recurring, "3560.00");
});

test("missing strategic amounts stay incomplete; missing payroll does not contaminate investment", () => {
  const report = fixture([cost("unknown", { amount: null })]);
  const investment = strategicInvestment(report, planning);
  assert.equal(investment.complete, false);
  assert.equal(investment.annual[2].missing.length, 1);
  assert.equal(investment.annualRecurringCommitment, null);
  const captured = JSON.parse(JSON.stringify(report)) as typeof report;
  assert.deepEqual(strategicInvestment(captured, planning), investment);
  assert.equal(
    strategicInvestment(
      { ...captured, annual: captured.annual.slice(0, 2) },
      planning,
    ).threeYearTotal,
    null,
  );
});

test("scenario dates move purchased expenditure across fiscal years while records stay unchanged", () => {
  const service = cost("implementation-service", {
    frequency: "once",
    startDate: "2027-02-01",
    amount: "500.00",
  });
  const data: FinanceData = {
    methods: [defaultMethods],
    rows: [scenario, item("i"), item("hire", true), service],
  };
  const before = JSON.stringify({ data, planning, workforce });
  const base = scenarioReport(data, planning, workforce, [], scenario);
  const shiftedItem = item("shift");
  shiftedItem.values.startDate = "2027-10-01";
  const shifted = scenarioReport(
    { ...data, rows: [scenario, shiftedItem, item("hire", true), service] },
    planning,
    workforce,
    [],
    scenario,
  );
  assert.deepEqual(
    strategicInvestment(base, planning)
      .annual.slice(0, 3)
      .map((a) => a.total),
    ["2700.00", "1200.00", "1200.00"],
  );
  assert.deepEqual(
    strategicInvestment(shifted, planning)
      .annual.slice(0, 3)
      .map((a) => a.total),
    ["0.00", "2700.00", "1200.00"],
  );
  assert.equal(JSON.stringify({ data, planning, workforce }), before);
});

test("missing employee compensation and large internal effort have no investment value", () => {
  const data: FinanceData = {
    methods: [defaultMethods],
    rows: [scenario, item("i"), item("hire", true)],
  };
  const unpriced = {
    ...workforce,
    positions: workforce.positions.map((p) => ({ ...p, annualCost: null })),
  };
  const report = scenarioReport(data, planning, unpriced, [], scenario);
  assert.equal(report.complete, false);
  assert.equal(strategicInvestment(report, planning).complete, true);
  assert.equal(strategicInvestment(report, planning).threeYearTotal, "4600.00");
});

test("approved fiscal-year recurring requests reconcile annual investment and closing commitment", () => {
  const annualBudgets: BudgetsData = {
    policy: "annual-budget-v1-fixed-fiscal",
    accounts: [],
    plans: [
      {
        id: "plan",
        revision: "r",
        label: "FY2029",
        periodStart: "2028-10-01",
        periodEnd: "2029-09-30",
        currency: "USD",
        status: "Approved",
      },
    ],
    lines: [
      {
        ...newBudgetLine("plan", "Professional Services", "account"),
        id: "budget-line",
        revision: "r",
        expenditureId: "initiative:i",
        initiativeId: "i",
        component: "resource-recurring",
        requested: "2400.00",
        approved: "2400.00",
        revisedApproved: null,
        attribution: {},
      },
    ],
  };
  const data: FinanceData = {
    methods: [defaultMethods],
    rows: [scenario, item("i")],
    annualBudgets,
  };
  const report = scenarioReport(data, planning, workforce, [], scenario);
  const investment = strategicInvestment(report, planning);
  assert.equal(investment.annual[2].recurring, "2400.00");
  assert.equal(investment.threeYearTotal, "5800.00");
  assert.equal(investment.annualRecurringCommitment, "2400.00");
});
