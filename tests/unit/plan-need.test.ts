import test from "node:test";
import assert from "node:assert/strict";
import {
  staffingNeed,
  planResourceRequirements,
} from "../../src/lib/domain/plan-need";
import type { ResourceSchedule } from "../../src/lib/domain/resource-schedule";

const months = Array.from({ length: 24 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 9 + i, 1));
  return d.toISOString().slice(0, 10);
});
const month = (remaining = 0) => ({
  productive: 100,
  operational: 0,
  allocated: 0,
  remaining,
  fte: 1,
});

test("staffing need counts hours after the target date, unplaced work and overload by year and team", () => {
  const schedule: ResourceSchedule = {
    version: 1,
    start: months[0],
    end: months.at(-1)!,
    months,
    defaultProductiveHours: 1500,
    resources: [
      {
        id: "p1",
        title: "Engineer",
        teamId: "eng",
        status: "filled",
        productiveHours: 1500,
        availableFrom: null,
        availableThrough: null,
        uncertainty: null,
        months: months.map((_, i) => month(i === 14 ? -300 : 0)),
      },
    ],
    improvements: [
      {
        id: "a",
        title: "Late work",
        state: "scheduled",
        requestedStart: null,
        targetEnd: "2027-03-31",
        earliestStart: null,
        start: "2026-10-01",
        end: "2027-08-31",
        durationMonths: 11,
        fixed: false,
        constraints: [],
        // Month 6 (April 2027) onward is after the March target.
        allocations: [
          { positionId: "p1", month: 2, hours: 500 },
          { positionId: "p1", month: 6, hours: 750 },
          { positionId: "p1", month: 8, hours: 750 },
        ],
        unmetHours: 0,
        late: true,
        feasible: true,
      },
      {
        id: "b",
        title: "On time",
        state: "scheduled",
        requestedStart: null,
        targetEnd: "2027-12-31",
        earliestStart: null,
        start: "2026-10-01",
        end: "2027-06-30",
        durationMonths: 9,
        fixed: false,
        constraints: [],
        allocations: [{ positionId: "p1", month: 3, hours: 900 }],
        unmetHours: 0,
        late: false,
        feasible: true,
      },
    ],
  };
  const need = staffingNeed(schedule, 2027, 2);
  // Year 1: 1,500 late hours attributed to the March 2027 target → 1 FTE.
  assert.equal(need[0].hours, 1500);
  assert.equal(need[0].fte, 1);
  assert.equal(need[0].teams[0].teamId, "eng");
  // Year 2: 300 hours of overload in month 14 only.
  assert.equal(need[1].hours, 300);
  assert.equal(need[1].fte, 0.2);
  // On-time work adds nothing.
  assert.equal(
    staffingNeed(
      { ...schedule, improvements: [schedule.improvements[1]] },
      2027,
      1,
    )[0].hours,
    0,
  );
});

test("staffing need defaults to the schedule's actual two-year horizon", () => {
  const schedule: ResourceSchedule = {
    version: 1,
    start: months[0],
    end: "2028-09-30",
    months,
    defaultProductiveHours: 1500,
    resources: [],
    improvements: [],
  };
  assert.deepEqual(
    staffingNeed(schedule, 2027).map((y) => y.year),
    [2027, 2028],
  );
});

