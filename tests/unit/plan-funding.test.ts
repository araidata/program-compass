import test from "node:test";
import assert from "node:assert/strict";
import { fundingCoverage } from "../../src/lib/domain/plan-funding";
import type { BudgetsData } from "../../src/lib/domain/budgets";
test("a calendar-year budget cannot silently appear as missing fiscal-year coverage", () => {
  const budgets: BudgetsData = {
    policy: "annual-budget-v1-fixed-fiscal",
    accounts: [],
    lines: [],
    plans: [
      {
        id: "b",
        label: "FY2027",
        periodStart: "2027-01-01",
        periodEnd: "2027-12-31",
        currency: "USD",
        status: "Submitted",
        revision: "r",
      },
    ],
  };
  const r = fundingCoverage(budgets, "2026-10-01", "2027-09-30", [
    {
      identity: "i",
      expenditureId: "initiative:i",
      component: "resource-once",
      currency: "USD",
      amount: "100.00",
    },
  ]);
  assert.equal(r.result.get("i")!.covered, "0.00");
  assert.match(r.notices.join(" "), /FY2027.*2027-01-01.*2027-12-31/);
  assert.match(r.notices.join(" "), /reconcil/i);
});
