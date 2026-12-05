import assert from "node:assert/strict";
import test from "node:test";
import {
  planningAccountability,
  planningSchemas,
} from "../../src/lib/domain/planning";
import { newPlanningValues } from "../../src/components/planning/planning-fields";
import { defaultMethodValues } from "../../src/lib/domain/methods";
test("planning accountability uses a stable position identity and does not infer an owner from text", () => {
  const values = newPlanningValues(
    "initiative",
    defaultMethodValues,
    "2026-12-04",
  );
  values.title = "Improve capacity";
  assert.equal(
    planningAccountability({ ...values, ownerId: "slot-2" }, [
      { id: "slot-1", label: "Architect · slot 1" },
      { id: "slot-2", label: "Architect · slot 2" },
    ]),
    "Architect · slot 2",
  );
  assert.equal(planningAccountability({ ...values, ownerId: null }, []), null);
  assert.equal(
    planningSchemas.initiative.safeParse({
      ...values,
      accountableTitle: "Unlinked title",
    }).success,
    false,
  );
});
