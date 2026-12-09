import assert from "node:assert/strict";
import test from "node:test";
import {
  objectiveCapabilities,
  contextInput,
  threatInput,
} from "../../src/lib/domain/context";
test("legacy direct objective-domain links do not determine current impacts", () => {
  const o = { id: "o", capabilityIds: ["a", "a"] } as Parameters<
    typeof objectiveCapabilities
  >[0];
  assert.deepEqual(objectiveCapabilities(o), []);
});
test("context rejects duplicate links, invented fields and out-of-range estimates", () => {
  const input = {
    kind: "threat",
    values: {
      title: "Disruption",
      scenario: "Business service disruption",
      basis: "Organizational estimate for investment prioritization",
      active: true,
      likelihood: 3,
      impact: 5,
      objectiveIds: [],
      capabilityIds: ["a"],
    },
  };
  assert.equal(threatInput.safeParse(input.values).success, true);
  for (const patch of [
    { capabilityIds: ["a", "a"] },
    { likelihood: 0 },
    { impact: 6 },
    { riskAcceptance: true },
  ])
    assert.equal(
      threatInput.safeParse({ ...input.values, ...patch }).success,
      false,
    );
});

test("retired threat writes are rejected", () => {
  assert.equal(
    contextInput.safeParse({ kind: "threat", values: {} }).success,
    false,
  );
});
