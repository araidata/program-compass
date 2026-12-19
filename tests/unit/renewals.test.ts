import test from "node:test";
import assert from "node:assert/strict";
import {
  cycleInput,
  renewalAmount,
  renewalTotals,
  renewalRegisterMetrics,
  formatRenewalQuantity,
  validateRenewalCoverage,
  coverageMonths,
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
  // FY2028 = July 2027 – June 2028 (labelled by its ending year).
  startYear: 2028,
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
  assert.equal(partial.annual[0].year, 2028); // FY2028 = July 2027 – June 2028
  assert.ok(r.lines.find((l) => l.renewalBasis)?.source.includes("quote"));
});
test("exact-day service years pay for twelve whole months and never overlap", () => {
  const m = (serviceStart: string, serviceEnd: string) =>
    coverageMonths({ serviceStart, serviceEnd });
  assert.deepEqual(m("2026-12-23", "2027-12-22"), {
    first: "2026-12",
    last: "2027-11",
  });
  assert.deepEqual(m("2026-12-01", "2027-11-12"), {
    first: "2026-12",
    last: "2027-11",
  });
  assert.deepEqual(m("2027-01-01", "2027-12-31"), {
    first: "2027-01",
    last: "2027-12",
  });
  assert.deepEqual(m("2026-01-31", "2026-02-28"), {
    first: "2026-01",
    last: "2026-01",
  });
  // Back-to-back contracts (12/23–12/22 then 12/23) are consecutive, not overlapping.
  assert.doesNotThrow(() =>
    validateRenewalCoverage(
      data([
        {
          ...cycle,
          id: "a",
          serviceStart: "2025-12-23",
          serviceEnd: "2026-12-22",
        },
        {
          ...cycle,
          id: "b",
          priorCycleId: "a",
          periodStart: "2026-07-01",
          periodEnd: "2027-06-30",
          periodLabel: "FY2027",
          serviceStart: "2026-12-23",
          serviceEnd: "2027-12-22",
        },
      ]),
    ),
  );
  // A mid-month year counts the same twelve months as a month-aligned one.
  const exact = report(
    data([{ ...cycle, serviceStart: "2027-07-15", serviceEnd: "2028-07-14" }]),
  );
  const aligned = report(
    data([{ ...cycle, serviceStart: "2027-07-01", serviceEnd: "2028-06-30" }]),
  );
  assert.equal(exact.annual[0].total, aligned.annual[0].total);
});
test("back-to-back years save by date and pay a shared month once", () => {
  // Varonis: 5/1/25–4/21/26, then 4/22/26–4/21/27. Both would count April 2026.
  const prior = {
    ...cycle,
    id: "a",
    serviceStart: "2027-05-01",
    serviceEnd: "2028-04-21",
  };
  const next = {
    ...cycle,
    id: "b",
    priorCycleId: "a",
    periodStart: "2028-07-01",
    periodEnd: "2029-06-30",
    periodLabel: "FY2029",
    serviceStart: "2028-04-22",
    serviceEnd: "2029-04-21",
  };
  assert.doesNotThrow(() => validateRenewalCoverage(data([prior, next])));
  // A real date overlap is still refused.
  assert.throws(
    () =>
      validateRenewalCoverage(
        data([prior, { ...next, serviceStart: "2028-04-21" }]),
      ),
    /Prior cycle|Overlapping/,
  );
  // April 2028 is paid by the next year only: FY2028 (Jul 2027–Jun 2028) gets
  // May 2027–Mar 2028 from the first year and Apr–Jun 2028 from the second.
  const both = report(data([prior, next]));
  const alone = report(
    data([{ ...cycle, serviceStart: "2027-07-01", serviceEnd: "2028-06-30" }]),
  );
  assert.equal(both.annual[0].total, alone.annual[0].total);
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
test("a save checks only its own record, so unrelated older overlaps never block it", () => {
  const d = data([
    { ...cycle, id: "a" },
    { ...cycle, id: "b" }, // an older overlapping pair on the same obligation
    { ...cycle, id: "x", obligationId: "o9" },
  ]);
  d.obligations.push({
    id: "o9",
    technologyId: null,
    coverage: "additional",
    currency: "USD",
  });
  assert.throws(() => validateRenewalCoverage(d), /Overlapping/);
  assert.doesNotThrow(() => validateRenewalCoverage(d, new Set(["x"])));
  // The saved record itself is still checked against every other record.
  assert.throws(
    () => validateRenewalCoverage(d, new Set(["a"])),
    /Overlapping/,
  );
  const clash = data([
    { ...cycle, id: "a" },
    { ...cycle, id: "z" },
  ]);
  assert.throws(
    () => validateRenewalCoverage(clash, new Set(["z"])),
    /Overlapping/,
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
test("a stored reported baseline leaves renewal rows itemized and foreign currency stays incomplete", () => {
  assert.equal(
    report(data(), planning, { baselineAnnualCost: "5000.00" }).annual[0].total,
    report(data()).annual[0].total,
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
      2028,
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

test("register current cost and open workload use applicable service terms, not the latest future cycle", () => {
  const current = { ...cycle, renewalDate: "2028-01-01" };
  const historical = {
    ...cycle,
    id: "past",
    serviceStart: "2026-07-01",
    serviceEnd: "2027-06-30",
    renewalDate: "2027-01-01",
    currentAnnualCost: "9000.00",
    coOpAgreementExpirationDate: "2026-01-01",
  };
  const future = {
    ...cycle,
    id: "future",
    serviceStart: "2028-07-01",
    serviceEnd: "2029-06-30",
    renewalDate: "2028-07-01",
    currentAnnualCost: "4800.00",
    coOpAgreementExpirationDate: "2027-01-01",
  };
  const rows = [future, historical, current],
    metrics = renewalRegisterMetrics(rows, "2027-12-05");
  assert.deepEqual(
    metrics.current.map((c) => c.id),
    [cycle.id],
  );
  assert.equal(
    renewalTotals(metrics.current, "2027-12-05").current.amount,
    "1200.00",
  );
  assert.equal(metrics.open, 1);
  assert.equal(metrics.upcoming, 1);
  assert.equal(metrics.coOpAttention, 0);
  assert.equal(
    renewalRegisterMetrics(rows, "2028-07-01").current[0].id,
    "future",
  );
  assert.equal(
    renewalRegisterMetrics(rows, "2027-06-30").current[0].id,
    "past",
  );
  assert.equal(
    renewalRegisterMetrics([historical, future], "2027-12-05").current.length,
    0,
  );
});
test("completed current service still contributes current cost, retired service does not, upcoming obligations count once", () => {
  const rows = [
    { ...cycle, renewalDate: "2027-12-20", renewalStatus: "COMPLETE" as const },
    {
      ...cycle,
      id: "next",
      serviceStart: "2028-01-01",
      serviceEnd: "2028-12-31",
      renewalDate: "2028-01-01",
    },
  ];
  const m = renewalRegisterMetrics(rows, "2027-12-05");
  assert.equal(m.open, 0);
  assert.equal(m.current.length, 1);
  assert.equal(m.upcoming, 1);
  assert.equal(
    renewalRegisterMetrics(
      [{ ...cycle, renewalStatus: "RETIRED" }],
      "2027-12-05",
    ).current.length,
    0,
  );
  assert.equal(
    renewalTotals(
      renewalRegisterMetrics(
        [{ ...cycle, currentAnnualCost: null }],
        "2027-12-05",
      ).current,
      "2027-12-05",
    ).current.unknown,
    1,
  );
});
test("Renewal Products quantities omit trailing zeros without rounding entered precision or changing unknown and zero", () => {
  for (const [input, expected] of [
    ["10.0000", "10"],
    ["12.5000", "12.5"],
    ["0.0000", "0"],
    ["0.0001", "0.0001"],
    ["999999999999.1234", "999999999999.1234"],
    [null, "—"],
  ] as const)
    assert.equal(formatRenewalQuantity(input), expected);
});

test("annual commitments project once, including a three-year contract, without projecting actual payments", () => {
  const d = data([
    {
      ...cycle,
      contractTermYears: 3,
      contractRenewalDate: "2030-07-01",
      confirmedCost: "1500.00",
      confirmedOn: "2027-07-01",
    },
  ]);
  const r = report(d);
  assert.deepEqual(
    r.annual.map((a) => a.total),
    Array(5).fill("2100.00"),
  );
  const future = renewalPeriodSummary(d, "2028-07-01", methods, "USD");
  assert.equal(future.forecast.amount, "1500.00");
  assert.equal(future.estimate.amount, "1500.00");
  assert.equal(future.confirmed.amount, "0.00");
  assert.equal(future.confirmed.unknown, 1);
  d.obligations[0].retiredOn = "2028-07-01";
  const retired = report(d);
  assert.equal(retired.annual[0].total, "2100.00");
  assert.deepEqual(
    retired.annual.slice(1).map((a) => a.total),
    Array(4).fill("600.00"),
  );
});
