import test from "node:test";
import assert from "node:assert/strict";
import {
  maturityProjection,
  plannedMaturity,
} from "../../src/lib/domain/maturity-projection";
import type { PlanningRow } from "../../src/lib/domain/planning";
const cap = {
  id: "c",
  code: "C",
  name: "Capability",
  applicable: true,
  currentLevel: 2 as number | null,
  targetLevel: 5 as number | null,
};
const periods = Array.from({ length: 5 }, (_, n) => ({
  year: 2027 + n,
  end: `${2027 + n}-12-31`,
}));
function row(
  id: string,
  level: number | null,
  end: string | null,
  extra: PlanningRow["values"] = {},
): PlanningRow {
  return {
    id,
    kind: "initiative",
    revision: "r",
    values: {
      title: id,
      status: "planned",
      capabilityIds: ["c"],
      expectedMaturity: level,
      endDate: end,
      maturityPrerequisiteIds: [],
      ...extra,
    },
    uplifts: [
      {
        capabilityId: "c",
        uplift: 6,
        rationale: "Legacy preserved, never added",
      },
    ],
  };
}
function project(rows: PlanningRow[], blocked: string[] = []) {
  return maturityProjection(
    [cap],
    rows,
    rows.map((r) => ({
      id: r.id,
      feasible: !blocked.includes(r.id),
      end: r.values.endDate as string | null,
      constraints: blocked.includes(r.id)
        ? [{ type: "funding" as const, message: "Unverified funding" }]
        : [],
    })),
    periods,
  );
}
test("absolute professional outcomes jump levels, never add legacy uplift, regress, or cap at target", () => {
  const rows = [
    row("a", 4, "2027-12-31"),
    row("b", 3, "2028-03-31"),
    row("c", 6, "2029-12-31"),
  ];
  const p = project(rows);
  assert.deepEqual(
    p.capabilities[0].years.map((y) => y.projected),
    [4, 4, 6, 6, 6],
  );
  assert.equal(p.capabilities[0].targetDate, "2029-12-31");
  assert.equal(p.capabilities[0].years[2].exceedsTarget, true);
  assert.deepEqual(p, project([...rows].reverse()));
});

test("a shared improvement recognizes only capability-specific outcomes, never its blanket ambition", () => {
  const shared = row("shared", 6, "2027-12-31", {
    capabilityIds: ["c", "other"],
    capabilityOutcomes: [
      {
        capabilityId: "c",
        expectedMaturity: 3,
        rationale: "Repeatable control ownership and review evidenced",
      },
    ],
  });
  const p = maturityProjection(
    [cap, { ...cap, id: "other" }],
    [shared],
    [{ id: shared.id, end: "2027-12-31", feasible: true, constraints: [] }],
    periods,
  );
  assert.equal(p.capabilities[0].years[0].projected, 3);
  assert.equal(p.capabilities[1].years[0].projected, 2);
  assert.equal(p.program[0].targetGapClosed, 1);
  delete shared.values.capabilityOutcomes;
  const legacy = maturityProjection(
    [cap],
    [shared],
    [{ id: shared.id, end: "2027-12-31", feasible: true, constraints: [] }],
    periods,
  );
  assert.equal(legacy.capabilities[0].years[0].projected, 2);
});

