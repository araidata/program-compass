import test from "node:test";
import assert from "node:assert/strict";
import { staffingNeed } from "../../src/lib/domain/plan-need";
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
