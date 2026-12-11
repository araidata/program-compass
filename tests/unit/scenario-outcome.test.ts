import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateScenario,
  objectiveStatus,
  planObjectives,
} from "../../src/lib/domain/scenario-outcome";
import { withAddedPeople } from "../../src/lib/domain/scenario-people";
import {
  scenarioReport,
  type FinanceData,
  type FinanceRow,
} from "../../src/lib/domain/finance";
import { scenarioSchedule } from "../../src/lib/domain/scenario-schedule";
import { defaultMethods } from "../../src/lib/domain/methods";
import type { PlanningData, PlanningRow } from "../../src/lib/domain/planning";
import type {
  PositionView,
  WorkforceData,
} from "../../src/lib/domain/workforce";

const START = 2027;
function position(id: string, patch: Partial<PositionView> = {}): PositionView {
  return {
    id,
    title: id,
    revision: "r",
    status: "filled",
    pillarId: null,
    fte: 1,
    annualCost: 120000,
    currency: "USD",
    startYear: null,
    justification: null,
    teamId: "team",
    productiveHours: 1200,
    ...patch,
  };
}
function initiative(
  id: string,
  objectiveId: string | null,
  hours: number,
  patch: PlanningRow["values"] = {},
): PlanningRow {
  return {
    id,
    revision: "r",
    kind: "initiative",
    values: {
      title: id,
      status: "proposed",
      investmentState: "proposed",
      priority: null,
      effortHours: hours,
      teamId: "team",
      dependencyIds: [],
      technologyIds: [],
      positionIds: [],
      capabilityIds: [],
      objectiveIds: objectiveId ? [objectiveId] : [],
      oneTimeCost: null,
      recurringCost: null,
      currency: "USD",
      ...patch,
    },
  };
}
function setup(assumptions: Record<string, unknown> = {}) {
  const planning: PlanningData = {
    rows: [initiative("a", "high", 1200), initiative("b", "low", 1200)],
    options: {
      functions: [],
      positions: [],
      capabilities: [],
      objectives: [
        { id: "high", label: "High", priority: 5, targetPeriod: "Q4 2027" },
        { id: "low", label: "Low", priority: 2, targetPeriod: "Q4 2027" },
      ],
    },
  };
  const workforce: WorkforceData = {
    positions: [position("p")],
    pillars: [],
    ownership: [],
  };
  const row: FinanceRow = {
    id: "s",
    kind: "scenario",
    revision: "r",
    values: {
      title: "Scenario",
      kind: "alternative-funding",
      methodVersionId: defaultMethods.id,
      startYear: START,
      fiscalStartMonth: 1,
      currency: "USD",
      active: true,
      source: "",
      assumptions: JSON.stringify({ horizonYears: 2, ...assumptions }),
    },
  };
  const data: FinanceData = {
    methods: [defaultMethods],
    rows: [
      row,
      ...["a", "b"].map((id): FinanceRow => ({
        id: `item:${id}`,
        kind: "item",
        revision: "r",
        values: {
          scenarioId: "s",
          title: id,
          initiativeId: id,
          technologyId: null,
          positionId: null,
          included: true,
          startDate: null,
          endDate: null,
          source: "",
          deferral: "",
        },
      })),
    ],
  };
  return { planning, workforce, row, data };
}
const run = (s: ReturnType<typeof setup>, today?: string) =>
  scenarioSchedule(s.data, s.planning, s.workforce, [], s.row, undefined, today)
    .improvements;
const end = (s: ReturnType<typeof setup>, id: string) =>
  run(s).find((i) => i.id === id)!.end;

const add = (patch = {}) => ({
  addedPeople: [
    {
      id: "x",
      positionId: "p",
      count: 1,
      startDate: "2027-01-01",
      ...patch,
    },
  ],
});

test("an added person supplies hours and cost in the scenario without changing Workforce", () => {
  const alone = setup();
  const withPerson = setup(add());
  const before = JSON.stringify(withPerson);
  assert.equal(end(alone, "b"), "2028-12-31");
  assert.ok(end(withPerson, "b")! < end(alone, "b")!);
  const total = (s: ReturnType<typeof setup>) =>
    scenarioReport(s.data, s.planning, s.workforce, [], s.row).annual[0].total;
  assert.equal(Number(total(withPerson)) - Number(total(alone)), 120000);
  assert.equal(JSON.stringify(withPerson), before);
});

test("added people start on their date, count more than one, and are applied once", () => {
  const later = setup(add({ startDate: "2028-01-01" }));
  const two = setup(add({ count: 2 }));
  assert.ok(end(later, "b")! > end(setup(add()), "b")!);
  assert.ok(end(two, "b")! <= end(setup(add()), "b")!);
  const once = withAddedPeople(two.data, two.workforce, two.row);
  assert.equal(once.workforce.positions.length, 3);
  const again = withAddedPeople(once.data, once.workforce, once.row);
  assert.equal(again.workforce.positions.length, 3);
});

