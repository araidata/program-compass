import test from "node:test";
import assert from "node:assert/strict";
import fixture from "../fixtures/scheduling-92.json";
import {
  deliveryOutcome,
  headcountTemplates,
  priorityCapacitySchedule,
} from "../../src/lib/domain/priority-schedule";
import {
  resourceSchedule,
  type ResourceSchedule,
  type ResourceScheduleInput,
} from "../../src/lib/domain/resource-schedule";
import { schedulingAssumptions } from "../../src/lib/domain/scenario-assumptions";
import {
  withInheritedPriority,
  type PlanningData,
} from "../../src/lib/domain/planning";
import type { WorkforceData } from "../../src/lib/domain/workforce";
import {
  improvementFromRow,
  improvementOperations,
} from "../../src/lib/domain/improvements";
import { operationalHoursInMonth } from "../../src/lib/domain/team-capacity";
import { scenarioRoadmapItems } from "../../src/components/planning/roadmap-model";

// Only numeric scheduling inputs and anonymized identities; no network/DB fixtures.
const planning = fixture.planning as unknown as PlanningData;
const workforce = fixture.workforce as unknown as WorkforceData;
const args = {
  planning,
  workforce,
  startYear: fixture.startYear,
  fiscalStartMonth: fixture.fiscalStartMonth,
  horizonYears: 3,
  hireFrom: fixture.hireFrom,
};
const added = (counts: number[]) =>
  Object.fromEntries(fixture.teams.map((team, i) => [team, counts[i]]));

function validate(s: ResourceSchedule) {
  const outcome = deliveryOutcome(s);
  assert.equal(outcome.active, 92);
  assert.equal(outcome.scheduled, 92);
  assert.equal(outcome.conditional, 0);
  assert.equal(outcome.unplacedHours, 0);
  assert.ok(outcome.allComplete! <= "2029-09-30");
  assert.ok(
    Math.abs(s.resourceRequirements!.implementationHours - 31770) < 1e-6,
  );
  assert.equal(s.resourceRequirements!.ongoingHoursPerMonth, 1585);
  assert.equal(s.resourceRequirements!.unmetOperationalHours, 0);
  assert.equal(s.resourceRequirements!.sustainingFte, 0);
  assert.equal(s.resourceRequirements!.deliveryValidated, true);
  const resources = new Map(s.resources.map((r) => [r.id, r]));
  const byId = new Map(s.improvements.map((i) => [i.id, i]));
  const allocations = new Map<string, number>();
  for (const row of planning.rows) {
    const i = byId.get(row.id)!;
    assert.ok(i.feasible);
    assert.ok(i.start! >= s.start && i.end! <= s.end);
    for (const dep of (row.values.dependencyIds as string[]) ?? [])
      assert.ok(i.start! > byId.get(dep)!.end!, `${i.id} follows ${dep}`);
    for (const team of new Set(row.teamEfforts!.map((e) => e.teamId))) {
      const expected = row
        .teamEfforts!.filter((e) => e.teamId === team)
        .reduce((n, e) => n + e.hours, 0);
      const actual = i.allocations
        .filter((a) => resources.get(a.positionId)!.teamId === team)
        .reduce((n, a) => n + a.hours, 0);
      assert.ok(
        Math.abs(expected - actual) < 1e-6,
        `${i.id}/${team} retains effort`,
      );
    }
    for (const a of i.allocations) {
      const key = `${a.positionId}:${a.month}`;
      allocations.set(key, (allocations.get(key) ?? 0) + a.hours);
    }
  }
  for (const r of s.resources)
    r.months.forEach((m, index) => {
      assert.ok(m.allocated + m.operational <= m.productive + 1e-6);
      assert.ok(
        Math.abs((allocations.get(`${r.id}:${index}`) ?? 0) - m.allocated) <
          1e-6,
      );
    });
  for (const team of new Set(s.resources.map((r) => r.teamId))) {
    const pool = s.resources.filter((r) => r.teamId === team);
    s.months.forEach((month, index) => {
      const bau = (workforce.bauWork ?? [])
        .filter(
          (b) =>
            b.active &&
            (b.positionId ? resources.get(b.positionId)?.teamId : b.teamId) ===
              team,
        )
        .reduce((n, b) => n + operationalHoursInMonth(b, Date.parse(month)), 0);
      const recurring = planning.rows.reduce(
        (n, row) =>
          n +
          (month > byId.get(row.id)!.end!
            ? improvementOperations(improvementFromRow(row))
                .filter((o) => o.teamId === team)
                .reduce((n, o) => n + o.hours, 0)
            : 0),
        0,
      );
      const actual = pool.reduce((n, r) => n + r.months[index].operational, 0);
      assert.ok(
        Math.abs(bau + recurring - actual) < 1e-6,
        `${team}/${month} operations reconcile`,
      );
    });
  }
}

