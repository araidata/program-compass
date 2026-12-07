import test from "node:test";
import assert from "node:assert/strict";
import { validatePlanningArchive } from "../../src/lib/domain/planning-archive";
import type { WorkforceData } from "../../src/lib/domain/workforce";
import type { FinanceRow } from "../../src/lib/domain/finance";
const workforce: WorkforceData = {
  positions: [],
  pillars: [{ id: "security", key: "sec", name: "Security" }],
  ownership: [],
};
const scenario = (assumptions?: string): FinanceRow => ({
  id: "s",
  kind: "scenario",
  revision: "r",
  values: {
    startYear: 2027,
    ...(assumptions === undefined ? {} : { assumptions }),
  },
});
test("restored planning boundaries use restored hierarchy and reject orphaned scope references", () => {
  assert.equal(
    validatePlanningArchive(workforce, { rows: [scenario()] }),
    null,
  );
  assert.match(
    validatePlanningArchive(
      {
        ...workforce,
        configuration: {
          capacity: {
            gross_hours: null,
            holidays: null,
            vacation: null,
            sick: null,
            training: null,
            administration: null,
          },
          budget: {},
          context: {},
          defaultPlanningBoundary: { kind: "team", id: "missing" },
        },
      },
      { rows: [] },
    )!,
    /not found/i,
  );
  assert.equal(
    validatePlanningArchive(workforce, {
      rows: [
        scenario(
          JSON.stringify({
            planningBoundary: { kind: "pillar", id: "security" },
          }),
        ),
      ],
    }),
    null,
  );
  assert.match(
    validatePlanningArchive(workforce, {
      rows: [
        scenario(
          JSON.stringify({
            planningBoundary: {
              kind: "enterprise",
              sharedPositions: [{ positionId: "missing", allocation: 0.5 }],
            },
          }),
        ),
      ],
    })!,
    /not found/i,
  );
  assert.match(
    validatePlanningArchive(null, {
      rows: [
        scenario(
          JSON.stringify({
            planningBoundary: { kind: "pillar", id: "security" },
          }),
        ),
      ],
    })!,
    /workforce/i,
  );
});
test("restore validates dated funding and targets against saved duration while preserving legacy five", () => {
  const target: FinanceRow = {
    id: "t",
    kind: "target",
    revision: "r",
    values: { scenarioId: "s", year: 2030 },
  };
  for (const kind of ["target", "budget"] as const) {
    const dated = { ...target, kind, values: { ...target.values } };
    assert.equal(
      validatePlanningArchive(workforce, { rows: [scenario(), dated] }),
      null,
    );
    assert.match(
      validatePlanningArchive(workforce, {
        rows: [scenario(JSON.stringify({ horizonYears: 3 })), dated],
      })!,
      /horizon/i,
    );
    dated.values.year = 2029;
    assert.equal(
      validatePlanningArchive(workforce, {
        rows: [scenario(JSON.stringify({ horizonYears: 3 })), dated],
      }),
      null,
    );
  }
});
