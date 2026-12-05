import assert from "node:assert/strict";
import { test } from "node:test";
import { standardCapabilities } from "../../src/lib/domain/capability-catalogue";
import { maturityLevels, isLevel } from "../../src/lib/domain/maturity";
import { capabilityUpdateSchema } from "../../src/lib/validation";
import {
  distribution,
  gap,
  summarize,
  type CapabilityView,
} from "../../src/lib/domain/capabilities";
const topic = (partial: Partial<CapabilityView>): CapabilityView => ({
  id: "c",
  code: "GV.01",
  groupCode: "GV",
  name: "Capability",
  description: null,
  applicable: true,
  currentLevel: null,
  targetLevel: null,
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
  ...partial,
});
test("approved catalogue has exact groups and independent architecture, privileged access and AI scopes", () => {
  assert.equal(standardCapabilities.length, 45);
  assert.equal(new Set(standardCapabilities.map((c) => c.code)).size, 45);
  assert.deepEqual(
    ["GV", "ID", "PR", "DE", "RR"].map(
      (g) => standardCapabilities.filter((c) => c.code.startsWith(g)).length,
    ),
    [9, 7, 19, 6, 4],
  );
  for (const code of ["GV.08", "PR.17", "PR.18", "PR.19", "PR.06", "PR.12"])
    assert.ok(standardCapabilities.find((c) => c.code === code));
  assert.ok(standardCapabilities.some((c) => c.name === "Email Security"));
  assert.equal(
    standardCapabilities.filter(
      (c) => c.name === "Security Operations Center (SOC)",
    ).length,
    1,
  );
  assert.equal(
    standardCapabilities.some((c) => String(c.code) === "PR.11"),
    false,
  );
});
test("zero contributes to means, distributions and all gap directions while null stays unscored", () => {
  const items = [
    topic({ currentLevel: 0, targetLevel: 3 }),
    topic({ currentLevel: null, targetLevel: 5 }),
    topic({ currentLevel: 4, targetLevel: 4 }),
    topic({ currentLevel: 5, targetLevel: 2 }),
  ];
  const result = summarize(items, new Date("2026-12-03"));
  assert.equal(result.averageCurrent, 3);
  assert.equal(result.assessed, 3);
  assert.equal(result.unassessed, 1);
  assert.equal(result.averageTarget, 3.5);
  assert.equal(result.belowTarget, 1);
  assert.equal(result.meetsTarget, 1);
  assert.equal(result.exceedsTarget, 1);
  assert.deepEqual(distribution(items).current, [1, 0, 0, 0, 1, 1, 0]);
  assert.deepEqual(items.map(gap), [3, null, 0, -3]);
  assert.ok(isLevel(0));
  assert.equal(isLevel(null), false);
});
test("assessment dimensions are independent and component detail cannot smuggle maturity", () => {
  const patch = {
    currentLevel: 0,
    targetLevel: null,
    coverage: "Complete",
    riskExposure: "Moderate",
    planningPriority: "High",
    planningDecision: "Defer",
  };
  assert.deepEqual(capabilityUpdateSchema.parse(patch), patch);
  assert.equal(
    capabilityUpdateSchema.safeParse({ components: [] }).success,
    false,
  );
  for (const p of [
    { coverage: "80%" },
    { riskExposure: "Medium" },
    { planningPriority: "Medium" },
    { currentLevel: -1 },
  ])
    assert.equal(capabilityUpdateSchema.safeParse(p).success, false);
});
test("maturity definitions retain the exact approved wording", () => {
  assert.deepEqual(
    maturityLevels.slice(0, 6).map((l) => l.definition),
    [
      "The capability has not been established or implemented.",
      "The capability is informal, reactive, and dependent on individual effort. Outcomes are unpredictable.",
      "The capability is established but lacks consistent processes, execution, or effectiveness.",
      "The capability is formally established, standardized, repeatable, and supported by defined responsibilities and procedures.",
      "The capability is actively monitored, measured, and validated against defined performance and effectiveness objectives.",
      "The capability is proactively improved, adapted to changing risks, and optimized for effectiveness, efficiency, and sustainability.",
    ],
  );
});