test("+9 optimizes the actual 92-initiative numerical plan without changing source or duplicating capacity", (t) => {
  const original = structuredClone(args);
  const before = priorityCapacitySchedule({
    ...args,
    added: added([2, 2, 2, 3]),
    optimization: false,
  });
  const start = performance.now();
  const after = priorityCapacitySchedule({
    ...args,
    added: added([2, 2, 2, 3]),
  });
  validate(after);
  assert.ok(deliveryOutcome(after).allComplete! <= "2029-06-30");
  assert.ok(
    deliveryOutcome(before).scheduled < 92 ||
      deliveryOutcome(before).conditional > 0,
  );
  assert.deepEqual(args, original);
  assert.deepEqual(
    after.resources.map((r) => [
      r.id,
      r.availableFrom,
      r.availableThrough,
      r.months.map((m) => m.productive),
    ]),
    before.resources.map((r) => [
      r.id,
      r.availableFrom,
      r.availableThrough,
      r.months.map((m) => m.productive),
    ]),
  );
  assert.ok(after.optimization!.evaluated <= after.optimization!.limit);
  assert.deepEqual(
    after,
    priorityCapacitySchedule({ ...args, added: added([2, 2, 2, 3]) }),
  );
  assert.deepEqual(
    after,
    priorityCapacitySchedule({
      ...args,
      added: added([2, 2, 2, 3]),
      planning: { ...planning, rows: [...planning.rows].reverse() },
    }),
  );
  const items = scenarioRoadmapItems(
    planning.rows.map((row) => ({ row })) as Parameters<
      typeof scenarioRoadmapItems
    >[0],
    after.improvements,
  );
  assert.equal(items.length, 92);
  assert.ok(items.every((i) => !i.conditional && !i.unscheduled));
  t.diagnostic(
    JSON.stringify({
      before: deliveryOutcome(before),
      after: deliveryOutcome(after),
      search: after.optimization,
      milliseconds: performance.now() - start,
    }),
  );
});

