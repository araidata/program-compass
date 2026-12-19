import test from "node:test";
import assert from "node:assert/strict";
import {
  drawSavings,
  renewalBalance,
  renewalSavings,
  type SavingsAllocation,
} from "../../src/lib/domain/renewal-savings";
import { spendingTotals } from "../../src/lib/domain/budget-spending";
import { renewalFixture } from "../fixtures/renewal";
import type { RenewalCycle } from "../../src/lib/domain/renewals";

const fy = {
  periodStart: "2026-10-01",
  periodEnd: "2027-09-30",
  periodLabel: "FY2027",
};
const make = (id: string, patch: Partial<RenewalCycle>): RenewalCycle => ({
  ...renewalFixture,
  ...fy,
  id,
  budgetedCost: null,
  currentAnnualCost: "1000.00",
  estimatedCost: null,
  quotedCost: null,
  confirmedCost: null,
  confirmedOn: null,
  renewalStatus: "NOT_STARTED",
  ...patch,
});
const renewed = (id: string, budget: string, invoiced: string, on: string) =>
  make(id, {
    vendor: id,
    budgetedCost: budget,
    confirmedCost: invoiced,
    confirmedOn: on,
    renewalStatus: "RENEWED",
  });

test("balance is budgeted minus invoiced, locked only once renewed", () => {
  assert.equal(renewalBalance(make("a", {}), "2026-12-01"), null);
  assert.deepEqual(
    renewalBalance(make("a", { budgetedCost: "1200.00" }), "2026-12-01"),
    { cents: 20000, locked: false, dropped: false },
  );
  assert.deepEqual(
    renewalBalance(
      renewed("a", "12000.00", "11500.00", "2026-12-02"),
      "2026-12-05",
    ),
    {
      cents: 50000,
      locked: true,
      dropped: false,
    },
  );
});

test("a year's savings net over-budget renewals, and assignments draw oldest first", () => {
  const cycles = [
    renewed("Planet", "65000.00", "60000.00", "2026-12-10"),
    renewed("Metrics", "12000.00", "11500.00", "2026-12-02"),
    renewed("Birch", "125000.00", "126000.00", "2026-12-12"),
    make("Open", { budgetedCost: "2000.00" }),
    {
      ...renewed("Other year", "9000.00", "1000.00", "2026-01-01"),
      periodEnd: "2026-09-30",
    },
  ];
  const s = renewalSavings(cycles, [], 2027, "2026-12-15");
  assert.equal(s.freed, 550000);
  assert.equal(s.over, -100000);
  assert.equal(s.available, 450000);
  assert.equal(s.projected, 100000);
  const sources = drawSavings(s, 100000);
  assert.deepEqual(
    sources.map((x) => [x.vendor, x.amount]),
    [
      ["Metrics", "500.00"],
      ["Planet", "500.00"],
    ],
  );
  const used: SavingsAllocation = {
    id: "u",
    planId: "p",
    toWorksheet: "Software and SaaS",
    amount: "1000.00",
    movedOn: "2026-12-15",
    reason: "Tools",
    sources,
    revision: "",
  };
  const after = renewalSavings(cycles, [used], 2027, "2026-12-15");
  assert.equal(after.available, 350000);
  assert.deepEqual(
    drawSavings(after, 10000).map((x) => [x.vendor, x.amount]),
    [["Planet", "100.00"]],
  );
  assert.throws(() => drawSavings(after, 350001), /Only \$3,500\.00/);
  // Spending counts assigned savings as added funding for the category.
  const totals = spendingTotals("p", [], {
    spends: [],
    transfers: [],
    savings: [used],
  });
  assert.equal(totals.categories["Software and SaaS"].savings, 100000);
  assert.equal(totals.categories["Software and SaaS"].available, 100000);
});

test("a renewal that is not renewed frees its whole budget", () => {
  const retired = make("Dropped", {
    vendor: "Dropped",
    budgetedCost: "3000.00",
    estimatedCost: "2800.00",
    renewalStatus: "RETIRED",
  });
  assert.deepEqual(renewalBalance(retired, "2026-12-15"), {
    cents: 300000,
    locked: true,
    dropped: true,
  });
  const s = renewalSavings([retired], [], 2027, "2026-12-15");
  assert.equal(s.freed, 300000);
  assert.equal(s.projected, 0);
  assert.equal(s.available, 300000);
});
