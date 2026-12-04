import test from "node:test";
import assert from "node:assert/strict";
import {
  costStart,
  headcount,
  headcountProjection,
  isAuthorized,
  personnelCosts,
  positionStatuses,
  projectionFor,
  providesCapacity,
  statusFields,
  type StatusInput,
} from "../../src/lib/domain/position-status";
import { teamCapacity } from "../../src/lib/domain/team-capacity";
import { costLines, type Scenario } from "../../src/lib/domain/finance";
import { defaultMethods } from "../../src/lib/domain/methods";
import type {
  PositionView,
  WorkforceData,
} from "../../src/lib/domain/workforce";
import type { PlanningData } from "../../src/lib/domain/planning";

const asOf = "2026-12-04";
const horizon = "2027-01-01";

const position = (p: Partial<PositionView>): PositionView => ({
  id: p.status ?? "p",
  title: p.status ?? "Analyst",
  pillarId: null,
  status: "filled",
  fte: 1,
  annualCost: 100000,
  currency: "USD",
  startYear: null,
  justification: null,
  teamId: "t",
  productiveHours: null,
  revision: "r",
  ...p,
});

/** One position per status, each with the planning fields its status uses. */
const all: PositionView[] = [
  position({ status: "filled" }),
  position({ status: "vacant", anticipatedFillDate: "2027-03-01" }),
  position({
    status: "approved_future",
    effectiveDate: "2028-07-01",
    anticipatedFillDate: "2028-09-01",
  }),
  position({ status: "proposed", startYear: 2029 }),
  position({ status: "conditional", startYear: 2030, triggerCondition: "X" }),
  position({ status: "eliminated", effectiveDate: "2028-01-01" }),
];
const by = (s: StatusInput["status"]) => all.find((p) => p.status === s)!;

test("the dropdown offers exactly the six statuses in the specified order", () => {
  assert.deepEqual(positionStatuses, [
    "filled",
    "vacant",
    "approved_future",
    "proposed",
    "conditional",
    "eliminated",
  ]);
});

test("each status shows only its own planning fields", () => {
  assert.deepEqual(statusFields.filled, []);
  assert.deepEqual(statusFields.vacant, ["anticipatedFillDate"]);
  assert.deepEqual(statusFields.approved_future, [
    "effectiveDate",
    "anticipatedFillDate",
  ]);
  assert.deepEqual(statusFields.proposed, ["startYear", "justification"]);
  assert.deepEqual(statusFields.conditional, ["startYear", "triggerCondition"]);
  assert.deepEqual(statusFields.eliminated, ["effectiveDate"]);
});

test("current authorized headcount follows the status table", () => {
  assert.equal(isAuthorized(by("filled"), asOf), true);
  assert.equal(isAuthorized(by("vacant"), asOf), true);
  // Approved – Future counts only once its effective date arrives.
  assert.equal(isAuthorized(by("approved_future"), asOf), false);
  assert.equal(isAuthorized(by("approved_future"), "2028-07-01"), true);
  assert.equal(
    isAuthorized({ status: "approved_future", effectiveDate: null }, asOf),
    false,
  );
  assert.equal(isAuthorized(by("proposed"), asOf), false);
  assert.equal(isAuthorized(by("conditional"), asOf), false);
  assert.equal(isAuthorized(by("eliminated"), asOf), false);
});

test("only Filled supplies current resource capacity", () => {
  assert.deepEqual(
    all.filter(providesCapacity).map((p) => p.status),
    ["filled"],
  );
});

test("future planning: authorized, projected, conditional or excluded by year", () => {
  const year = (s: StatusInput["status"], y: number) => projectionFor(by(s), y);
  assert.equal(year("filled", 2031), "authorized");
  assert.equal(year("vacant", 2031), "authorized");
  assert.equal(year("approved_future", 2027), null);
  assert.equal(year("approved_future", 2028), "authorized");
  assert.equal(year("proposed", 2028), null);
  assert.equal(year("proposed", 2029), "projected");
  assert.equal(year("conditional", 2029), null);
  assert.equal(year("conditional", 2030), "conditional");
  assert.equal(year("eliminated", 2027), "authorized");
  assert.equal(year("eliminated", 2028), null);
  // Without a target year a proposal cannot be placed in any year.
  assert.equal(
    projectionFor({ status: "proposed", startYear: null }, 2030),
    null,
  );
});

