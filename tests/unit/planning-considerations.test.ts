import test from "node:test";
import assert from "node:assert/strict";
import { planningConsiderations } from "../../src/lib/domain/planning-considerations";

test("planning considerations explain known messages, group coordination and keep unknown text", () => {
  const result = planningConsiderations([
    "Vendor: participation needs coordination; external completion is not confirmed.",
    "Something new",
    "Data + AI: participation needs coordination; external completion is not confirmed.",
    "Requested completion 2027-09-30 is not achievable; projected 2027-11-30.",
    "Something new",
  ]);
  assert.deepEqual(
    result.map((c) => c.title),
    [
      "Finishes after the requested date",
      "Something new",
      "Outside participation to confirm",
    ],
  );
  assert.equal(result[0].section, "schedule");
  assert.match(result[0].detail!, /2027-11-30/);
  assert.match(result[2].detail!, /Vendor and Data \+ AI need/);
});
