import test from "node:test";
import assert from "node:assert/strict";
import {
  cycleInput,
  renewalAmount,
  renewalTotals,
  validateRenewalCoverage,
  coOpExpirationState,
  type RenewalsData,
} from "../../src/lib/domain/renewals";
import {
  costLines,
  annualCost,
  scenarioReport,
  renewalPeriodSummary,
  type Scenario,
  type FinanceData,
} from "../../src/lib/domain/finance";
import { defaultMethods } from "../../src/lib/domain/methods";
import type { PlanningData } from "../../src/lib/domain/planning";
import type { WorkforceData } from "../../src/lib/domain/workforce";
const methods = {
  ...defaultMethods,
  values: { ...defaultMethods.values, licensingEscalation: 0 },
};
const scenario: Scenario = {
  title: "Test",
  kind: "existing-funding",
  source: "Isolated test",
  methodVersionId: methods.id,
  startYear: 2027,
  fiscalStartMonth: 7,
  currency: "USD",
  active: true,
};
import { renewalFixture as cycle } from "../fixtures/renewal";

const data = (cycles = [cycle]): RenewalsData => ({
  policy: "renewals-v1-monthly",
  asOf: "2027-07-01",
  cycles,
  obligations: [
    {
      id: "obligation-1",
      technologyId: "t",
      coverage: "resource-license",
      currency: "USD",
    },
  ],
  comments: [],
  history: [],
});
const planning: PlanningData = {
  options: { capabilities: [], functions: [], positions: [], objectives: [] },
  rows: [
    {
      id: "t",
      kind: "technology",
      revision: "r",
      values: {
        title: "Synthetic tool",
        vendor: "Synthetic",
        state: "existing",
        currency: "USD",
        annualLicenseCost: "1200.00",
        annualOperatingCost: "600.00",
      },
    },
  ],
};
const workforce: WorkforceData = { positions: [], ownership: [], pillars: [] };
function report(
  renewals = data(),
  plan = planning,
  extra: Partial<Scenario> = {},
) {
  const s = { ...scenario, ...extra };
  const finance: FinanceData = { rows: [], methods: [methods], renewals };
  return scenarioReport(finance, plan, workforce, [], {
    id: "s",
    kind: "scenario",
    revision: "r",
    values: s,
  });
}
test("renewal perspective preserves explicit zero, expired quotes, unknowns and explicit confirmation", () => {
  assert.deepEqual(
    renewalAmount({ ...cycle, quotedCost: "0.00" }, "2027-07-01"),
    { amount: "0.00", basis: "quote" },
  );
  assert.equal(renewalAmount(cycle, "2028-01-01").amount, "1500.00");
  assert.deepEqual(
    renewalAmount(
      { ...cycle, confirmedCost: "0.00", confirmedOn: "2027-06-01" },
      "2028-01-01",
    ),
    { amount: "0.00", basis: "confirmed" },
  );
  assert.equal(
    renewalAmount(
      {
        ...cycle,
        currentAnnualCost: null,
        estimatedCost: null,
        quotedCost: null,
      },
      "2027-07-01",
    ).amount,
    null,
  );
  const { id, obligationId, priorCycleId, revision, createdAt, ...values } =
    cycle;
  void id;
  void obligationId;
  void priorCycleId;
  void revision;
  void createdAt;
  assert.equal(
    cycleInput.safeParse({ ...values, confirmedCost: "25.00" }).success,
    false,
  );
  assert.equal(
    cycleInput.safeParse({ ...values, periodEnd: "2027-12-31" }).success,
    false,
  );
  assert.equal(
    cycleInput.safeParse({ ...values, currentAnnualCost: "0.001" }).success,
    false,
  );
});
test("renewals replace licensing in its service months, retain operating and fallback outside coverage", () => {
  const r = report();
  assert.equal(r.annual[0].total, "2000.00");
  assert.equal(r.annual[1].total, "1800.00");
  const partial = report(
    data([
      {
        ...cycle,
        serviceStart: "2028-01-01",
        serviceEnd: "2028-06-30",
        quotedCost: "2400.00",
      },
    ]),
  );
  assert.equal(partial.annual[0].total, "2400.00"); // 600 fallback + 1200 renewal + 600 operating
  assert.equal(partial.annual[0].year, 2027); // FY2028 is finance start key 2027
  assert.ok(r.lines.find((l) => l.renewalBasis)?.source.includes("quote"));
});
test("overlapping whole/split coverage and historical cycle forks are rejected", () => {
  const d = data([
    { ...cycle, id: "a" },
    { ...cycle, id: "b", obligationId: "other" },
  ]);
  d.obligations.push({
    id: "other",
    technologyId: "t",
    coverage: "resource-recurring",
    currency: "USD",
  });
  assert.throws(() => validateRenewalCoverage(d), /Overlapping/);
  assert.throws(
    () =>
      validateRenewalCoverage(
        data([cycle, { ...cycle, id: "b", priorCycleId: cycle.id }]),
      ),
    /Prior cycle|Overlapping/,
  );
});
test("distinct licensing, maintenance and standalone service obligations remain independently counted", () => {
  const d = data([
    cycle,
    { ...cycle, id: "c2", obligationId: "o2", quotedCost: "900.00" },
    { ...cycle, id: "c3", obligationId: "o3", quotedCost: "500.00" },
  ]);
  d.obligations.push(
    {
      id: "o2",
      technologyId: "t",
      coverage: "resource-operating",
      currency: "USD",
    },
    { id: "o3", technologyId: null, coverage: "additional", currency: "USD" },
  );
  assert.equal(report(d).annual[0].total, "2800.00");
  assert.equal(report(d).annual[1].total, "1800.00");
});
test("non-renewal savings are the cost delta once, with unrelated components retained", () => {
  const r = report(
    data([{ ...cycle, renewalStatus: "RETIRED", quotedCost: "9999.00" }]),
  );
  assert.equal(r.annual[0].total, "600.00");
  const summary = renewalPeriodSummary(
    data([{ ...cycle, renewalStatus: "NON_RENEWAL_PLANNED" }]),
    "2027-07-01",
    methods,
    "USD",
  );
  assert.equal(summary.forecast.amount, "0.00");
  assert.equal(summary.change, "-1200.00");
});
test("historical cycles retain independent costs and do not add to another fiscal period", () => {
  const next = {
    ...cycle,
    id: "c2",
    priorCycleId: cycle.id,
    serviceStart: "2028-07-01",
    serviceEnd: "2029-06-30",
    periodStart: "2028-07-01",
    periodEnd: "2029-06-30",
    periodLabel: "FY2029",
    renewalDate: "2028-07-01",
    quotedCost: null,
    confirmedCost: "1600.00",
    confirmedOn: "2028-06-01",
  };
  const d = data([cycle, next]),
    r = report(d);
  assert.equal(r.annual[0].total, "2000.00");
  assert.equal(r.annual[1].total, "2200.00");
  assert.equal(cycle.quotedCost, "1400.00");
});
test("unknown covered costs stay incomplete while known zero replaces unknown technology", () => {
  const unknown = report(
    data([
      {
        ...cycle,
        currentAnnualCost: null,
        estimatedCost: null,
        quotedCost: null,
      },
    ]),
  );
  assert.ok(
    unknown.annual[0].missing.some((m) => m.identity.startsWith("obligation:")),
  );
  const p = structuredClone(planning);
  p.rows[0].values.annualLicenseCost = null;
  const r = report(data([{ ...cycle, quotedCost: "0.00" }]), p);
  assert.equal(r.annual[0].total, "600.00");
  assert.equal(r.annual[0].missing.length, 0);
});
test("fiscal exposure and scenario totals share Decimal proration and captured resolution", () => {
  const d = data([
    { ...cycle, quotedCost: "1000.01", serviceStart: "2028-01-01" },
  ]);
  const exposure = renewalPeriodSummary(d, "2027-07-01", methods, "USD");
  assert.equal(exposure.forecast.amount, "500.01");
  const frozen = structuredClone(d);
  frozen.resolved = { [cycle.id]: { amount: "1000.01", basis: "quote" } };
  frozen.asOf = "2030-01-01";
  assert.equal(
    renewalPeriodSummary(frozen, "2027-07-01", methods, "USD").forecast.amount,
    "500.01",
  );
  d.cycles[0].quotedCost = "2000.00";
  assert.equal(
    renewalPeriodSummary(frozen, "2027-07-01", methods, "USD").forecast.amount,
    "500.01",
  );
  assert.equal(
    renewalTotals([{ ...cycle, currentAnnualCost: null }], d.asOf).current
      .unknown,
    1,
  );
});
test("reported aggregate baseline covers renewal rows and foreign currency stays incomplete", () => {
  assert.equal(
    report(data(), planning, { baselineAnnualCost: "5000.00" }).annual[0].total,
    "5000.00",
  );
  const d = data();
  d.obligations[0].currency = "EUR";
  assert.ok(
    report(d).annual[0].missing.some((m) =>
      m.fields.some((f) => f.includes("currency")),
    ),
  );
});
test("five-year finance path counts each renewal once without inferring payroll from scope lines", () => {
  const d = data([
    {
      ...cycle,
      serviceStart: "2027-07-01",
      serviceEnd: "2032-06-30",
      confirmedCost: "250000.00",
      confirmedOn: "2027-06-01",
    },
  ]);
  d.products = [
    {
      id: "line",
      revision: "r",
      cycleId: cycle.id,
      technologyId: "t",
      description: "Scope only",
      currentQuantity: "100",
      proposedQuantity: "200",
      action: "CHANGE",
    },
  ];
  const r = report(d);
  assert.equal(
    r.annual.reduce((s, a) => s + Number(a.total), 0),
    1253000,
  );
  assert.equal(r.lines.filter((l) => l.renewalBasis).length, 1);
  const lines = costLines(
    { rows: [], methods: [methods], renewals: d },
    planning,
    workforce,
    scenario,
  );
  assert.equal(
    annualCost(
      lines.find((l) => l.renewalBasis)!,
      scenario,
      2027,
      methods,
    ).amount,
    "250000.00",
  );
});
test("co-op date-only warnings respect expiration and renewal boundaries", () => {
  assert.equal(
    coOpExpirationState({
      expirationDate: "2027-07-01",
      renewalDate: "2027-07-02",
      today: "2027-06-01",
    }),
    "BEFORE_RENEWAL",
  );
  assert.equal(
    coOpExpirationState({ expirationDate: "2027-05-31", today: "2027-06-01" }),
    "EXPIRED",
  );
});