test("target gap closure excludes above-target gains", () => {
  const p = maturityProjection(
    [{ ...cap, targetLevel: 3 }],
    [row("a", 6, "2027-12-31")],
    [{ id: "a", end: "2027-12-31", feasible: true, constraints: [] }],
    periods,
  );
  assert.equal(p.program[0].targetGapClosed, 1);
  assert.equal(p.program[0].remainingTargetGap, 0);
});
test("unmapped improvements remain valid; baseline-only values and unknown assessments are explicitly disclosed", () => {
  const rows = [row("a", null, "2027-01-01")];
  let p = project(rows);
  assert.equal(p.capabilities[0].years[0].projected, 2);
  assert.match(
    p.capabilities[0].information.join(" "),
    /not a forecast of no advancement/,
  );
  assert.equal(p.capabilities[0].unmapped, 1);
  p = maturityProjection([{ ...cap, currentLevel: null }], rows, [], periods);
  assert.equal(p.program[0].projected, null);
  assert.equal(p.program[0].unassessed, 1);
  assert.equal(p.capabilities[0].years[0].projected, null);
});
test("maturity prerequisites may finish after implementation and need no maturity mapping", () => {
  const rows = [
    row("a", 5, "2027-01-31", { maturityPrerequisiteIds: ["b", "c"] }),
    row("b", null, "2028-03-31"),
    row("c", null, "2029-05-31"),
  ];
  const p = project(rows).capabilities[0];
  assert.equal(p.outcomes[0].date, "2029-05-31");
  assert.deepEqual(
    p.years.map((y) => y.projected),
    [2, 2, 5, 5, 5],
  );
  assert.equal(rows[0].values.endDate, "2027-01-31");
});
test("transitive, missing, self and circular maturity prerequisites are explicit and cannot establish an outcome", () => {
  for (const rows of [
    [row("a", 5, "2027-01-31", { maturityPrerequisiteIds: ["a"] })],
    [row("a", 5, "2027-01-31", { maturityPrerequisiteIds: ["missing"] })],
    [
      row("a", 5, "2027-01-31", { maturityPrerequisiteIds: ["b"] }),
      row("b", null, "2027-01-31", { maturityPrerequisiteIds: ["a"] }),
    ],
  ]) {
    const p = project(rows).capabilities[0];
    assert.equal(p.years[4].projected, 2);
    assert.equal(p.outcomes[0].date, null);
    assert.ok(p.outcomes[0].issues.length > 0);
  }
});
test("feasible staffing and funding completion dates control recognition; omitted/deferred/blocked work never advances early", () => {
  const rows = [row("a", 5, "2030-06-30")];
  assert.deepEqual(
    project(rows).capabilities[0].years.map((y) => y.projected),
    [2, 2, 2, 5, 5],
  );
  const p = project(rows, ["a"]).capabilities[0];
  assert.equal(p.targetDate, null);
  assert.ok(p.outcomes[0].constraints.includes("funding"));
  assert.equal(p.years[4].projected, 2);
  assert.equal(
    maturityProjection([cap], rows, [], periods).capabilities[0].years[4]
      .projected,
    2,
  );
});
test("completed improvements preserve actual assessment and expose unverified expected outcomes", () => {
  const rows = [
      row("a", 5, "2026-01-01", { status: "completed" }),
      row("b", 6, null, { status: "completed" }),
    ],
    before = JSON.stringify({ cap, rows });
  const p = project(rows).capabilities[0];
  assert.equal(p.years[0].projected, 5);
  assert.equal(p.actual, 2);
  assert.ok(p.outcomes.every((o) => o.unverified));
  assert.match(p.outcomes[1].issues.join(" "), /actual completion date/);
  assert.equal(JSON.stringify({ cap, rows }), before);
  const frozen = JSON.parse(JSON.stringify(p));
  rows[0].values.expectedMaturity = 3;
  project(rows);
  assert.deepEqual(p, frozen);
});
test("aggregate projections reuse the unweighted assessed-capability mean and disclose baseline-only coverage", () => {
  const p = maturityProjection(
    [
      cap,
      { ...cap, id: "other", currentLevel: 4 },
      { ...cap, id: "unknown", currentLevel: null },
      { ...cap, id: "out", applicable: false },
    ],
    [row("a", 6, "2027-01-01")],
    [{ id: "a", feasible: true, end: "2027-01-01", constraints: [] }],
    periods,
  );
  assert.equal(p.program[0].projected, 5);
  assert.equal(p.program[0].assessed, 2);
  assert.equal(p.program[0].unassessed, 1);
  assert.equal(p.program[0].baselineOnly, 1);
  assert.equal(p.capabilities.length, 3);
});

test("hundreds of mapped improvements with transitive prerequisites remain deterministic across capability cohorts", () => {
  const caps = Array.from({ length: 45 }, (_, n) => ({ ...cap, id: `c${n}` }));
  const rows = Array.from({ length: 500 }, (_, n) =>
    row(
      `i${String(n).padStart(3, "0")}`,
      (n % 6) + 1,
      `${2027 + (n % 5)}-12-31`,
      {
        capabilityIds: [`c${n % 45}`],
        maturityPrerequisiteIds: n
          ? [`i${String(n - 1).padStart(3, "0")}`]
          : [],
      },
    ),
  );
  const schedule = rows.map((r) => ({
    id: r.id,
    end: r.values.endDate as string,
    feasible: true,
    constraints: [],
  }));
  const start = performance.now(),
    p = maturityProjection(caps, rows, schedule, periods);
  assert.equal(p.capabilities.length, 45);
  assert.equal(p.program.length, 5);
  assert.ok(performance.now() - start < 2000);
  assert.deepEqual(
    p,
    maturityProjection(
      caps,
      [...rows].reverse(),
      [...schedule].reverse(),
      periods,
    ),
  );
});

test("enterprise planned maturity prefers committed completion without funding or approval and includes unmapped assessed capabilities", () => {
  const rows = [row("a", 5, "2027-09-30", { investmentState: "proposed" })];
  const before = JSON.stringify(rows);
  const caps = [cap, { ...cap, id: "baseline", currentLevel: 3 }];
  const forecasts = {
    a: {
      state: "scheduled" as const,
      startQ: 2028 * 4,
      endQ: 2028 * 4,
      desiredEndQ: null,
      varianceQuarters: null,
      reasons: [],
    },
  };
  let p = plannedMaturity(caps, rows, periods, forecasts);
  assert.equal(p.capabilities[0].years[0].projected, 5);
  assert.equal(p.capabilities[0].outcomes[0].date, "2027-09-30");
  assert.equal(p.program[0].projected, 4);
  assert.equal(p.program[0].assessed, 2);
  assert.equal(p.assessedCurrent, 2.5);
  assert.equal(JSON.stringify(rows), before);
  assert.equal(
    maturityProjection(caps, rows, [], periods).capabilities[0].years[0]
      .projected,
    2,
  );
  assert.equal(
    maturityProjection(
      caps,
      rows,
      [{ id: "a", end: "2028-03-31", feasible: true, constraints: [] }],
      periods,
    ).capabilities[0].years[0].projected,
    2,
  );
  rows[0].values.endDate = null;
  p = plannedMaturity(caps, rows, periods, forecasts);
  assert.equal(p.capabilities[0].years[0].projected, 2);
  assert.equal(p.capabilities[0].years[1].projected, 5);
  rows[0].values.endDate = "2027-09-30";
  rows[0].values.maturityPrerequisiteIds = ["prereq"];
  rows.push(row("prereq", null, "2029-01-01"));
  p = plannedMaturity(caps, rows, periods, forecasts);
  assert.equal(p.capabilities[0].years[0].projected, 2);
  assert.equal(p.capabilities[0].years[2].projected, 5);
});