test("the exact validated +9 reference replays with the unchanged monthly allocator", () => {
  const templates = headcountTemplates(workforce);
  const positions = [...workforce.positions];
  for (const [team, count] of Object.entries(added([2, 2, 2, 3]))) {
    const template = templates.get(team)!;
    for (let n = 0; n < count; n++)
      positions.push({
        ...template,
        id: `added-headcount:${team}:${n + 1}`,
        title: `Added ${template.title}`,
        status: "approved_future",
        effectiveDate: args.hireFrom,
        anticipatedFillDate: args.hireFrom,
        managerPositionId: null,
        fte: 1,
        productiveHours: workforce.defaultProductiveHours,
      });
  }
  const reference = resourceSchedule({
    ...args,
    workforce: { ...workforce, positions },
    rows: withInheritedPriority(planning),
    selectedIds: planning.rows.map((r) => r.id),
    members: [],
    funding: {},
    strategic: true,
    optimization: false,
    resourceKinds: Object.fromEntries(
      workforce.teams!.map((t) => [t.id, "managed"]),
    ),
    objectivePriorities: Object.fromEntries(
      fixture.reference.order.map((id, index) => [id, 92 - index]),
    ),
    objectiveGroups: {},
    assumptions: schedulingAssumptions.parse({
      improvements: Object.fromEntries(
        Object.entries(fixture.reference.earliestStarts).map(
          ([id, earliestStart]) => [id, { earliestStart }],
        ),
      ),
    }),
  });
  validate(reference);
  assert.equal(deliveryOutcome(reference).allComplete, "2029-06-30");
  for (const expected of fixture.reference.improvements) {
    const actual = reference.improvements.find((i) => i.id === expected.id)!;
    assert.deepEqual(
      [actual.start, actual.end],
      [expected.start, expected.end],
      expected.id,
    );
    assert.equal(
      actual.allocations.length,
      expected.allocations.length,
      expected.id,
    );
    actual.allocations.forEach((a, index) => {
      const e = expected.allocations[index];
      assert.deepEqual(
        [a.positionId, a.month],
        [e.positionId, e.month],
        expected.id,
      );
      assert.ok(
        Math.abs(a.hours - e.hours) < 1e-6,
        `${expected.id} reference hours`,
      );
    });
  }
});

test("+13 stays feasible with complete operational sustainability", () => {
  validate(priorityCapacitySchedule({ ...args, added: added([3, 3, 2, 5]) }));
});

test("no-added-position plan completes at least 38, retaining the previous 36 while preserving all supply, BAU and unresolved work", () => {
  const original = structuredClone(args);
  const before = priorityCapacitySchedule({ ...args, optimization: false });
  const s = priorityCapacitySchedule(args);
  const outcome = deliveryOutcome(s);
  assert.equal(outcome.active, 92);
  assert.ok(outcome.scheduled >= 38);
  const previous = priorityCapacitySchedule({
    ...args,
    optimization: { maxCandidates: 64 },
  });
  const completed = new Set(
    s.improvements
      .filter((i) => i.end && i.feasible && !i.conditional)
      .map((i) => i.id),
  );
  assert.equal(deliveryOutcome(previous).scheduled, 36);
  for (const i of previous.improvements.filter(
    (i) => i.end && i.feasible && !i.conditional,
  ))
    assert.ok(completed.has(i.id), `Retain ${i.id}`);
  assert.equal(outcome.conditional, 0);
  assert.equal(outcome.allComplete, null);
  assert.ok(outcome.lastScheduledEnd! <= "2029-09-30");
  assert.equal(s.resourceRequirements!.unmetOperationalHours, 0);
  assert.equal(s.resourceRequirements!.ongoingHoursPerMonth, 1585);
  assert.ok(
    Math.abs(s.resourceRequirements!.implementationHours - 31770) < 1e-6,
  );
  assert.ok(
    s.resourceRequirements!.sustainingFte > 0,
    "full uncompleted-program requirements remain visible",
  );
  assert.deepEqual(
    s.resources.map((r) => [r.id, r.months.map((m) => m.productive)]),
    before.resources.map((r) => [r.id, r.months.map((m) => m.productive)]),
  );
  const byId = new Map(s.improvements.map((i) => [i.id, i]));
  for (const row of planning.rows) {
    const i = byId.get(row.id)!;
    for (const team of new Set(row.teamEfforts!.map((e) => e.teamId))) {
      const expected = row
        .teamEfforts!.filter((e) => e.teamId === team)
        .reduce((n, e) => n + e.hours, 0);
      const allocated = i.allocations
        .filter(
          (a) =>
            s.resources.find((r) => r.id === a.positionId)!.teamId === team,
        )
        .reduce((n, a) => n + a.hours, 0);
      const unplaced = (i.unallocated ?? [])
        .filter((l) => l.teamId === team)
        .reduce((n, l) => n + l.hours, 0);
      assert.ok(Math.abs(expected - allocated - unplaced) < 1e-6);
    }
    if (i.start)
      for (const dep of (row.values.dependencyIds as string[]) ?? [])
        assert.ok(i.start > byId.get(dep)!.end!);
  }
  for (const r of s.resources)
    for (const m of r.months)
      assert.ok(m.allocated + m.operational <= m.productive + 1e-6);
  for (const team of new Set(s.resources.map((r) => r.teamId))) {
    const pool = s.resources.filter((r) => r.teamId === team);
    const ongoing = (month: string) =>
      planning.rows
        .filter((r) => byId.get(r.id)!.end && month > byId.get(r.id)!.end!)
        .reduce(
          (n, row) =>
            n +
            improvementOperations(improvementFromRow(row))
              .filter((o) => o.teamId === team)
              .reduce((n, o) => n + o.hours, 0),
          0,
        );
    s.months.forEach((month, index) => {
      const expected =
        (s.requirements!.baselineOperational[team ?? ""]?.[index] ?? 0) +
        ongoing(month);
      assert.ok(
        Math.abs(
          expected - pool.reduce((n, r) => n + r.months[index].operational, 0),
        ) < 1e-6,
      );
    });
    assert.ok(
      (s.requirements!.baselineOperational[team ?? ""]?.at(-1) ?? 0) +
        ongoing("2029-10-01") <=
        pool.reduce((n, r) => n + r.months.at(-1)!.productive, 0) + 1e-6,
    );
  }
  assert.deepEqual(args, original);
  assert.deepEqual(s, priorityCapacitySchedule(args));
});

