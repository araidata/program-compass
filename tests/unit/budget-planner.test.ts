import { test } from "node:test";
import assert from "node:assert/strict";
import {
  blankLine,
  carryLine,
  currentPlan,
  parseCell,
  parseNumber,
  priorLines,
  readCell,
  sectionColumns,
  writeCell,
  type Section,
} from "../../src/lib/domain/budget-planner";
import {
  budgetLineInput,
  type BudgetLine,
  type BudgetPlan,
} from "../../src/lib/domain/budgets";

const line = (section: Section, id = "line") =>
  blankLine("plan", section, "account", id, 0);
const set = (l: BudgetLine, values: Record<string, string | number | null>) =>
  Object.entries(values).reduce((a, [k, v]) => writeCell(a, k, v)!, l);
const valid = (l: BudgetLine) => {
  const { id, revision, expenditureId, attribution, ...values } = l;
  void [id, revision, expenditureId, attribution];
  return budgetLineInput.safeParse(values).success;
};

test("typed numbers accept currency, math and shorthand, and refuse anything else", () => {
  assert.equal(parseNumber("$1,200.50"), 1200.5);
  assert.equal(parseNumber("12*4.5k"), 54000);
  assert.equal(parseNumber("=(100+50)/2"), 75);
  assert.equal(parseNumber(""), null);
  for (const bad of ["abc", "1+", "(2", "5/0", "-4", "1.2.3"])
    assert.equal(parseNumber(bad), undefined, bad);
  assert.equal(parseCell("money", "1250.25"), 125025);
  assert.equal(parseCell("count", ""), 0);
});
test("every section's blank row and edited cells stay valid to save", () => {
  for (const section of Object.keys(sectionColumns) as Section[]) {
    let l = line(section);
    assert.ok(valid(l), section);
    for (const c of sectionColumns[section]) {
      if (c.kind === "account") continue;
      const value =
        c.kind === "count"
          ? 2
          : c.kind === "money"
            ? 5000
            : c.kind === "choice"
              ? "New"
              : "Text";
      l = writeCell(l, c.key, value)!;
      assert.equal(readCell(l, c.key), value, `${section} ${c.key}`);
    }
    assert.ok(valid(l), section);
  }
});
test("a trip totals from the costs entered and a name cannot be blanked", () => {
  const trip = set(line("Travel"), {
    name: "Summit",
    "d.attendees": 2,
    "d.hotelCents": 50000,
  });
  assert.equal(trip.requested, "1000.00");
  assert.equal(trip.details.airfareCents, 0);
  assert.equal(writeCell(trip, "name", " "), null);
});
test("next-year copies raise costs to whole dollars, drop links and keep their history", () => {
  const source = {
    ...set(line("Training"), {
      name: "Course",
      "d.quantity": 3,
      "d.costCents": 125025,
    }),
    technologyId: "tech",
    approved: "5.00",
  };
  const copy = carryLine(source, "next", "copy", 10);
  assert.equal(copy.details.costCents, 137500);
  assert.equal(copy.requested, "4125.00");
  assert.equal(copy.technologyId, null);
  assert.equal(copy.approved, null);
  assert.equal(copy.expenditureId, "budget:copy");
  assert.equal(
    carryLine(copy, "later", "third", 0).attribution.carriedFrom,
    "line",
  );
  const renamed = writeCell(copy, "name", "Renamed course")!;
  assert.equal(priorLines([renamed], [source]).get("copy"), source);
});
test("retyped items match last year by name within their section, one to one", () => {
  const was = set(line("Training", "a"), { name: "Course" });
  const now = set(line("Training", "b"), { name: "course" });
  const twin = set(line("Training", "c"), { name: "Course" });
  const other = set(line("Conferences", "d"), { name: "Course" });
  const matched = priorLines([now, twin, other], [was]);
  assert.deepEqual([...matched.keys()], ["b"]);
});
test("the page opens on the fiscal year containing today", () => {
  const plan = (fy: number) =>
    ({
      id: `FY${fy}`,
      label: `FY${fy}`,
      periodStart: `${fy - 1}-10-01`,
      periodEnd: `${fy}-09-30`,
    }) as BudgetPlan;
  const plans = [plan(2026), plan(2027), plan(2028)];
  assert.equal(currentPlan(plans, "2026-12-11")?.id, "FY2027");
  assert.equal(currentPlan(plans, "2026-09-30")?.id, "FY2026");
  assert.equal(currentPlan([plan(2026)], "2026-12-11")?.id, "FY2026");
  assert.equal(currentPlan([plan(2028)], "2026-12-11")?.id, "FY2028");
});
