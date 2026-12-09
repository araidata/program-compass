import test from "node:test";
import assert from "node:assert/strict";
import {
  capacityShortfalls,
  columnTotal,
  enterpriseCapacity,
  horizonMonths,
  loadOf,
  scheduleCapacity,
  spreadAcrossMonths,
} from "../../src/lib/domain/capacity-strip";
import type { ImprovementInput } from "../../src/lib/domain/improvements";

const improvement = (
  over: Partial<ImprovementInput> & { id: string },
): ImprovementInput => ({
  title: over.id,
  status: "planned",
  priority: null,
  teamId: "soc",
  effortHours: 1200,
  oneTimeCost: null,
  recurringCost: null,
  recurringHoursPerMonth: null,
  targetPeriod: null,
  startDate: null,
  endDate: null,
  dependencyIds: [],
  technologyIds: [],
  capabilityIds: [],
  issueIds: [],
  ...over,
});
const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

test("horizon months follow the timeline's first month", () => {
  const months = horizonMonths(2027, 7, 3);
  assert.deepEqual(months, ["2027-07-01", "2027-08-01", "2027-09-01"]);
});

test("hours spread by day and never leak outside the bar", () => {
  const months = horizonMonths(2027, 1, 24);
  const series = spreadAcrossMonths(365, "2027-01-01", "2027-12-31", months);
  assert.equal(Math.round(series[0]), 31);
  assert.equal(Math.round(series[1]), 28);
  assert.equal(Math.round(series.reduce((s, v) => s + v, 0)), 365);
  assert.equal(series[12], 0);
  // A bar that extends beyond the window only counts its visible months.
  const tail = spreadAcrossMonths(731, "2028-01-01", "2029-12-31", months);
  assert.equal(Math.round(tail.reduce((s, v) => s + v, 0)), 366);
});

test("column totals sum their months and stay unknown when any month is", () => {
  const months = horizonMonths(2027, 1, 24);
  const series = months.map((_, i) => (i === 14 ? null : 10));
  assert.equal(
    columnTotal(series, months, at("2027-01-01"), at("2028-01-01")),
    120,
  );
  assert.equal(
    columnTotal(series, months, at("2028-01-01"), at("2029-01-01")),
    null,
  );
  assert.equal(
    columnTotal(series, months, at("2027-04-01"), at("2027-07-01")),
    30,
  );
});

test("load bands carry a number, not colour alone", () => {
  assert.deepEqual(loadOf(0, 100), { pct: 0, load: "idle" });
  assert.equal(loadOf(50, 100).load, "light");
  assert.equal(loadOf(95, 100).load, "steady");
  assert.equal(loadOf(110, 100).load, "full");
  assert.equal(loadOf(130, 100).load, "over");
  assert.equal(loadOf(10, null).load, "unknown");
  assert.equal(loadOf(10, 0).load, "over");
});

test("enterprise capacity places hours on bar dates against yearly free hours", () => {
  const dated = improvement({
    id: "a",
    startDate: "2027-01-01",
    endDate: "2027-12-31",
    teamEfforts: [
      { teamId: "soc", hours: 1200 },
      { teamId: "iam", hours: 600 },
    ],
  });
  const undated = improvement({ id: "b", effortHours: 300 });
  const done = improvement({
    id: "c",
    status: "completed",
    startDate: "2027-01-01",
    endDate: "2027-06-30",
  });
  const improvements = [dated, undated, done];
  const view = enterpriseCapacity({
    items: improvements.map((i) => ({
      id: i.id,
      title: i.title,
      start: i.startDate,
      end: i.endDate,
      improvement: i,
    })),
    improvements,
    plan: {
      fiscalStartMonth: 1,
      firstFy: 2027,
      defaultHoursPerFte: 1500,
      forecasts: {},
      teams: [
        { id: "soc", name: "Security Ops · SOC", availableHours: 1000 },
        { id: "iam", name: "IAM", availableHours: null },
      ] as never,
    },
    startYear: 2027,
  });
  const soc = view.lanes.find((l) => l.id === "soc")!;
  const year = (s: (number | null)[]) =>
    columnTotal(s, view.months, at("2027-01-01"), at("2028-01-01"));
  assert.equal(soc.name, "SOC");
  assert.equal(Math.round(year(soc.planned)!), 1200);
  assert.equal(Math.round(year(soc.available)!), 1000);
  assert.equal(soc.undatedHours, 300);
  assert.deepEqual(
    soc.work.map((w) => w.id),
    ["a"],
  );
  const iam = view.lanes.find((l) => l.id === "iam")!;
  assert.equal(Math.round(year(iam.planned)!), 600);
  assert.equal(year(iam.available), null);
});