const small = (): ResourceScheduleInput => ({
  startYear: 2027,
  fiscalStartMonth: 1,
  horizonYears: 1,
  workforce: {
    positions: [
      {
        ...workforce.positions[0],
        id: "role",
        status: "filled",
        teamId: "team",
        fte: 1,
        productiveHours: 1200,
      },
    ],
    pillars: [],
    ownership: [],
    defaultProductiveHours: 1200,
    bauWork: [],
  },
  rows: [
    {
      id: "work",
      kind: "initiative",
      revision: "r",
      values: {
        title: "work",
        status: "planned",
        priority: 3,
        teamId: "team",
        effortHours: 1500,
        dependencyIds: [],
      },
    },
  ],
  selectedIds: ["work"],
  members: [],
  assumptions: schedulingAssumptions.parse({}),
  funding: {},
  resourceKinds: { team: "managed" },
});

test("budget exhaustion keeps unresolved hours and never reports a proof of infeasibility", () => {
  const input = small();
  input.optimization = { maxCandidates: 1 };
  const s = resourceSchedule(input);
  assert.deepEqual(s.optimization, {
    evaluated: 1,
    limit: 1,
    status: "budget-exhausted",
  });
  assert.equal(s.improvements[0].unmetHours, 300);
  assert.equal(s.improvements[0].end, null);
  assert.equal(s.resourceRequirements!.implementationHours, 1500);
  assert.deepEqual(s, resourceSchedule(input));
});

test("fixed commitments, cyclic dependencies and sustained operating shortages cannot be repaired away", () => {
  const input = small();
  input.rows[0].values = {
    ...input.rows[0].values,
    status: "in-progress",
    startDate: "2027-01-01",
    endDate: "2027-01-31",
  };
  let s = resourceSchedule(input);
  assert.equal(s.improvements[0].targetEnd, "2027-01-31");
  assert.ok(!s.improvements[0].feasible);
  assert.ok(s.improvements[0].constraints.some((c) => c.type === "commitment"));
  input.rows[0].values = {
    title: "work",
    status: "planned",
    teamId: "team",
    effortHours: 100,
    dependencyIds: ["work"],
  };
  s = resourceSchedule(input);
  assert.equal(s.improvements[0].end, null);
  assert.ok(s.improvements[0].constraints.some((c) => c.type === "invalid"));
  input.rows[0].values.dependencyIds = [];
  input.rows[0].values.recurringHoursPerMonth = 120;
  input.strategic = true;
  s = resourceSchedule(input);
  assert.equal(s.improvements[0].end, "2027-01-31");
  assert.ok(s.improvements[0].conditional || !s.improvements[0].feasible);
  assert.ok(s.resourceRequirements!.unmetOperationalHours > 0);
  assert.ok(s.resourceRequirements!.sustainingFte > 0);
});

