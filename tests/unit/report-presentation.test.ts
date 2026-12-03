import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPresentation,
  formatMoney,
  readableDate,
} from "../../src/lib/domain/report-presentation";
import { buildReport } from "../../src/lib/domain/reports";
import { defaultMethods } from "../../src/lib/domain/methods";
import type { SnapshotDataset } from "../../src/lib/server/snapshots";
import type { CapabilityView } from "../../src/lib/domain/capabilities";

const capability: CapabilityView = {
  id: "c1",
  code: "GV.01",
  groupCode: "GV",
  name: "Governance",
  description: null,
  applicable: true,
  currentLevel: 2,
  targetLevel: 4,
  confidence: null,
  rationale: null,
  reviewState: "draft",
  targetDate: null,
  accountableFunctionId: null,
  accountableFunctionName: null,
  assessedAt: null,
  assessedByName: null,
  pillarKeys: ["grc"],
  indicators: [],
};
function fixture(): SnapshotDataset {
  return {
    version: 2,
    capturedAt: "2026-12-02T18:00:00Z",
    methods: defaultMethods,
    capabilities: [
      capability,
      { ...capability, id: "c2", code: "GV.02", currentLevel: null },
    ],
    context: null,
    workforce: { people: [], positions: [], ownership: [], pillars: [] },
    planning: {
      rows: [
        {
          id: "i1",
          kind: "initiative",
          revision: "r1",
          uplifts: [
            { capabilityId: "c1", uplift: 1, rationale: "Synthetic estimate" },
          ],
          values: {
            title: "Priority investment",
            priority: 1,
            ownerId: null,
            startDate: "2027-01-01",
            endDate: "2027-06-30",
            capabilityIds: ["c1"],
            investmentState: "approved",
            status: "planned",
            dependencyIds: [],
            positionIds: [],
            technologyIds: [],
            requirementIds: [],
            outcomes: "Improve governance",
            justification: "Close gap",
            deferral: "Gap persists",
            oneTimeCost: null,
            recurringCost: null,
            currency: "USD",
          },
        },
      ],
      options: {
        people: [],
        functions: [],
        positions: [],
        capabilities: [],
        requirements: [],
        objectives: [],
      },
    },
    alignment: { frameworks: [], requirements: [], people: [] },
    finance: {
      methods: [defaultMethods],
      rows: [
        {
          id: "s1",
          kind: "scenario",
          revision: "r1",
          values: {
            title: "Synthetic plan",
            kind: "existing-funding",
            source: "Test basis",
            methodVersionId: defaultMethods.id,
            startYear: 2027,
            fiscalStartMonth: 1,
            currency: "USD",
            active: true,
          },
        },
        {
          id: "m1",
          kind: "item",
          revision: "r1",
          values: {
            title: "Member",
            scenarioId: "s1",
            initiativeId: "i1",
            positionId: null,
            technologyId: null,
            included: true,
            startDate: null,
            endDate: null,
            source: "Test",
            deferral: "Gap persists",
          },
        },
        {
          id: "cost1",
          kind: "cost",
          revision: "r1",
          values: {
            title: "Sourced annual expense",
            identity: "additional:test",
            initiativeId: "i1",
            positionId: null,
            technologyId: null,
            capabilityId: null,
            component: "additional",
            category: "operating",
            frequency: "annual",
            amount: "0.10",
            currency: "USD",
            startDate: "2027-01-01",
            endDate: null,
            escalationPercent: 0,
            baseline: false,
            saving: false,
            source: "Test quote",
            active: true,
          },
        },
      ],
    },
    references: null,
    functionOptions: [],
    history: [],
  };
}
const options = {
  scope: null,
  pack: "management" as const,
  year: 2027,
  scenarioId: "s1",
};
test("presentation reconciles exact amounts with authoritative report and leaves source data unchanged", () => {
  const data = fixture();
  const before = JSON.stringify(data);
  const model = buildPresentation(data, options);
  const source = buildReport(data, options);
  assert.deepEqual(
    model.annual.map((a) => a.total),
    source.financial!.annual.map((a) => a.total),
  );
  assert.equal(model.total, "0.30");
  for (const year of model.annual) {
    assert.equal(
      year.categories.find((c) => c.name === "operating")?.amount,
      "0.10",
    );
  }
  assert.equal(JSON.stringify(data), before);
});
test("projections keep a stable assessed cohort and never turn unknown maturity into zero", () => {
  const model = buildPresentation(fixture(), options);
  assert.equal(model.cohortCount, 1);
  assert.equal(model.trajectory[0].projected, 3);
  assert.equal(model.summary.unassessed, 1);
  assert.equal(model.summary.averageCurrent, 2);
  assert.equal(model.priorities.length, 1);
});
test("missing scenario and legacy captures expose unavailable modules rather than live fallbacks", () => {
  const data = fixture();
  delete data.finance;
  delete data.planning;
  delete data.alignment;
  data.workforce = null;
  const model = buildPresentation(data, { ...options, scenarioId: null });
  assert.equal(model.total, null);
  assert.equal(model.complete, false);
  assert.equal(model.hasCosts, false);
  assert.deepEqual(model.annual, []);
  assert.ok(model.missingModules.includes("finance"));
  assert.deepEqual(model.priorities, []);
});
test("incomplete costs and unselected investments remain disclosed and excluded appropriately", () => {
  const data = fixture();
  data.finance!.rows.find((r) => r.id === "cost1")!.values.amount = null;
  const incomplete = buildPresentation(data, options);
  assert.equal(incomplete.complete, false);
  assert.equal(incomplete.annual[0].incomplete, true);
  data.finance!.rows.find((r) => r.id === "m1")!.values.included = false;
  assert.equal(buildPresentation(data, options).priorities.length, 0);
});
test("presentation formatting preserves large exact decimals, negative values and unavailable dates", () => {
  assert.equal(
    formatMoney("12345678901234567.89", "USD"),
    "USD 12,345,678,901,234,567.89",
  );
  assert.equal(formatMoney("-0.10", "USD"), "−USD 0.10");
  assert.equal(formatMoney(null, "USD"), "Not available");
  assert.equal(readableDate("invalid"), "Not available");
  assert.equal(readableDate("2027-01-01"), "Jan 1, 2027");
  assert.equal(readableDate("2026-12-03T00:30:00Z"), "Dec 2, 2026");
});
test("executive priorities honor the application's 5-highest priority scale", () => {
  const data = fixture();
  const original = data.planning!.rows[0];
  original.values.priority = 3;
  data.planning!.rows.push(
    {
      ...original,
      id: "high",
      values: { ...original.values, title: "Highest priority", priority: 5 },
    },
    {
      ...original,
      id: "low",
      values: { ...original.values, title: "Lowest priority", priority: 1 },
    },
  );
  const model = buildPresentation(data, { ...options, scenarioId: null });
  assert.equal(model.priorities[0].id, "high");
  assert.equal(model.priorities.at(-1)?.id, "low");
});