test("whole-plan requirements retain dependency-blocked work and net each team's unused supply", () => {
  const schedule: ResourceSchedule = {
    version: 1,
    start: months[0],
    end: months[11],
    months: months.slice(0, 12),
    defaultProductiveHours: 1200,
    resources: [
      {
        id: "a",
        title: "A",
        teamId: "a",
        status: "filled",
        productiveHours: 1200,
        availableFrom: months[0],
        availableThrough: null,
        uncertainty: null,
        months: months.slice(0, 12).map(() => ({
          ...month(),
          productive: 50,
          allocated: 50,
          remaining: 0,
        })),
      },
      {
        id: "b",
        title: "B",
        teamId: "b",
        status: "filled",
        productiveHours: 1200,
        availableFrom: months[0],
        availableThrough: null,
        uncertainty: null,
        months: months
          .slice(0, 12)
          .map(() => ({ ...month(), productive: 50, remaining: 50 })),
      },
    ],
    improvements: [
      {
        id: "root",
        title: "Root",
        state: "unscheduled",
        requestedStart: null,
        targetEnd: null,
        earliestStart: null,
        start: months[0],
        end: null,
        durationMonths: null,
        fixed: false,
        constraints: [{ type: "capacity", message: "Capacity" }],
        allocations: [{ positionId: "a", month: 0, hours: 600 }],
        unmetHours: 200,
        unallocated: [{ teamId: "a", hours: 200, reason: "capacity" }],
        late: false,
        feasible: false,
      },
      {
        id: "child",
        title: "Child",
        state: "unscheduled",
        requestedStart: null,
        targetEnd: null,
        earliestStart: null,
        start: null,
        end: null,
        durationMonths: null,
        fixed: false,
        constraints: [{ type: "dependency", message: "Root" }],
        allocations: [],
        unmetHours: 900,
        unallocated: [{ teamId: "b", hours: 900, reason: "blocked" }],
        late: false,
        feasible: false,
      },
    ],
  };
  const r = planResourceRequirements(schedule);
  assert.equal(r.implementationHours, 1700);
  assert.equal(r.scheduledHours, 600);
  assert.equal(r.unscheduledHours, 1100);
  assert.equal(r.teams.find((t) => t.teamId === "a")?.additionalHours, 200);
  assert.equal(r.teams.find((t) => t.teamId === "b")?.additionalHours, 300);
  assert.ok(Math.abs(r.additionalFte - 500 / 1200) < 1e-9);
});

test("full ongoing run rate survives blocked delivery and unknown external capacity", () => {
  const s: ResourceSchedule = {
    version: 1,
    start: months[0],
    end: months[11],
    months: months.slice(0, 12),
    defaultProductiveHours: 1200,
    resources: [],
    improvements: [],
    requirements: {
      operations: [{ teamId: "external", hoursPerMonth: 80 }],
      baselineOperational: {},
      resourceKinds: { external: "external" },
    },
  };
  const r = planResourceRequirements(s);
  assert.equal(r.ongoingHoursPerMonth, 80);
  assert.equal(r.teams[0].additionalFte, null);
  assert.equal(r.complete, false);
});

test("phased delivery retains BAU and pending demand while sustainability uses the complete run rate", () => {
  const schedule: ResourceSchedule = {
    version: 1,
    start: months[0],
    end: months[11],
    months: months.slice(0, 12),
    defaultProductiveHours: 1200,
    resources: [
      {
        id: "p",
        title: "P",
        teamId: "eng",
        status: "filled",
        productiveHours: 1200,
        availableFrom: null,
        availableThrough: null,
        uncertainty: null,
        months: months.slice(0, 12).map((_, i) => ({
          ...month(),
          productive: 100,
          operational: i === 11 ? 100 : 20,
          allocated: i === 11 ? 0 : 40,
          remaining: i === 11 ? 0 : 40,
        })),
      },
    ],
    improvements: [],
    requirements: {
      operations: [{ teamId: "eng", hoursPerMonth: 120 }],
      baselineOperational: { eng: Array(12).fill(20) },
      resourceKinds: { eng: "managed" },
    },
    unvalidatedOperations: [
      {
        improvementId: "late",
        teamId: "eng",
        month: 11,
        hours: 40,
        reason: "pending",
      },
    ],
  };
  const r = planResourceRequirements(schedule),
    t = r.teams[0];
  assert.equal(t.operationalHours, 360); // 240 BAU + 120 only after delivery.
  assert.equal(t.unmetOperationalHours, 40);
  assert.equal(t.additionalHours, 0); // Annual spare time cannot cover a monthly shortage.
  assert.equal(t.additionalFte, 0.4);
  assert.equal(t.sustainingHours, 480); // 240 BAU + 1440 full run rate - 1200 supply.
  assert.equal(t.sustainingFte, 0.4);
  assert.equal(t.sustainingPositions, 1);
  assert.equal(r.deliveryValidated, false);
  schedule.unvalidatedOperations = [];
  schedule.resources[0].months[11].operational = 20;
  const phased = planResourceRequirements(schedule);
  assert.equal(phased.additionalFte, 0);
  assert.equal(phased.sustainingFte, 0.4);
});