test("explicit mandatory ordering is retained during bounded repairs", () => {
  const input = small();
  input.rows[0].values.effortHours = 1300;
  input.rows.push({
    ...input.rows[0],
    id: "other",
    values: { ...input.rows[0].values, effortHours: 100, priority: 1 },
  });
  input.rows[0].values.priority = 5;
  input.selectedIds.push("other");
  input.optimization = { mandatoryPriorities: true };
  const s = resourceSchedule(input);
  assert.equal(s.optimization!.evaluated, 1);
  assert.equal(
    s.improvements
      .find((i) => i.id === "work")!
      .allocations.reduce((n, a) => n + a.hours, 0),
    1200,
  );
  assert.equal(
    s.improvements.find((i) => i.id === "other")!.allocations.length,
    0,
  );
});

test("a horizon-end go-live cannot conceal an unsustainable completed program", () => {
  const input = small();
  input.strategic = true;
  input.rows[0].values.effortHours = 1200;
  input.rows[0].values.recurringHoursPerMonth = 120;
  const s = resourceSchedule(input);
  assert.equal(s.improvements[0].end, "2027-12-31");
  assert.ok(s.improvements[0].conditional);
  assert.equal(deliveryOutcome(s).allComplete, null);
  assert.ok(s.resourceRequirements!.sustainingFte > 0);
  assert.ok(
    s.improvements[0].constraints.some((c) =>
      /sustainable staffing/.test(c.message),
    ),
  );
});

test("undelivered recurring demand does not make a sustainable delivered initiative conditional", () => {
  const input = small();
  input.strategic = true;
  input.rows[0].values.effortHours = 100;
  input.rows[0].values.recurringHoursPerMonth = 10;
  input.rows.push({
    id: "blocked",
    kind: "initiative",
    revision: "r",
    values: {
      title: "blocked",
      teamId: "team",
      status: "planned",
      effortHours: 50,
      recurringHoursPerMonth: 120,
      dependencyIds: ["missing"],
    },
  });
  input.selectedIds.push("blocked");
  const s = resourceSchedule(input);
  assert.ok(s.improvements.find((i) => i.id === "work")!.feasible);
  assert.ok(!s.improvements.find((i) => i.id === "work")!.conditional);
  assert.equal(s.improvements.find((i) => i.id === "blocked")!.end, null);
  assert.equal(s.resourceRequirements!.ongoingHoursPerMonth, 130);
  assert.ok(s.resourceRequirements!.sustainingFte > 0);
});

test("conditional operational savings cannot certify another service after the horizon", () => {
  const input = small();
  input.strategic = true;
  input.rows[0].values = {
    ...input.rows[0].values,
    effortHours: 1100,
    recurringHoursPerMonth: 120,
    priority: 4,
  };
  input.rows.push({
    id: "saver",
    kind: "initiative",
    revision: "r",
    values: {
      title: "saver",
      status: "planned",
      priority: 5,
      effortHours: 120,
    },
    teamEfforts: [
      {
        teamId: "team",
        role: "",
        hours: 100,
        recurringHoursPerMonth: -30,
        startDate: null,
        endDate: null,
        notes: "",
      },
      {
        teamId: "outside",
        role: "",
        hours: 20,
        recurringHoursPerMonth: 0,
        startDate: null,
        endDate: null,
        notes: "",
      },
    ],
  });
  input.selectedIds.push("saver");
  input.resourceKinds!.outside = "external";
  const s = resourceSchedule(input);
  assert.ok(s.improvements.find((i) => i.id === "work")!.conditional);
  assert.ok(!s.improvements.find((i) => i.id === "work")!.feasible);
});
