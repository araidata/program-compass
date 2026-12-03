import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  workforceSource,
  workforceImportTitle,
  legacyWorkforceAssessmentTitle,
} from "../../scripts/workforce-source";
import { buildReport } from "../../src/lib/domain/reports";
import { defaultMethods } from "../../src/lib/domain/methods";
import type { SnapshotDataset } from "../../src/lib/server/snapshots";
import {
  assessmentValues,
  staffingProjection,
  staffingPlan,
  demandProjection,
  productiveHours,
} from "../../src/lib/domain/workforce-assessment";
const source = () =>
  workforceSource(
    readFileSync("plan/Program_Compass_Workforce_Seed.json", "utf8"),
    readFileSync("plan/Program_Compass_Workforce_Spec.md", "utf8"),
  );
test("Acme release renames only the legacy source title and preserves custom titles on rerun", () => {
  assert.equal(
    workforceImportTitle(legacyWorkforceAssessmentTitle, "Acme", true),
    "Acme",
  );
  assert.equal(
    workforceImportTitle(legacyWorkforceAssessmentTitle, "Acme", false),
    legacyWorkforceAssessmentTitle,
  );
  assert.equal(
    workforceImportTitle("Organization edited title", "Acme", true),
    "Organization edited title",
  );
  assert.equal(workforceImportTitle("Acme", "Acme", true), "Acme");
});
test("management reports reconcile workforce alternatives, justifications and source assumptions", () => {
  const values = source();
  const data: SnapshotDataset = {
    version: 2,
    capturedAt: "2026-12-02T00:00:00Z",
    methods: defaultMethods,
    capabilities: [],
    context: null,
    references: {},
    functionOptions: [],
    history: [],
    workforce: {
      people: [],
      positions: [],
      pillars: [],
      ownership: [],
      assessments: [
        {
          id: "assessment",
          title: "Revised workforce",
          active: true,
          revision: "revision",
          sourceHash: "source",
          sourceSpec: "SOF source",
          values,
        },
      ],
    },
  };
  const before = structuredClone(data);
  const report = buildReport(data, {
    scope: null,
    pack: "management",
    year: 2027,
    scenarioId: null,
  });
  assert.equal(
    report.sections.find((s) => s.id === "workforce-assessment-assessment")!
      .rows[2][4],
    "1319500.00",
  );
  assert.equal(
    report.sections.find((s) => s.id === "workforce-plan-assessment")!.rows
      .length,
    5,
  );
  assert.equal(
    report.sections.find((s) => s.id === "workforce-roles-assessment")!.rows
      .length,
    values.roles.length,
  );
  assert.match(
    JSON.stringify(report.sections),
    /Protected strategic architecture/,
  );
  assert.equal(
    buildReport(data, {
      scope: "grc",
      pack: "management",
      year: 2027,
      scenarioId: null,
    }).sections.some((s) => s.id.startsWith("workforce-assessment-")),
    false,
  );
  assert.deepEqual(data, before);
});
test("revised source computes 11/14/17/24 without trusting narrative totals", () => {
  const v = source();
  assert.equal(productiveHours(v.capacity), 1500);
  const results = v.scenarios.map((s) =>
    staffingProjection(v, s.additional_role_ids),
  );
  assert.deepEqual(
    results.map((p) => p.fte),
    [11, 14, 17, 24],
  );
  assert.deepEqual(
    results.map((p) => p.loaded),
    ["0.00", "695500.00", "1319500.00", "2684500.00"],
  );
  assert.equal(results[2].salary, "1015000.00");
  assert.equal(results[2].security, "9275774.00");
  assert.equal(results[2].fixedItPercent, "9.52");
  assert.equal(results[2].expandedItPercent, "9.39");
  assert.deepEqual(
    results.slice(0, 3).map((p) => p.capacityCeiling),
    [16500, 21000, 25500],
  );
  assert.equal(results[2].delivery, 21000);
  assert.equal(results[2].strategic, 1500);
  assert.equal(v.scenarios.at(-1)?.conditional, true);
  assert.equal(v.roles.find((r) => r.id === "deputy")?.management_share, 1);
  assert.equal(
    v.roles.find((r) => r.id === "principal")?.protected_strategy_share,
    1,
  );
  assert.equal(
    v.roles.find((r) => r.id === "ops-manager")?.reports_to,
    "deputy",
  );
  assert.equal(v.roles.find((r) => r.id === "architect")?.reports_to, "deputy");
});
test("one phased plan calculates 14/16/17/17/17; costs and timing editable", () => {
  const v = source();
  assert.deepEqual(
    staffingPlan(v).map((p) => p.fte),
    [14, 16, 17, 17, 17],
  );
  assert.deepEqual(
    staffingPlan(v)
      .slice(0, 3)
      .map((p) => p.loaded),
    ["695500.00", "1105000.00", "1319500.00"],
  );
  const before = structuredClone(v);
  v.roles.find((r) => r.id === "ai-engineer")!.incremental_annual_salary =
    200000;
  assert.equal(staffingPlan(v)[2].loaded, "1365000.00");
  assert.equal(staffingPlan(v)[0].loaded, staffingPlan(before)[0].loaded);
  v.budget.incremental_benefits_rate = 0.25;
  assert.equal(staffingPlan(v)[0].loaded, "668750.00");
  v.scenarios[1].additional_role_ids = [];
  assert.equal(
    staffingProjection(v, v.scenarios[2].additional_role_ids).fte,
    17,
  );
  assert.deepEqual(before.scenarios[1].additional_role_ids, [
    "deputy",
    "principal",
    "appsec-senior",
  ]);
});
test("source examples remain separate sensitivity tests, not default demand", () => {
  const v = source();
  assert.deepEqual(v.demand, []);
  assert.deepEqual(
    v.workload_examples.map((w) =>
      w.activities.reduce(
        (sum, a) => sum + a.volume * a.hours_per_activity + a.fixed_hours,
        0,
      ),
    ),
    [3000, 3000, 3000],
  );
  assert.deepEqual(demandProjection(v, v.scenarios[2].additional_role_ids), []);
  v.capacity.productive_hours = 9999;
  assert.equal(productiveHours(v.capacity), 1500);
  v.scenarios[0].fte = 500;
  assert.equal(staffingProjection(v, []).fte, 11);
});
test("unique shared work, verified provider reductions and bounded capacity", () => {
  const v = source();
  v.demand = [
    {
      id: "shared-review",
      name: "Shared architecture/AppSec review",
      capability_ids: ["one", "two"],
      status: "forecast",
      year: 2027,
      volume: 100,
      hours_per_activity: 10,
      fixed_hours: 500,
      provider_hours: 300,
      provider_verified: true,
      provider_source: "Verified provider statement",
      source: "Forecast",
      owner_id: null,
      confidence: "medium",
      dependencies: "",
      allocations: [
        { role_id: "architect", share: 0.5 },
        { role_id: "appsec-senior", share: 0.25 },
      ],
    },
  ];
  assert.equal(assessmentValues.safeParse(v).success, true);
  const p = demandProjection(v, v.scenarios[2].additional_role_ids)[0];
  assert.equal(p.gross, 1500);
  assert.equal(p.net, 1200);
  assert.equal(p.requiredFte, 0.8);
  assert.equal(p.capacity, 1125);
  assert.equal(p.gap, 75);
  assert.equal(demandProjection(v, [])[0].capacity, 750);
  const unknown = structuredClone(v);
  unknown.demand[0].volume = null;
  assert.equal(assessmentValues.safeParse(unknown).success, true);
  assert.equal(demandProjection(unknown, [])[0].net, null);
  unknown.demand[0].volume = 0;
  unknown.demand[0].provider_hours = null;
  assert.equal(demandProjection(unknown, [])[0].requiredFte, null);
  v.demand[0].provider_verified = false;
  assert.equal(assessmentValues.safeParse(v).success, false);
  v.demand[0].provider_verified = true;
  v.demand.push({ ...v.demand[0], id: "another-review" });
  assert.equal(assessmentValues.safeParse(v).success, true);
  v.demand[1].allocations[0].share = 0.6;
  assert.equal(assessmentValues.safeParse(v).success, false);
});
test("validation rejects duplicated work, conditional schedules, missing justifications, cycles and invalid assumptions", () => {
  const invalid = (mutate: (v: ReturnType<typeof source>) => void) => {
    const v = source();
    mutate(v);
    assert.equal(assessmentValues.safeParse(v).success, false);
  };
  invalid((v) => v.roles.push(v.roles[0]));
  invalid((v) => (v.roles[1].justification = ""));
  invalid((v) => (v.roles[0].reports_to = "deputy"));
  invalid((v) => (v.capacity.holidays = 9999));
  invalid((v) => v.scenarios[2].additional_role_ids.push("data"));
  invalid((v) => (v.scenarios[3].status = "proposed_not_approved"));
  invalid((v) => v.phase_plan[0].additional_role_ids.push("data"));
  invalid((v) => v.phase_plan[1].additional_role_ids.push("deputy"));
  invalid((v) => (v.scenarios[0].additional_role_ids = ["unknown"]));
  invalid((v) => (v.roles[1].protected_strategy_share = 0.5));
  invalid((v) => (v.organization.users_min = 99999));
  invalid((v) => (v.phase_plan[0].year = 2040));
});
test("unknown salary stays incomplete, fractional FTE and duplicate selections count once", () => {
  const v = source();
  v.roles.find((r) => r.id === "deputy")!.incremental_annual_salary = null;
  assert.equal(staffingProjection(v, ["deputy"]).loaded, null);
  assert.equal(staffingProjection(v, ["deputy", "deputy"]).fte, 12);
  v.roles.find((r) => r.id === "deputy")!.incremental_annual_salary = 185000;
  v.roles.find((r) => r.id === "deputy")!.additional_fte = 0.5;
  assert.equal(staffingProjection(v, ["deputy"]).loaded, "120250.00");
});
