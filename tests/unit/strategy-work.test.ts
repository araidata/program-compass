import test from "node:test";
import assert from "node:assert/strict";
import {
  byTarget,
  periodLabel,
  targetYear,
  workColumns,
} from "../../src/lib/domain/strategy-work";
import type { PlanningData } from "../../src/lib/domain/planning";

const options = {
  pillars: [
    { id: "is", label: "Information Security" },
    { id: "io", label: "Infrastructure & Operations" },
    { id: "sd", label: "Software Engineering & Digital" },
    { id: "hr", label: "Human Resources" },
  ],
  teams: [
    ["a", "Information Security · Architecture", "is"],
    ["e", "Information Security · Engineering", "is"],
    ["s", "Information Security · Security Operations", "is"],
    ["g", "Information Security · Governance, Risk & Compliance", "is"],
    ["l", "Information Security · IT Security Leadership", "is"],
    ["n", "Infrastructure & Operations · Network + Telecom", "io"],
    ["q", "Software Engineering & Digital · GIS", "sd"],
  ].map(([id, label, pillarId]) => ({
    id,
    label,
    pillarId,
    name: label.split(" · ")[1],
    active: true,
  })),
} as unknown as PlanningData["options"];

test("security teams keep their own column and partner departments share one", () => {
  const { keyOf, columns } = workColumns(options, [], ["l"]);
  assert.deepEqual(
    ["a", "e", "s", "g", "l", "n", "q"].map((teamId) => keyOf({ teamId })),
    ["arch", "eng", "ops", "grc", "lead", "infra", "sw"],
  );
  assert.equal(columns.length, 8);
  assert.equal(
    columns.find((c) => c.key === "lead")!.name,
    "IT Security Leadership",
  );
});

test("pillar pools and unrecognised teams are always counted somewhere", () => {
  const { keyOf } = workColumns(options);
  assert.equal(keyOf({ pillarId: "io" }), "infra");
  assert.equal(keyOf({ pillarId: "hr" }), "lead");
  assert.equal(keyOf({ teamId: "unknown" }), "lead");
  assert.equal(keyOf({}), "lead");
  const mixed = workColumns(
    {
      ...options,
      teams: [
        ...options.teams!,
        { id: "h", label: "Human Resources", pillarId: "hr", active: true },
      ],
    },
    [],
    ["l", "h"],
  );
  assert.equal(
    mixed.columns.find((c) => c.key === "lead")!.name,
    "Other teams",
  );
});

test("objectives read in due order, whatever the spacing of their period", () => {
  const list = [
    { title: "D", targetPeriod: null },
    { title: "C", targetPeriod: "FY 2028", priority: 5 },
    { title: "B", targetPeriod: "FY2027" },
    { title: "A", targetPeriod: "Q2 2027" },
  ];
  assert.deepEqual(
    list.sort(byTarget).map((o) => o.title),
    ["A", "B", "C", "D"],
  );
  assert.equal(targetYear("FY 2028"), "2028");
  assert.equal(periodLabel("FY2028"), "FY 2028");
  assert.equal(periodLabel(null), "Not set");
});
