import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fixture from "../fixtures/scheduling-92.json";
import golden from "../fixtures/performance-golden.json";
import {
  computeBaseSchedule,
  horizonSpan,
  reusableSchedule,
  sameInputs,
  scheduleInputs,
  viewKind,
  waitOptions,
  type ScheduleInputs,
} from "../../src/components/planning/initial-schedule";
import { priorityCapacitySchedule } from "../../src/lib/domain/priority-schedule";
import type { PlanningData } from "../../src/lib/domain/planning";
import type { WorkforceData } from "../../src/lib/domain/workforce";

const planning = {
  ...fixture.planning,
  options: {
    pillars: [],
    functions: [],
    teams: [],
    positions: [],
    capabilities: [],
    technologyFunctions: [],
    ...fixture.planning.options,
  },
} as unknown as PlanningData;
const workforce = {
  ...fixture.workforce,
  configuration: { ...fixture.workforce.configuration, budget: {} },
} as unknown as WorkforceData;
const methodValues = {
  planStartYear: fixture.startYear,
  fiscalStartMonth: fixture.fiscalStartMonth,
};
const url = (query = "") => new URLSearchParams(query);
// Same key-sorted hashing as the golden guard.
const sorted = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(sorted)
    : v && typeof v === "object"
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, sorted((v as Record<string, unknown>)[k])]),
        )
      : v;
const hash = (v: unknown) =>
  createHash("sha256")
    .update(JSON.stringify(sorted(v)))
    .digest("hex");

const base = scheduleInputs(planning, workforce, methodValues, url());

test("server inputs match the browser's defaults for the fixture", () => {
  assert.deepEqual(base, {
    startYear: 2027,
    fiscalStartMonth: 10,
    horizonYears: 3,
    hireFrom: fixture.hireFrom,
    waitForPillarId: undefined,
  });
});

test("URL horizon, start rule and view resolve as the workspace does", () => {
  assert.equal(horizonSpan(url("years=1")), "1");
  assert.equal(horizonSpan(url("years=5")), "5");
  assert.equal(horizonSpan(url("years=7")), "3");
  assert.equal(
    scheduleInputs(planning, workforce, methodValues, url("years=1"))
      .horizonYears,
    3,
  );
  assert.equal(
    scheduleInputs(planning, workforce, methodValues, url("years=5"))
      .horizonYears,
    5,
  );
  const [first] = waitOptions(planning, workforce);
  assert.ok(first, "fixture has a unit doing planned work");
  assert.equal(
    scheduleInputs(planning, workforce, methodValues, url(`wait=${first.key}`))
      .waitForPillarId,
    first.id,
  );
  assert.equal(
    scheduleInputs(planning, workforce, methodValues, url("wait=unknown"))
      .waitForPillarId,
    undefined,
  );
  assert.equal(viewKind(["initiative", "issue"], url("view=issue")), "issue");
  assert.equal(viewKind(["initiative"], url("view=bogus")), "initiative");
});

test("server schedule is the same calculation, unchanged by serialization", () => {
  for (const query of [
    "",
    "years=5",
    `wait=${waitOptions(planning, workforce)[0].key}`,
  ]) {
    const inputs = scheduleInputs(
      planning,
      workforce,
      methodValues,
      url(query),
    );
    const server = computeBaseSchedule(planning, workforce, inputs);
    const direct = priorityCapacitySchedule({ planning, workforce, ...inputs });
    assert.equal(hash(server), hash(direct), query);
    // What the browser receives, then recomputes from received records.
    const received = JSON.parse(JSON.stringify(server));
    assert.deepStrictEqual(received, server, `lossless transfer: ${query}`);
    const browser = computeBaseSchedule(
      JSON.parse(JSON.stringify(planning)),
      JSON.parse(JSON.stringify(workforce)),
      JSON.parse(JSON.stringify(inputs)),
    );
    assert.equal(hash(browser), hash(server), `browser equivalence: ${query}`);
  }
  assert.equal(
    hash(computeBaseSchedule(planning, workforce, base)),
    golden.priorityCapacity3y.sha256,
    "matches the golden 3-year schedule",
  );
});

test("server result is reused only for identical records and inputs", () => {
  const result = { marker: true } as never;
  const initial = { inputs: base, result };
  assert.equal(reusableSchedule(initial, { ...base }, true), result);
  assert.equal(
    reusableSchedule(initial, base, false),
    undefined,
    "records changed",
  );
  assert.equal(reusableSchedule(null, base, true), undefined, "none sent");
  const changes: Partial<ScheduleInputs>[] = [
    { startYear: 2028 },
    { fiscalStartMonth: 1 },
    { horizonYears: 5 },
    { hireFrom: "2027-10-01" },
    { waitForPillarId: "p" },
  ];
  for (const change of changes) {
    const next = { ...base, ...change };
    assert.equal(sameInputs(base, next), false, JSON.stringify(change));
    assert.equal(reusableSchedule(initial, next, true), undefined);
  }
});
