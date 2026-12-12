import test from "node:test";
import assert from "node:assert/strict";
import { ownerChoices } from "../../src/components/capabilities/deficiencies-tab";

const positions = [
  { id: "p1", label: "Security Engineer", hint: "Engineering", teamId: "eng" },
  {
    id: "p2",
    label: "Identity Architect",
    hint: "Architecture",
    teamId: "arch",
  },
  { id: "p3", label: "Analyst", hint: "SecOps", teamId: "ops" },
  {
    id: "p4",
    label: "Old seat",
    hint: "Architecture",
    teamId: "arch",
    status: "eliminated",
  },
  { id: "p5", label: "Lead", hint: "Leadership", teamId: "lead" },
];

test("owner choices put teams on the domain's initiatives first and drop eliminated seats", () => {
  const choices = ownerChoices(positions, [
    {
      values: {
        teamId: "arch",
        teamEfforts: [{ teamId: null, positionId: "p3" }],
      },
    },
  ]);
  assert.deepEqual(
    choices.map((c) => [c.id, c.group]),
    [
      ["p2", "On this domain's initiatives"],
      ["p3", "On this domain's initiatives"],
      ["p1", "All positions"],
      ["p5", "All positions"],
    ],
  );
});

test("owner choices have no groups when the domain has no staffed initiatives", () => {
  const choices = ownerChoices(positions, []);
  assert.equal(choices.length, 4);
  assert.ok(choices.every((c) => c.group === undefined));
});