test("headcount and projection never let planned positions inflate current FTE", () => {
  const h = headcount(all, asOf);
  assert.equal(h.authorizedFte, 2);
  assert.equal(h.filledFte, 1);
  assert.equal(h.vacantFte, 1);
  assert.equal(h.futureFte, 1);
  assert.equal(h.proposedFte, 1);
  assert.equal(h.conditionalFte, 1);
  assert.deepEqual(headcountProjection(all, [2027, 2028, 2029, 2030]), [
    { year: 2027, authorized: 3, projected: 0, conditional: 0 },
    { year: 2028, authorized: 3, projected: 0, conditional: 0 },
    { year: 2029, authorized: 3, projected: 1, conditional: 0 },
    { year: 2030, authorized: 3, projected: 1, conditional: 1 },
  ]);
});

test("personnel cost separates authorized budget, occupied cost and projections", () => {
  const c = personnelCosts(
    [...all, position({ status: "filled", annualCost: null })],
    asOf,
  );
  assert.equal(c.authorized, 200000);
  assert.equal(c.occupied, 100000);
  assert.equal(c.vacant, 100000);
  assert.equal(c.projected, 200000);
  assert.equal(c.conditional, 100000);
  assert.equal(c.unknown.authorized, 1);
  assert.equal(c.unknown.occupied, 1);
});

test("team capacity counts filled hours only and drops eliminated roles", () => {
  const r = teamCapacity(
    { id: "t" },
    { positions: all, bauWork: [], efforts: [], defaultProductiveHours: 1500 },
    2027,
  );
  assert.equal(r.capacityHours, 1500);
  assert.equal(r.filledRoles, 1);
  assert.equal(r.roles.length, 5);
  assert.equal(r.vacantHours, 4 * 1500);
});

test("five-year plan cost lines start and end by status", () => {
  assert.equal(costStart(by("filled"), horizon), horizon);
  assert.equal(costStart(by("vacant"), horizon), horizon);
  assert.equal(costStart(by("approved_future"), horizon), "2028-07-01");
  assert.equal(costStart(by("proposed"), horizon), "2029-01-01");
  assert.equal(costStart(by("conditional"), horizon), "2030-01-01");
  assert.equal(costStart(by("eliminated"), horizon), horizon);
  assert.equal(
    costStart({ status: "eliminated", effectiveDate: "2026-06-30" }, horizon),
    null,
  );

  const scenario: Scenario = {
    title: "Plan",
    kind: "existing-funding",
    source: "Synthetic",
    methodVersionId: defaultMethods.id,
    startYear: 2027,
    fiscalStartMonth: 1,
    currency: "USD",
    active: true,
  };
  const planning: PlanningData = {
    rows: [],
    options: {
      people: [],
      positions: [],
      functions: [],
      capabilities: [],
      requirements: [],
      objectives: [],
    },
  };
  const workforce: WorkforceData = {
    people: [],
    positions: all,
    ownership: [],
    pillars: [],
  };
  const lines = costLines(
    { methods: [defaultMethods], rows: [] },
    planning,
    workforce,
    scenario,
  ).filter((l) => l.positionId);
  const line = (s: string) => lines.find((l) => l.positionId === s)!;
  assert.equal(line("filled").baseline, true);
  assert.equal(line("vacant").baseline, true);
  // Approved positions are authorized: included by default from the effective date.
  assert.equal(line("approved_future").baseline, true);
  assert.equal(line("approved_future").startDate, "2028-07-01");
  assert.equal(line("proposed").baseline, false);
  assert.equal(line("eliminated").endDate, "2028-01-01");

  // A reported baseline replaces current authorized lines, not later approved growth.
  const reported = costLines(
    { methods: [defaultMethods], rows: [] },
    planning,
    workforce,
    { ...scenario, baselineAnnualCost: "500000.00" },
  );
  const kept = reported.filter((l) => l.positionId).map((l) => l.positionId);
  assert.ok(kept.includes("approved_future"));
  assert.ok(!kept.includes("filled") && !kept.includes("vacant"));
  assert.ok(kept.includes("proposed"));
});
