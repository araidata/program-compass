import test from "node:test";
import assert from "node:assert/strict";
import { planningFields } from "../../src/components/planning/planning-fields";
import type { PlanningData } from "../../src/lib/domain/planning";

test("improvements keep capability associations without automated maturity configuration", () => {
  const fields = planningFields("initiative", {
    rows: [],
    options: { positions: [], capabilities: [], teams: [], functions: [] },
  } as unknown as PlanningData);
  assert.ok(fields.some((f) => f.key === "capabilityIds"));
  assert.ok(fields.some((f) => f.key === "outcomes"));
  for (const key of [
    "expectedMaturity",
    "capabilityOutcomes",
    "maturityPrerequisiteIds",
    "maturityRationale",
  ])
    assert.equal(
      fields.some((f) => f.key === key),
      false,
      key,
    );
});
