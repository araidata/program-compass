import { test } from "node:test";
import assert from "node:assert/strict";
import { blankLine } from "../../src/lib/domain/budget-planner";
import type { BudgetLine, BudgetPlan } from "../../src/lib/domain/budgets";
import {
  fromCents,
  lineFunding,
  lineUse,
  movable,
  spendInput,
  spendingTotals,
  toCents,
  transferInput,
  yearElapsed,
  type BudgetSpend,
  type BudgetTransfer,
  type SpendingData,
} from "../../src/lib/domain/budget-spending";

const plan: BudgetPlan = {
  id: "fy27",
  label: "FY2027",
  periodStart: "2026-10-01",
  periodEnd: "2027-09-30",
  currency: "USD",
  status: "Draft",
  revision: "2026-12-01T00:00:00.000Z",
};
const line = (
  id: string,
  worksheet: BudgetLine["worksheet"],
  requested: string | null,
  approved: string | null = null,
) => ({
  ...blankLine(plan.id, worksheet, "acct", id, 0),
  requested,
  approved,
});
const lines = [
  line("sw1", "Software and SaaS", "1000.00"),
  line("sw2", "Software and SaaS", "500.10", "400.05"),
  line("tr1", "Training", "300.00"),
  line("other", "Training", "999.00"),
].map((l, i) => (i === 3 ? { ...l, planId: "fy26" } : l));
const spend = (
  id: string,
  worksheet: BudgetSpend["worksheet"],
  amount: string,
  status: BudgetSpend["status"] = "Spent",
  lineId: string | null = null,
): BudgetSpend => ({
  id,
  planId: plan.id,
  worksheet,
  lineId,
  spentOn: "2026-11-01",
  description: id,
  vendor: "",
  reference: "",
  amount,
  status,
  revision: "r",
});
const move = (
  id: string,
  from: BudgetTransfer["fromWorksheet"],
  to: BudgetTransfer["toWorksheet"],
  amount: string,
): BudgetTransfer => ({
  id,
  planId: plan.id,
  fromWorksheet: from,
  toWorksheet: to,
  amount,
  movedOn: "2026-11-02",
  reason: "test",
  revision: "r",
});

test("cents conversion is exact for money strings", () => {
  assert.equal(toCents("0.1"), 10);
  assert.equal(toCents("1234567.89"), 123456789);
  assert.equal(toCents("19.99"), 1999);
  assert.equal(toCents(null), 0);
  assert.equal(fromCents(123456789), "1234567.89");
  assert.equal(fromCents(5), "0.05");
  assert.equal(fromCents(-250), "-2.50");
});

test("a line's funding is its latest approved figure, else the request", () => {
  assert.equal(lineFunding(lines[0]), 100000);
  assert.equal(lineFunding(lines[1]), 40005);
  assert.equal(
    lineFunding({
      requested: "1.00",
      approved: "2.00",
      revisedApproved: "3.00",
    }),
    300,
  );
  assert.equal(
    lineFunding({ requested: null, approved: null, revisedApproved: null }),
    0,
  );
});

test("categories hold funding; spending and moves adjust what is available", () => {
  const data: SpendingData = {
    spends: [
      spend("a", "Software and SaaS", "1200.00", "Spent", "sw1"),
      spend("b", "Software and SaaS", "150.00", "Committed"),
      spend("c", "Training", "50.00"),
      { ...spend("elsewhere", "Training", "999.00"), planId: "fy26" },
    ],
    transfers: [move("m", "Software and SaaS", "Training", "25.00")],
  };
  const { categories, total } = spendingTotals(plan.id, lines, data);
  const sw = categories["Software and SaaS"];
  assert.deepEqual(sw, {
    budget: 140005,
    moved: -2500,
    savings: 0,
    funding: 137505,
    spent: 120000,
    committed: 15000,
    available: 2505,
  });
  assert.deepEqual(categories.Training, {
    budget: 30000,
    moved: 2500,
    savings: 0,
    funding: 32500,
    spent: 5000,
    committed: 0,
    available: 27500,
  });
  // Moves never change the year's total.
  assert.equal(total.moved, 0);
  assert.equal(total.funding, total.budget);
  assert.equal(total.budget, 170005);
  assert.equal(total.available, total.funding - total.spent - total.committed);
  // A line is a plan, not a limit: spending past it only lowers the category.
  assert.deepEqual(lineUse("sw1", data.spends), {
    spent: 120000,
    committed: 0,
    count: 1,
  });
});

test("overspending a category is recorded and shows as negative available", () => {
  const { categories, total } = spendingTotals(plan.id, lines, {
    spends: [spend("x", "Training", "400.00")],
    transfers: [],
  });
  assert.equal(categories.Training.available, -10000);
  assert.equal(total.available, total.funding - 40000);
});

test("only uncommitted funding can be moved out of a category", () => {
  const data: SpendingData = {
    spends: [spend("a", "Training", "250.00")],
    transfers: [move("m", "Training", "Hardware", "20.00")],
  };
  assert.equal(movable(plan.id, lines, data, "Training"), 3000);
  // Editing a move ignores its own amount.
  assert.equal(movable(plan.id, lines, data, "Training", "m"), 5000);
  // An overspent category has nothing to move.
  assert.equal(
    movable(
      plan.id,
      lines,
      { ...data, spends: [spend("b", "Training", "900.00")] },
      "Training",
    ),
    0,
  );
});

test("inputs require a positive amount, a description and two categories", () => {
  const base = {
    planId: plan.id,
    worksheet: "Hardware",
    lineId: null,
    spentOn: "2026-11-01",
    description: "Laptop",
    vendor: "",
    reference: "",
    amount: "1250.50",
    status: "Spent",
  };
  assert.ok(spendInput.safeParse(base).success);
  assert.ok(!spendInput.safeParse({ ...base, amount: "0" }).success);
  assert.ok(!spendInput.safeParse({ ...base, amount: "-5" }).success);
  assert.ok(!spendInput.safeParse({ ...base, amount: "1.234" }).success);
  assert.ok(!spendInput.safeParse({ ...base, description: " " }).success);
  assert.ok(!spendInput.safeParse({ ...base, status: "Paid" }).success);
  const moveBase = {
    planId: plan.id,
    fromWorksheet: "Training",
    toWorksheet: "Travel",
    amount: "10",
    movedOn: "2026-11-01",
    reason: "Cover travel",
  };
  assert.ok(transferInput.safeParse(moveBase).success);
  assert.ok(
    !transferInput.safeParse({ ...moveBase, toWorksheet: "Training" }).success,
  );
  assert.ok(!transferInput.safeParse({ ...moveBase, reason: "" }).success);
});

test("year elapsed runs from the first to the last day of the fiscal year", () => {
  assert.equal(yearElapsed(plan, "2026-09-30"), 0);
  assert.equal(yearElapsed(plan, "2027-09-30"), 1);
  assert.equal(yearElapsed(plan, "2028-01-01"), 1);
  assert.ok(Math.abs(yearElapsed(plan, "2027-03-31") - 182 / 365) < 1e-9);
});
