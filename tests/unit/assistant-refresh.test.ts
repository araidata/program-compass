import assert from "node:assert/strict";
import test from "node:test";
import { refreshDraftPlanning } from "../../src/lib/domain/assistant-refresh";
import { evaluateProposal } from "../../src/lib/domain/assistant-evaluation";
import {
  orderProposalOperations,
  resolveProposalReferences,
} from "../../src/lib/domain/assistant-proposals";
import { defaultMethods } from "../../src/lib/domain/methods";
import { emptyWorkforceConfiguration } from "../../src/lib/domain/workforce-configuration";
import type {
  AssistantSnapshot,
  ProposalBatch,
} from "../../src/lib/domain/assistant";

function fixture(): AssistantSnapshot {
  return {
    finance: {
      rows: [],
      methods: [
        {
          ...defaultMethods,
          id: "corrected",
          values: { ...defaultMethods.values, fiscalStartMonth: 10 },
        },
      ],
    },
    planning: {
      rows: [],
      options: {
        functions: [],
        capabilities: [],
        positions: [],
        objectives: [],
      },
    },
    context: { positions: [], objectives: [], profile: null, threats: [] },
    capabilities: [],
    workforce: {
      positions: [],
      ownership: [],
      pillars: [{ id: "security", key: "secops", name: "Security" }],
      teams: [],
      configuration: {
        ...emptyWorkforceConfiguration,
        defaultPlanningBoundary: { kind: "pillar", id: "security" },
      },
      defaultProductiveHours: 1500,
    },
  };
}
const batch: ProposalBatch = {
  version: 7,
  operations: [
    {
      id: "plan",
      kind: "scenario",
      recordId: null,
      createId: "00000000-0000-4000-8000-000000000001",
      dependsOn: [],
      values: {
        title: "Retain this strategy",
        startYear: 2027,
        source: "Preserve narrative",
        methodVersionId: "old",
        fiscalStartMonth: 1,
      },
    },
    {
      id: "selection",
      kind: "scenarioDecisions",
      recordId: "draft:plan",
      dependsOn: ["plan"],
      values: {
        items: [],
        assumptions: JSON.stringify({ scheduling: { improvements: {} } }),
      },
    },
    {
      id: "other",
      kind: "objective",
      recordId: null,
      dependsOn: [],
      values: { title: "Preserve this proposal" },
    },
  ],
};
test("deliberate refresh preserves draft identities, narrative, graph and input while recalculating three fiscal years", () => {
  const s = fixture(),
    before = JSON.stringify({ s, batch });
  const refreshed = refreshDraftPlanning(s, batch, { horizonYears: 3 });
  assert.equal(refreshed.version, 8);
  assert.equal(refreshed.operations[0].createId, batch.operations[0].createId);
  assert.equal(refreshed.operations[0].values.source, "Preserve narrative");
  assert.deepEqual(refreshed.operations[1].dependsOn, ["plan"]);
  assert.deepEqual(refreshed.operations[2], batch.operations[2]);
  const result = evaluateProposal(s, refreshed).scenarios[0];
  assert.equal(result.methodVersionId, "corrected");
  assert.equal(result.start, "2026-10-01");
  assert.equal(result.end, "2029-09-30");
  assert.equal(result.annual.length, 3);
  assert.deepEqual(result.planningBoundary, { kind: "pillar", id: "security" });
  assert.equal(JSON.stringify({ s, batch }), before);
});
test("refresh rejects saved targets and invalid selection or duration without rewriting them", () => {
  const s = fixture();
  const saved = {
    ...batch,
    operations: [{ ...batch.operations[0], recordId: "saved" }],
  };
  assert.throws(
    () => refreshDraftPlanning(s, saved, { horizonYears: 3 }),
    /unsaved/i,
  );
  assert.throws(
    () => refreshDraftPlanning(s, batch, { horizonYears: 0 }),
    /horizon/i,
  );
  assert.throws(
    () =>
      refreshDraftPlanning(s, batch, {
        horizonYears: 3,
        scenarioOperationIds: ["missing"],
      }),
    /unsaved/i,
  );
});
test("new AI scenarios freeze the configured boundary and explicit horizon", () => {
  const result = evaluateProposal(fixture(), {
    version: 1,
    operations: [
      {
        ...batch.operations[0],
        values: {
          title: "Three years",
          startYear: 2027,
          assumptions: JSON.stringify({ horizonYears: 3 }),
        },
      },
    ],
  }).scenarios[0];
  assert.equal(result.annual.length, 3);
  assert.deepEqual(result.planningBoundary, { kind: "pillar", id: "security" });
});

test("AI decisions reject funding outside a three-year scenario instead of hiding it", () => {
  const s = fixture();
  assert.throws(
    () =>
      evaluateProposal(s, {
        version: 1,
        operations: [
          {
            ...batch.operations[0],
            values: {
              title: "Three",
              startYear: 2027,
              assumptions: JSON.stringify({ horizonYears: 3 }),
            },
          },
          {
            ...batch.operations[1],
            values: {
              budgets: [
                {
                  title: "Outside",
                  scenarioId: "draft:plan",
                  year: 2030,
                  amount: "100.00",
                  source: "",
                },
              ],
            },
          },
        ],
      }),
    /funding year|horizon/i,
  );
});

test("refresh keeps decisions as patches and does not inject parent legacy defaults", () => {
  const original = structuredClone(batch);
  original.operations[0].values.assumptions = JSON.stringify({
    perspective: "approved",
    budgetIds: ["retained"],
  });
  delete original.operations[1].values.assumptions;
  const refreshed = refreshDraftPlanning(fixture(), original, {
    horizonYears: 3,
  });
  const patch = JSON.parse(String(refreshed.operations[1].values.assumptions));
  assert.equal(patch.perspective, undefined);
  assert.equal(patch.budgetIds, undefined);
  assert.deepEqual(
    JSON.parse(String(refreshed.operations[0].values.assumptions)).budgetIds,
    ["retained"],
  );
});

test("explicit shared draft positions keep dependency and reserved identity through serialized assumptions", () => {
  const role = {
    id: "shared",
    kind: "position" as const,
    recordId: null,
    dependsOn: [],
    values: { title: "Shared role" },
  };
  const scenario = {
    ...batch.operations[0],
    values: {
      title: "Shared plan",
      assumptions: JSON.stringify({
        planningBoundary: {
          kind: "pillar",
          id: "security",
          sharedPositions: [{ positionId: "draft:shared", allocation: 0.25 }],
        },
      }),
    },
  };
  const graph = { version: 1, operations: [scenario, role] };
  assert.deepEqual(
    orderProposalOperations(graph).map((o) => o.id),
    ["shared", "plan"],
  );
  assert.throws(() => orderProposalOperations(graph, ["plan"]), /required/);
  const resolved = resolveProposalReferences(scenario, {
    shared: "reserved-position",
  });
  assert.equal(
    JSON.parse(String(resolved.values.assumptions)).planningBoundary
      .sharedPositions[0].positionId,
    "reserved-position",
  );
});
