import assert from "node:assert/strict";
import test from "node:test";
import { validLiveProof } from "../../scripts/assistant-live-proof";
test("a failed refinement cannot pass using the prior conversation's successful outputs", () => {
  const current = {
    continuing: true,
    status: "completed",
    errors: 0,
    beforeVersion: 2,
    afterVersion: 5,
    newModelSteps: 3,
    newSources: 0,
    newResults: 2,
    kinds: [
      "objective",
      "technology",
      "initiative",
      "scenario",
      "scenarioDecisions",
      "position",
    ],
    positions: 2,
    scenarios: 2,
    positionCounts: [0, 2],
    refined: true,
  };
  assert.equal(validLiveProof(current), true);
  assert.equal(validLiveProof({ ...current, status: "failed" }), false);
  assert.equal(
    validLiveProof({
      ...current,
      newModelSteps: 0,
      newResults: 0,
      afterVersion: 2,
    }),
    false,
  );
  assert.equal(validLiveProof({ ...current, positionCounts: [0, 0] }), false);
  assert.equal(validLiveProof({ ...current, refined: false }), false);
});
