import test from "node:test";
import assert from "node:assert/strict";
import {
  reportingCycle,
  descendants,
  positionInput,
  positionAnnualCost,
} from "../../src/lib/domain/workforce";
import { csv } from "../../src/lib/domain/csv";
test("salary and benefits derive one position cost with FTE applied once", () => {
  const p = positionInput.parse({
    title: "Proposed specialist",
    pillarId: null,
    personId: null,
    state: "proposed",
    fte: 0.5,
    annualCost: null,
    annualSalary: 185000,
    benefitsRate: 0.3,
    currency: "USD",
    startYear: 2027,
    justification: "Capability case",
  });
  assert.equal(positionAnnualCost(p), 120250);
  assert.equal(positionAnnualCost({ ...p, benefitsRate: null }), null);
  assert.equal(
    positionAnnualCost({
      ...p,
      annualSalary: null,
      benefitsRate: null,
      annualCost: 150000,
    }),
    150000,
  );
  assert.equal(
    positionInput.safeParse({ ...p, state: "reconstructed" }).success,
    true,
  );
  assert.equal(
    positionInput.safeParse({ ...p, state: "conditional", startYear: null })
      .success,
    true,
  );
});
test("reporting lines reject self and descendant cycles and support multiple roots", () => {
  const people = [
    { id: "a", managerId: null },
    { id: "b", managerId: "a" },
    { id: "c", managerId: "b" },
    { id: "d", managerId: null },
  ];
  assert.equal(reportingCycle(people, "a", "c"), true);
  assert.equal(reportingCycle(people, "a", "a"), true);
  assert.equal(reportingCycle(people, "b", "d"), false);
  assert.deepEqual([...descendants(people, "a")].sort(), ["a", "b", "c"]);
});
test("positions reject invalid FTE, costs and unsupported fields", () => {
  const p = {
    title: "Analyst",
    pillarId: "secops",
    personId: null,
    state: "proposed",
    fte: 1,
    annualCost: null,
    currency: "USD",
    startYear: null,
    justification: null,
  };
  assert.equal(positionInput.safeParse(p).success, true);
  for (const patch of [
    { fte: 0 },
    { fte: 1.1 },
    { annualCost: -1 },
    { currency: "dollars" },
    { role: "admin" },
  ])
    assert.equal(positionInput.safeParse({ ...p, ...patch }).success, false);
});
test("CSV escapes quotes/newlines and neutralizes spreadsheet formulas", () => {
  assert.equal(
    csv([["=SUM(A1)", 'a"b', "line\nnext", null]]),
    `"'=SUM(A1)","a""b","line\nnext",""`,
  );
});