test("scenario capacity groups positions by team from the schedule", () => {
  const months = horizonMonths(2027, 1, 2);
  const month = (
    productive: number,
    operational: number,
    allocated: number,
  ) => ({
    productive,
    operational,
    allocated,
    remaining: productive - operational - allocated,
    fte: 1,
  });
  const view = scheduleCapacity(
    {
      months,
      defaultProductiveHours: 1500,
      resources: [
        {
          id: "p1",
          title: "SOC Analyst",
          teamId: "soc",
          status: "filled",
          productiveHours: 1500,
          availableFrom: null,
          availableThrough: null,
          uncertainty: null,
          months: [month(125, 25, 100), month(125, 25, 0)],
        },
        {
          id: "p2",
          title: "SOC Lead",
          teamId: "soc",
          status: "filled",
          productiveHours: 1500,
          availableFrom: null,
          availableThrough: null,
          uncertainty: null,
          months: [month(125, 75, 50), month(125, 75, 50)],
        },
      ],
      improvements: [
        {
          id: "x",
          title: "Playbooks",
          allocations: [
            { positionId: "p1", month: 0, hours: 100 },
            { positionId: "p2", month: 0, hours: 50 },
            { positionId: "p2", month: 1, hours: 50 },
          ],
        },
      ] as never,
    },
    (id) => (id === "soc" ? "SOC" : "Other"),
  );
  assert.equal(view.lanes.length, 1);
  const soc = view.lanes[0];
  assert.deepEqual(soc.available, [150, 150]);
  assert.deepEqual(soc.planned, [150, 50]);
  assert.deepEqual(soc.work[0].hours, [150, 50]);
  assert.equal(soc.positions.length, 2);
});

test("enterprise detail lists the filled positions behind free hours", () => {
  const view = enterpriseCapacity({
    items: [],
    improvements: [],
    plan: {
      fiscalStartMonth: 1,
      firstFy: 2027,
      defaultHoursPerFte: 1500,
      forecasts: {},
      teams: [{ id: "soc", name: "SOC", availableHours: 1500 }] as never,
    },
    workforce: {
      defaultProductiveHours: 1500,
      bauWork: [],
      positions: [
        {
          id: "p1",
          title: "Analyst",
          status: "filled",
          fte: 1,
          teamId: "soc",
          pillarId: null,
          productiveHours: 1500,
        },
        {
          id: "p2",
          title: "Open role",
          status: "vacant",
          fte: 1,
          teamId: "soc",
          pillarId: null,
          productiveHours: 1500,
        },
      ] as never,
    },
    startYear: 2027,
  });
  const soc = view.lanes[0];
  assert.deepEqual(
    soc.positions.map((p) => p.title),
    ["Analyst"],
  );
  assert.equal(soc.positions[0].planned, null);
  assert.equal(
    Math.round(
      columnTotal(
        soc.positions[0].available,
        view.months,
        at("2027-01-01"),
        at("2028-01-01"),
      )!,
    ),
    1500,
  );
});
test("enterprise capacity detail keeps configured shared allocations", () => {
  const view = enterpriseCapacity({
    items: [],
    improvements: [],
    plan: {
      fiscalStartMonth: 1,
      firstFy: 2027,
      defaultHoursPerFte: 1200,
      forecasts: {},
      teams: [{ id: "soc", name: "SOC", availableHours: 300 }] as never,
    },
    workforce: {
      pillars: [{ id: "security", key: "sec", name: "Security" }],
      configuration: {
        capacity: {
          gross_hours: null,
          holidays: null,
          vacation: null,
          sick: null,
          training: null,
          administration: null,
        },
        budget: {},
        context: {},
        defaultPlanningBoundary: {
          kind: "pillar",
          id: "security",
          sharedPositions: [{ positionId: "shared", allocation: 0.25 }],
        },
      },
      positions: [
        {
          id: "shared",
          title: "Shared",
          status: "filled",
          fte: 1,
          teamId: "soc",
          pillarId: null,
          productiveHours: 1200,
        },
        {
          id: "outside",
          title: "Outside",
          status: "filled",
          fte: 1,
          teamId: "soc",
          pillarId: null,
          productiveHours: 1200,
        },
      ] as never,
    },
    startYear: 2027,
  });
  assert.deepEqual(
    view.lanes[0].positions.map((p) => p.id),
    ["shared"],
  );
  assert.equal(view.lanes[0].positions[0].available[0], 25);
});

test("capacity shortfalls report the worst fiscal year per team and skip unknown capacity", () => {
  const months = horizonMonths(2026, 10, 36);
  const lane = (
    id: string,
    available: (number | null)[],
    planned: number[],
  ) => ({
    id,
    name: id,
    available,
    planned,
    work: [],
    positions: [],
    recurring: months.map(() => 0),
    undatedHours: 0,
  });
  const view = {
    months,
    basis: "test",
    hoursPerFte: 1500,
    lanes: [
      // 100 h/month free; 300 h/month planned in the second fiscal year only.
      lane(
        "architecture",
        months.map(() => 100),
        months.map((_, i) => (i >= 12 && i < 24 ? 300 : 50)),
      ),
      lane(
        "unknown",
        months.map(() => null),
        months.map(() => 500),
      ),
      lane(
        "within",
        months.map(() => 100),
        months.map(() => 90),
      ),
    ],
  };
  const result = capacityShortfalls(view);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, "architecture");
  assert.equal(result[0].year, "FY2028");
  assert.equal(Math.round(result[0].hours), 2400);
  assert.equal(result[0].fte, 1.6);
});
