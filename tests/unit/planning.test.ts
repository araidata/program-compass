import test from "node:test";
import { defaultMethodValues } from "../../src/lib/domain/methods";
import { newPlanningValues } from "../../src/lib/domain/planning-defaults";
import assert from "node:assert/strict";
import {
  dependencyCycle,
  projectedLevel,
  planningSchemas,
  type PlanningRow,
} from "../../src/lib/domain/planning";
test("clearing an explicit single-capability outcome also clears its legacy forecast fallback", () => {
  const values = planningSchemas.initiative.parse({
    ...newPlanningValues("initiative", defaultMethodValues, "2027-01-01"),
    title: "Clear outcome",
    capabilityIds: ["c"],
    expectedMaturity: 5,
    capabilityOutcomes: [
      {
        capabilityId: "c",
        expectedMaturity: null,
        rationale: "No forecast agreed",
      },
    ],
  });
  assert.equal(values.expectedMaturity, null);
});
test("dependency validation rejects self and indirect cycles", () => {
  assert.equal(
    dependencyCycle(
      [
        { id: "a", dependencies: ["b"] },
        { id: "b", dependencies: [] },
      ],
      "b",
      ["a"],
    ),
    true,
  );
  assert.equal(dependencyCycle([], "a", ["a"]), true);
  assert.equal(
    dependencyCycle([{ id: "a", dependencies: [] }], "b", ["a"]),
    false,
  );
});
test("dated enterprise projections use absolute expected levels and ignore legacy uplift", () => {
  const row = (
    id: string,
    expectedMaturity: number | null,
    status = "planned",
    endDate: string | null = "2027-06-01",
  ): PlanningRow => ({
    id,
    revision: "fixture",
    kind: "initiative",
    values: {
      title: id,
      investmentState: "approved",
      capabilityIds: ["c"],
      status,
      expectedMaturity,
      endDate,
    },
    uplifts: [{ capabilityId: "c", uplift: 6, rationale: "Preserved" }],
  });
  const rows = [
    row("a", 3),
    row("b", 4),
    row("blocked", 6, "blocked"),
    row("undated", 6, "planned", null),
    row("unmapped", null),
  ];
  assert.equal(projectedLevel(2, rows, "c", "2027-12-31"), 4);
  assert.equal(projectedLevel(0, rows, "c", "2027-12-31"), 4);
  assert.equal(projectedLevel(5, rows, "c", "2027-12-31"), 5);
  assert.equal(projectedLevel(null, rows, "c", "2027-12-31"), null);
  assert.equal(projectedLevel(2, rows, "c", "2027-01-01"), 2);
});

test("planning issues need only a title and valid dates", () => {
  const v = {
    title: "Deficiency",
    description: null,
    source: null,
    consequence: null,
    ownerId: null,
    openedDate: "2026-01-01",
    dueDate: null,
    status: "open",
    capabilityIds: [],
    initiativeIds: [],
  };
  const parsed = planningSchemas.issue.safeParse(v);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data?.description, "");
  assert.equal(
    planningSchemas.issue.safeParse({ ...v, title: " " }).success,
    false,
  );
  assert.equal(
    planningSchemas.issue.safeParse({ ...v, openedDate: null }).success,
    true,
  );
  assert.equal(
    planningSchemas.issue.safeParse({ ...v, dueDate: "2025-12-31" }).success,
    false,
  );
});

test("absolute outcomes remain blocked despite historical eligibility settings and never lower actual maturity", () => {
  const row: PlanningRow = {
    id: "i",
    kind: "initiative",
    revision: "fixture",
    values: {
      investmentState: "proposed",
      capabilityIds: ["c"],
      expectedMaturity: 6,
      status: "blocked",
      endDate: "2027-01-01",
    },
    uplifts: [{ capabilityId: "c", uplift: 4, rationale: "provisional" }],
  };
  assert.equal(projectedLevel(2, [row], "c", "2027-12-31"), 2);
  const methods = {
    ...defaultMethodValues,
    projectionRequiresApproval: false,
    projectionStatuses: ["blocked" as const],
    projectionCap: 3,
  };
  assert.equal(projectedLevel(2, [row], "c", "2027-12-31", methods), 2);
  assert.equal(projectedLevel(4, [row], "c", "2027-12-31", methods), 4);
});
