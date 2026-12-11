import test from "node:test";
import assert from "node:assert/strict";
import {
  effectiveEffortDates,
  effortInYear,
  teamCapacity,
} from "../../src/lib/domain/team-capacity";
import type {
  BauView,
  PositionView,
  TeamEffortView,
} from "../../src/lib/domain/workforce";

const position = (p: Partial<PositionView>): PositionView => ({
  id: "p",
  title: "Analyst",
  pillarId: null,
  status: "vacant",
  fte: 1,
  annualCost: null,
  currency: "USD",
  startYear: null,
  justification: null,
  teamId: "t",
  productiveHours: null,
  revision: "r",
  ...p,
});
const bau = (positionId: string, hoursPerYear: number): BauView => ({
  id: `${positionId}-${hoursPerYear}`,
  positionId,
  title: "Run",
  hoursPerYear,
  notes: "",
  active: true,
  revision: "r",
});
const effort = (e: Partial<TeamEffortView>): TeamEffortView => ({
  initiativeId: "i",
  initiativeTitle: "Initiative",
  initiativeStatus: "planned",
  teamId: "t",
  hours: 1000,
  startDate: "2027-01-01",
  endDate: "2027-12-31",
  notes: "",
  ...e,
});

test("only Filled positions provide capacity; eliminated positions drop out", () => {
  const r = teamCapacity(
    { id: "t" },
    {
      positions: [
        position({ id: "a", status: "filled" }),
        position({ id: "b", status: "proposed", fte: 0.5 }),
        position({ id: "c", status: "filled", teamId: "other" }),
        position({ id: "d", status: "eliminated" }),
      ],
      bauWork: [bau("a", 900), bau("b", 400)],
      efforts: [],
      defaultProductiveHours: 1500,
    },
    2027,
  );
  assert.equal(r.capacityHours, 1500);
  assert.equal(r.vacantHours, 750);
  assert.equal(r.bauHours, 1300);
  assert.equal(r.availableHours, 200);
  assert.equal(r.filledRoles, 1);
  assert.equal(r.openRoles, 1);
});

test("BAU above capacity gives negative availability and FTE needed", () => {
  const r = teamCapacity(
    { id: "t" },
    {
      positions: [
        position({ id: "a", status: "filled", productiveHours: 1000 }),
      ],
      bauWork: [bau("a", 1200)],
      efforts: [effort({ hours: 300 })],
      defaultProductiveHours: 1500,
    },
    2027,
  );
  assert.equal(r.bauPct, 1.2);
  assert.equal(r.availableHours, -200);
  assert.ok(Math.abs(r.remainingHours - -500) < 1e-9);
  assert.ok(Math.abs(r.fteNeeded! - 500 / 1500) < 1e-9);
});

test("effort spanning two years is pro-rated by days", () => {
  const e = { hours: 730, startDate: "2027-01-01", endDate: "2028-12-30" };
  const a = effortInYear(e, 2027)!,
    b = effortInYear(e, 2028)!;
  assert.ok(Math.abs(a + b - 730) < 1e-9);
  assert.ok(Math.abs(a - 365) < 1e-9);
  assert.equal(effortInYear(e, 2029), 0);
});

test("undated effort is unscheduled; closed initiatives are ignored", () => {
  const r = teamCapacity(
    { id: "t" },
    {
      positions: [position({ id: "a", status: "filled" })],
      bauWork: [],
      efforts: [
        effort({ startDate: null, endDate: null, hours: 200 }),
        effort({ initiativeId: "done", initiativeStatus: "completed" }),
      ],
      defaultProductiveHours: 1500,
    },
    2027,
  );
  assert.equal(r.initiativeHours, 0);
  assert.equal(r.unscheduledHours, 200);
  assert.equal(r.efforts.length, 1);
  assert.equal(r.fteNeeded, 0);
});

test("blank effort dates inherit the initiative's dates", () => {
  assert.deepEqual(
    effectiveEffortDates(
      { startDate: null, endDate: "2027-06-30" },
      { startDate: "2027-01-01", endDate: "2027-12-31" },
    ),
    { startDate: "2027-01-01", endDate: "2027-06-30" },
  );
});

test("a filled position with unknown productive hours does not manufacture capacity or a staffing recommendation", () => {
  const r = teamCapacity(
    { id: "t" },
    {
      positions: [
        {
          id: "p",
          revision: "r",
          title: "Architect",
          status: "filled",
          fte: 1,
          pillarId: null,
          teamId: "t",
          annualCost: null,
          currency: "USD",
          startYear: null,
          justification: null,
        },
      ],
      bauWork: [],
      efforts: [],
      defaultProductiveHours: null,
    },
    2027,
  );
  assert.equal(r.missingCapacity, 1);
  assert.equal(r.roles[0].capacityKnown, false);
  assert.equal(r.fteNeeded, null);
});

test("team BAU allowance tops up other BAU to the requested share", async () => {
  const { teamBauAllowance } =
    await import("../../src/lib/domain/team-capacity");
  // 3,000 h capacity, 200 h position BAU plus a 400 h allowance today.
  const cap = { capacityHours: 3000, bauHours: 600 };
  assert.equal(teamBauAllowance(cap, 400, 0.25), 550);
  assert.equal(teamBauAllowance(cap, 0, 0.25), 150);
  // Other BAU already exceeds the share: no allowance.
  assert.equal(teamBauAllowance(cap, 400, 0.05), 0);
  assert.equal(teamBauAllowance({ capacityHours: 0, bauHours: 0 }, 0, 0.3), 0);
});
