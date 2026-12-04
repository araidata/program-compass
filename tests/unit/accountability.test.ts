import assert from "node:assert/strict";
import test from "node:test";
import {
  planningAccountability,
  planningSchemas,
} from "../../src/lib/domain/planning";
import { newPlanningValues } from "../../src/components/planning/planning-fields";
import { defaultMethodValues } from "../../src/lib/domain/methods";

test("initiative accountability permits a title before a person and retains both", () => {
  const values = newPlanningValues(
    "initiative",
    defaultMethodValues,
    "2026-12-04",
  );
  values.title = "Improve capacity";
  const titleOnly = planningSchemas.initiative.parse({
    ...values,
    accountableTitle: "  Security Operations Manager  ",
  });
  assert.equal(
    planningAccountability(titleOnly, []),
    "Security Operations Manager",
  );
  assert.equal(
    planningAccountability({ ...titleOnly, ownerId: "person" }, [
      { id: "person", label: "Alex" },
    ]),
    "Alex · Security Operations Manager",
  );
  assert.equal(
    planningSchemas.initiative.parse({ ...values, accountableTitle: null })
      .accountableTitle,
    "",
  );
  assert.equal(planningAccountability(values, []), null);
  assert.equal(
    planningSchemas.initiative.safeParse({
      ...values,
      accountableTitle: "x".repeat(151),
    }).success,
    false,
  );
});
