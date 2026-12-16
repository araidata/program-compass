import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import fixture from "../fixtures/scheduling-92.json";
import { buildImprovementPlan } from "../../src/lib/domain/improvement-plan";
import { priorityCapacitySchedule } from "../../src/lib/domain/priority-schedule";
import { scenarioSchedule } from "../../src/lib/domain/scenario-schedule";
import { waitOptions } from "../../src/components/planning/initial-schedule";
import { buildReport } from "../../src/lib/domain/reports";
import { buildPresentation } from "../../src/lib/domain/report-presentation";
import { executiveReport } from "../../src/lib/domain/executive-report";
import { defaultMethods, type Methods } from "../../src/lib/domain/methods";
import {
  buildRoadmapItems,
  planningRecordFlags,
} from "../../src/components/planning/roadmap-model";
import type { PlanningData } from "../../src/lib/domain/planning";
import type { WorkforceData } from "../../src/lib/domain/workforce";
import type { FinanceData, FinanceRow } from "../../src/lib/domain/finance";
import type { SnapshotDataset } from "../../src/lib/server/snapshots";

/*
 * Performance regression guard: exact outputs of the scheduling, capacity and
 * report calculations on the anonymized 92-initiative plan. Optimizations
 * (memoization, parallel loading, payload trimming) must leave every hash
 * unchanged. A deliberate calculation change regenerates the file with
 * UPDATE_GOLDEN=1; mismatches write the actual output to outputs/performance.
 */
const goldenPath = "tests/fixtures/performance-golden.json";
const today = "2026-12-11";
const methods: Methods = {
  ...defaultMethods,
  values: {
    ...defaultMethods.values,
    fiscalStartMonth: 10,
    planStartYear: 2027,
  },
};
const planning = {
  ...fixture.planning,
  options: {
    pillars: [],
    functions: [],
    teams: [],
    positions: [],
    capabilities: [],
    technologyFunctions: [],
    ...fixture.planning.options,
  },
} as unknown as PlanningData;
// Financial reports read budget references; the anonymized fixture has none.
const workforce = {
  ...fixture.workforce,
  configuration: { ...fixture.workforce.configuration, budget: {} },
} as unknown as WorkforceData;
const scenario: FinanceRow = {
  id: "s",
  kind: "scenario",
  revision: "r",
  values: {
    title: "All initiatives",
    kind: "alternative-funding",
    methodVersionId: defaultMethods.id,
    startYear: 2027,
    fiscalStartMonth: 10,
    currency: "USD",
    active: true,
    source: "",
  },
};
const finance: FinanceData = {
  methods: [methods],
  rows: [
    scenario,
    ...planning.rows.map((r): FinanceRow => ({
      id: `item:${r.id}`,
      kind: "item",
      revision: "r",
      values: {
        scenarioId: "s",
        title: r.id,
        initiativeId: r.id,
        technologyId: null,
        positionId: null,
        included: true,
        startDate: null,
        endDate: null,
        source: "",
        deferral: "",
      },
    })),
  ],
};
const schedule = {
  planning,
  workforce,
  startYear: fixture.startYear,
  fiscalStartMonth: fixture.fiscalStartMonth,
  hireFrom: fixture.hireFrom,
};

/** Key-sorted JSON so a harmless property reordering is not a regression. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            // Navigation-only identities are covered by report-presentation tests.
            // Retain every existing financial, scheduling and report value/hash.
            .filter(
              (k) =>
                !(
                  (typeof v.label === "string" &&
                    typeof v.href === "string" &&
                    ["initiativeId", "scenarioId"].includes(k)) ||
                  (typeof v.maturityLabel === "string" &&
                    v.report &&
                    k === "scenarioId")
                ),
            )
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");

test("calculation outputs match the recorded performance baseline", () => {
  const inputs = canonical({ planning, workforce, finance });
  const plan = buildImprovementPlan(planning, workforce, methods, today);
  const scenarioResult = scenarioSchedule(
    finance,
    planning,
    workforce,
    [],
    scenario,
    undefined,
    today,
  );
  const dataset = {
    version: 2,
    capturedAt: `${today}T00:00:00Z`,
    methods,
    capabilities: [],
    context: null,
    workforce,
    planning,
    finance,
    improvementPlan: plan,
    scenarioSchedules: { s: scenarioResult },
  } as unknown as SnapshotDataset;
  const outputs: Record<string, () => unknown> = {
    improvementPlan: () => plan,
    roadmapItems: () =>
      buildRoadmapItems(planning.rows, plan, planning, (r) =>
        planningRecordFlags(r, planning, today),
      ),
    priorityCapacity3y: () =>
      priorityCapacitySchedule({ ...schedule, horizonYears: 3 }),
    priorityCapacity5y: () =>
      priorityCapacitySchedule({ ...schedule, horizonYears: 5 }),
    priorityCapacityAddedHeadcount: () =>
      priorityCapacitySchedule({
        ...schedule,
        horizonYears: 3,
        added: Object.fromEntries(fixture.teams.map((t, i) => [t, i % 2])),
      }),
    scenarioSchedule: () => scenarioResult,
    // Start rule: initiatives wait for the unit doing the most planned work.
    priorityCapacityWaitRule: () =>
      priorityCapacitySchedule({
        ...schedule,
        horizonYears: 5,
        waitForPillarId: waitOptions(planning, workforce)[0]?.id,
      }),
    priorityCapacityWaitRuleAddedHeadcount: () =>
      priorityCapacitySchedule({
        ...schedule,
        horizonYears: 3,
        added: Object.fromEntries(
          fixture.teams.map((t, i) => [t, 1 + (i % 2)]),
        ),
        waitForPillarId: waitOptions(planning, workforce)[0]?.id,
      }),
    managementReport: () =>
      buildReport(dataset, {
        scope: null,
        pack: "management",
        scenarioId: "s",
        year: 2027,
      }),
    executivePresentation: () =>
      buildPresentation(dataset, {
        scope: null,
        pack: "executive",
        scenarioId: "s",
        year: 2027,
      }),
    executiveReport: () =>
      executiveReport(dataset, {
        scope: null,
        scenarioId: "s",
        horizon: 3,
        year: 2027,
      }),
  };
  const actual = Object.fromEntries(
    Object.entries(outputs).map(([name, run]) => [name, canonical(run())]),
  );
  // Determinism: a second evaluation of the cheapest path is identical.
  assert.equal(
    canonical(buildImprovementPlan(planning, workforce, methods, today)),
    actual.improvementPlan,
  );
  // Integrity: no calculation mutates its source records.
  assert.equal(canonical({ planning, workforce, finance }), inputs);

  const hashes = Object.fromEntries(
    Object.entries(actual).map(([name, text]) => [
      name,
      { sha256: digest(text), bytes: text.length },
    ]),
  );
  if (process.env.UPDATE_GOLDEN === "1") {
    writeFileSync(goldenPath, JSON.stringify(hashes, null, 2) + "\n");
    return;
  }
  const expected = JSON.parse(readFileSync(goldenPath, "utf8"));
  const changed = Object.keys(expected).filter(
    (name) => expected[name].sha256 !== hashes[name]?.sha256,
  );
  if (changed.length) {
    mkdirSync("outputs/performance/golden-actual", { recursive: true });
    for (const name of changed)
      writeFileSync(
        `outputs/performance/golden-actual/${name}.json`,
        actual[name],
      );
  }
  assert.deepEqual(changed, [], `Calculation outputs changed: ${changed}`);
  assert.deepEqual(Object.keys(hashes).sort(), Object.keys(expected).sort());
});
