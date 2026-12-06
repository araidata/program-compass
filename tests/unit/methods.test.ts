import test from "node:test";
import assert from "node:assert/strict";
import { buildImprovementPlan } from "../../src/lib/domain/improvement-plan";
import { fiscalYearPeriod } from "../../src/lib/domain/improvements";
import type { PlanningData } from "../../src/lib/domain/planning";
import {
  defaultMethods,
  methodValuesSchema,
  methodInput,
} from "../../src/lib/domain/methods";
import {
  reviewStatus,
  type CapabilityView,
} from "../../src/lib/domain/capabilities";
test("default planning uses federal fiscal years and rolls forward on October 1", () => {
  const planning = { rows: [] } as unknown as PlanningData;
  for (const [date, year, quarter] of [
    ["2026-09-30", 2026, 4],
    ["2026-10-01", 2027, 1],
    ["2026-12-06", 2027, 1],
    ["2027-01-01", 2027, 2],
    ["2027-09-30", 2027, 4],
    ["2027-10-01", 2028, 1],
  ] as const) {
    const plan = buildImprovementPlan(planning, null, defaultMethods, date);
    assert.equal(plan.firstFy, year, date);
    assert.equal(plan.currentQ, year * 4 + quarter - 1, date);
  }
  const period = fiscalYearPeriod(
    defaultMethods.values.planStartYear,
    defaultMethods.values.fiscalStartMonth,
  );
  assert.equal(period.label, "FY2027");
  assert.equal(period.start, "2026-10-01");
  assert.equal(period.end, "2027-09-30");
});
test("versioned method defaults preserve baseline and reject inconsistent thresholds/cadence", () => {
  assert.equal(
    methodValuesSchema.safeParse(defaultMethods.values).success,
    true,
  );
  for (const patch of [
    { reviewDueMonths: 12 },
    { readinessPartial: 3 },
    { coverageThreshold: 0 },
    { currency: "dollars" },
  ])
    assert.equal(
      methodValuesSchema.safeParse({ ...defaultMethods.values, ...patch })
        .success,
      false,
    );
  assert.equal(
    methodInput.safeParse({
      values: defaultMethods.values,
      basis: "estimate",
      effectiveDate: "2026-02-30",
      provisional: true,
      revision: "x",
    }).success,
    false,
  );
});
test("review calculations consume supplied method values", () => {
  const methods = {
    ...defaultMethods,
    values: {
      ...defaultMethods.values,
      reviewDueMonths: 1,
      reviewOverdueMonths: 2,
      readinessDefended: 4,
    },
  };
  const capability = {
    id: "a",
    applicable: true,
    currentLevel: 3,
    assessedAt: "2026-01-01T00:00:00Z",
    methods,
  } as CapabilityView;
  assert.equal(
    reviewStatus(capability, new Date("2026-03-01T00:00:00Z")),
    "overdue",
  );
});
