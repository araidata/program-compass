import assert from "node:assert/strict";
import test from "node:test";
import {
  configuredPillars,
  parsePillar,
  withScope,
} from "../../src/lib/pillars";
test("configured pillar names retain stable scope links without inventing missing pillars", () => {
  const options = configuredPillars([{ key: "grc", name: "Governance" }]);
  assert.deepEqual(options, [
    { id: "grc", name: "Governance", short: "Governance" },
  ]);
  assert.equal(parsePillar("grc", options)?.name, "Governance");
  assert.throws(() => parsePillar("secops", options), /Unknown pillar/);
  assert.equal(parsePillar(null, options), null);
  assert.equal(
    withScope("/roadmap?mode=timeline", options[0]),
    "/roadmap?mode=timeline&pillar=grc",
  );
});
test("changing pillar preserves existing filters and fragments", () => {
  assert.equal(
    withScope(
      "/capabilities?view=performance&q=test#table",
      configuredPillars([{ key: "grc", name: "Governance" }])[0],
    ),
    "/capabilities?view=performance&q=test&pillar=grc#table",
  );
  assert.equal(
    withScope("/capabilities?view=gaps&pillar=grc", null),
    "/capabilities?view=gaps",
  );
});

test("every saved pillar and parent identity survives duplicate labels and renames", () => {
  const records = [
    {
      id: "p1",
      key: "information-security",
      name: "Shared label",
      departmentId: "d1",
    },
    { id: "p2", key: "custom", name: "Shared label", departmentId: "d2" },
  ];
  const options = configuredPillars(records);
  assert.equal(options.length, 2);
  assert.equal(options[0].recordId, "p1");
  assert.equal(options[1].departmentId, "d2");
  assert.equal(parsePillar("custom", options)?.id, "custom");
  assert.equal(
    configuredPillars([{ ...records[0], name: "Renamed" }])[0].id,
    options[0].id,
  );
  assert.throws(() => parsePillar("unknown", options), /Unknown pillar/);
});

test("ambiguous repeated scope never defaults to Enterprise", () => {
  assert.throws(() => parsePillar(["missing", "missing"], []), /scope/i);
});