test("a title removed from Workforce adds nobody; a shared title keeps its share", () => {
  const gone = setup(add({ positionId: "missing" }));
  assert.equal(end(gone, "b"), end(setup(), "b"));
  const shared = setup({
    ...add(),
    planningBoundary: {
      kind: "enterprise",
      sharedPositions: [{ positionId: "p", allocation: 0.5 }],
    },
  });
  const applied = withAddedPeople(shared.data, shared.workforce, shared.row);
  const boundary = JSON.parse(String(applied.row.values.assumptions))
    .planningBoundary.sharedPositions;
  assert.deepEqual(
    boundary.map((p: { allocation: number }) => p.allocation),
    [0.5, 0.5],
  );
});

test("do first puts a lower-priority objective ahead, and an initiative's own priority still wins", () => {
  assert.ok(end(setup(), "a")! < end(setup(), "b")!);
  const first = setup({ firstObjectives: ["low"] });
  assert.ok(end(first, "b")! < end(first, "a")!);
  const own = setup({
    firstObjectives: ["low"],
    scheduling: {
      improvements: {
        a: {
          earliestStart: null,
          priority: 5,
          fixed: false,
          deferred: false,
          effortMultiplier: 1,
        },
        b: {
          earliestStart: null,
          priority: 1,
          fixed: false,
          deferred: false,
          effortMultiplier: 1,
        },
      },
    },
  });
  assert.ok(end(own, "a")! < end(own, "b")!);
});

test("a live plan never places unstarted work before the current month", () => {
  const s = setup();
  assert.equal(run(s)[0].start, "2027-01-01");
  assert.ok(run(s, "2027-04-17").every((i) => i.start! >= "2027-04-01"));
  s.planning.rows[0].values.status = "in-progress";
  assert.equal(
    run(s, "2027-04-17").find((i) => i.id === "a")!.start,
    "2027-01-01",
  );
});

test("objective status follows its chosen initiatives", () => {
  const s = setup();
  const objectives = planObjectives(s.planning, 1);
  const status = (assumptions: Record<string, unknown>, id: string) => {
    const t = setup(assumptions);
    const o = objectives.find((x) => x.id === id)!;
    return objectiveStatus(
      o,
      o.initiatives.map((i) => i.id),
      evaluateScenario(t.data, t.planning, t.workforce, t.row, "2027-01-01"),
    )!;
  };
  assert.equal(status({}, "high").kind, "on-time");
  const late = status({}, "low");
  assert.equal(late.kind, "late");
  assert.equal(late.monthsLate, 12);
  assert.equal(status({ horizonYears: 1 }, "low").kind, "no-fit");
  const o = objectives[0];
  assert.equal(objectiveStatus(o, [], null), null);
  assert.equal(
    objectiveStatus(o, ["not-calculated"], {
      improvements: [],
      load: {},
      spending: [],
      pulledIn: [],
    }),
    null,
  );
});

test("work needing a team outside the scenario waits for that team", () => {
  const outcome = {
    improvements: [
      {
        id: "a",
        start: "2027-01-01",
        end: null,
        internalEnd: "2027-03-31",
        completed: false,
        waitsFor: ["data"],
        reason: "external" as const,
      },
    ],
    load: {},
    spending: [],
    pulledIn: [],
  };
  const status = objectiveStatus({ due: "2027-12-31" }, ["a"], outcome)!;
  assert.equal(status.kind, "waiting");
  assert.deepEqual(status.waitsFor, ["data"]);
  assert.equal(status.end, "2027-03-31");
});

test("objectives list their work once; unlinked work stays visible and cancelled work does not", () => {
  const s = setup();
  s.planning.rows.push(
    initiative("loose", null, 10),
    initiative("gone", "high", 10, { status: "cancelled" }),
    initiative("both", "low", 10, { objectiveIds: ["low", "high"] }),
  );
  const list = planObjectives(s.planning, 1);
  assert.deepEqual(
    list.map((o) => [o.id, o.initiatives.map((i) => i.id)]),
    [
      ["high", ["a"]],
      ["low", ["b", "both"]],
      ["", ["loose"]],
    ],
  );
});

test("new spending leaves pay out and says when a cost is missing", () => {
  const s = setup(add());
  const spend = () =>
    evaluateScenario(s.data, s.planning, s.workforce, s.row, "2027-01-01")
      .spending[0];
  assert.equal(spend().complete, false);
  for (const r of s.planning.rows)
    Object.assign(r.values, {
      oneTimeCost: 500,
      recurringCost: 0,
      targetPeriod: "Q4 2027",
    });
  assert.equal(
    evaluateScenario(
      s.data,
      s.planning,
      s.workforce,
      s.row,
      "2027-01-01",
    ).spending.reduce((n, y) => n + y.amount, 0),
    1000,
  );
});
