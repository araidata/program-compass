import test from "node:test";
import assert from "node:assert/strict";
import {
  orderProposalOperations,
  resolveProposalReferences,
  laborBasis,
} from "../../src/lib/domain/assistant-proposals";
import type { ProposalOperation } from "../../src/lib/domain/assistant";
const position: ProposalOperation = {
  id: "lead",
  kind: "position",
  recordId: null,
  dependsOn: [],
  values: { title: "Incident lead" },
};
const initiative: ProposalOperation = {
  id: "response",
  kind: "initiative",
  recordId: null,
  dependsOn: [],
  values: { ownerId: "draft:lead", description: "draft:lead" },
};
test("selective acceptance infers typed links, orders prerequisites and rejects incomplete selections", () => {
  const graph = { version: 1, operations: [initiative, position] };
  assert.deepEqual(
    orderProposalOperations(graph).map((o) => o.id),
    ["lead", "response"],
  );
  assert.throws(() => orderProposalOperations(graph, ["response"]), /lead/);
  assert.throws(() => orderProposalOperations(graph, ["missing"]), /missing/);
  const resolved = resolveProposalReferences(initiative, {
    lead: "real-position",
  });
  assert.equal(resolved.values.ownerId, "real-position");
  assert.equal(resolved.values.description, "draft:lead");
  assert.throws(() => resolveProposalReferences(initiative, {}), /lead/);
});
test("rejects duplicate IDs, duplicate native targets and explicit cycles", () => {
  for (const [ops, error] of [
    [[position, position], /duplicate/i],
    [
      [
        { ...position, recordId: "p" },
        { ...position, id: "second", recordId: "p" },
      ],
      /duplicate/i,
    ],
    [[initiative, { ...position, dependsOn: ["response"] }], /cycle/i],
  ] as [ProposalOperation[], RegExp][])
    assert.throws(
      () => orderProposalOperations({ version: 1, operations: [...ops] }),
      error,
    );
});
test("decision assumptions map draft initiative keys without changing evidence text", () => {
  const op: ProposalOperation = {
    id: "choices",
    kind: "scenarioDecisions",
    recordId: "draft:plan",
    dependsOn: [],
    values: {
      assumptions: JSON.stringify({
        scheduling: { improvements: { "draft:response": { priority: 4 } } },
      }),
      items: [
        {
          initiativeId: "draft:response",
          scenarioId: "draft:plan",
          source: "draft:plan",
        },
      ],
    },
  };
  const updated = resolveProposalReferences(op, { response: "i1", plan: "s1" });
  assert.equal(updated.recordId, "s1");
  assert.deepEqual(
    JSON.parse(String(updated.values.assumptions)).scheduling.improvements,
    { i1: { priority: 4 } },
  );
  assert.deepEqual(updated.values.items, [
    { initiativeId: "i1", scenarioId: "s1", source: "draft:plan" },
  ]);
});
test("estimate evidence becomes stale when native labor or recurring work changes", () => {
  const hours = {
    teamId: "team",
    positionId: "p",
    hours: 10,
    startDate: null,
    endDate: null,
    notes: "",
    role: "Engineer",
  };
  const basis = laborBasis(
    { effortHours: 10, teamId: "team", recurringHoursPerMonth: 2 },
    [hours],
  );
  assert.notEqual(
    basis,
    laborBasis({ effortHours: 10, teamId: "team", recurringHoursPerMonth: 2 }, [
      { ...hours, recurringHoursPerMonth: 0 },
    ]),
  );
  assert.notEqual(
    basis,
    laborBasis({ effortHours: 10, teamId: "team", recurringHoursPerMonth: 3 }, [
      hours,
    ]),
  );
  assert.notEqual(
    basis,
    laborBasis({ effortHours: 10, teamId: "team", recurringHoursPerMonth: 2 }, [
      { ...hours, positionId: "p2" },
    ]),
  );
  assert.equal(
    basis,
    laborBasis({ effortHours: 10, teamId: "team", recurringHoursPerMonth: 2 }, [
      { ...hours, role: "Retitled" },
    ]),
  );
});

test("selection order cannot reorder independent native commands after evaluation", () => {
  const independent = { ...initiative, values: { title: "Independent" } };
  const graph = { version: 2, operations: [independent, position] };
  assert.deepEqual(
    orderProposalOperations(graph, [position.id, independent.id]).map(
      (o) => o.id,
    ),
    ["response", "lead"],
  );
});

test("refinement updates the creation operation; only decisions can target a draft scenario", () => {
  const kinds = [
    "capability",
    "issue",
    "initiative",
    "technology",
    "objective",
    "position",
    "bau",
    "scenario",
    "budgetLine",
  ] as const;
  for (const kind of kinds) {
    const create = { ...position, kind };
    assert.throws(
      () =>
        orderProposalOperations({
          version: 1,
          operations: [
            create,
            { ...create, id: "patch", recordId: "draft:lead" },
          ],
        }),
      /refine the original creation/i,
    );
  }
});
