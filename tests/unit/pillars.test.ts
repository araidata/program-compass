import assert from "node:assert/strict";
import test from "node:test";
import {
  configuredPillars,
  parsePillar,
  pillars,
  withScope,
} from "../../src/lib/pillars";
test("configured pillar names retain stable scope links without inventing missing pillars", () => {
  const options = configuredPillars([{ key: "grc", name: "Governance" }]);
  assert.deepEqual(options, [
    { id: "grc", name: "Governance", short: "Governance" },
  ]);
  assert.equal(parsePillar("grc", options)?.name, "Governance");
  assert.equal(parsePillar("secops", options), null);
  assert.equal(
    withScope("/roadmap?mode=timeline", options[0]),
    "/roadmap?mode=timeline&pillar=grc",
  );
});
test("changing pillar preserves existing filters and fragments", () => {
  assert.equal(
    withScope("/capabilities?view=performance&q=test#table", pillars[2]),
    "/capabilities?view=performance&q=test&pillar=grc#table",
  );
  assert.equal(
    withScope("/capabilities?view=gaps&pillar=grc", null),
    "/capabilities?view=gaps",
  );
});
