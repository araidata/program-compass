import { improvementTiming } from "../../src/lib/domain/improvement-plan";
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
import { scenarioSchedule } from "../../src/lib/domain/scenario-schedule";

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
    workforce: { positions: [], pillars: [], ownership: [] },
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
            expectedMaturity: 3,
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
        functions: [],
        positions: [],
        capabilities: [],
        objectives: [],
      },
    },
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
test("individual compensation is hidden by default without changing financial totals or captures", () => {
  const data = fixture();
  data.capacity = { rows: [], nice: [], niceRelations: [] };
  data.workforce!.positions = ["filled", "proposed"].map((status, index) => ({
    id: `private-${index}`,
    revision: "r1",
    title: `Private position ${index}`,
    pillarId: null,
    status: status as "filled" | "proposed",
    fte: 1,
    annualCost: 98765.43,
    annualSalary: 70000,
    jobGradeCode: "IT1",
    currency: "USD",
    startYear: 2027,
    justification: "Staffing case",
  }));
  const before = JSON.stringify(data);
  const hidden = buildReport(data, options);
  const shown = buildReport(data, { ...options, showCompensation: true });
  const costs = (report: ReturnType<typeof buildReport>) =>
    report.sections
      .find((s) => s.id === "cost-lines")!
      .rows.filter((r) => JSON.stringify(r).includes("position:private-0"));
  assert.ok(costs(hidden).length > 0);
  assert.ok(costs(hidden).every((r) => r.includes("Hidden")));
  assert.ok(costs(shown).every((r) => !r.includes("Hidden")));
  assert.ok(
    JSON.stringify(
      hidden.sections.find((s) => s.title === "Proposed positions"),
    ).includes("Compensation hidden"),
  );
  assert.ok(
    !JSON.stringify(
      shown.sections.find((s) => s.title === "Proposed positions"),
    ).includes("Compensation hidden"),
  );
  assert.deepEqual(hidden.financial!.annual, shown.financial!.annual);
  assert.equal(JSON.stringify(data), before);
});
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

test("reports reuse frozen absolute scenario outcomes without changing financial totals or original data", () => {
  const data = fixture();
  const scenario = data.finance!.rows.find((r) => r.kind === "scenario")!;
  const scheduled = scenarioSchedule(
    data.finance!,
    data.planning!,
    data.workforce!,
    data.capabilities,
    scenario,
  );
  data.scenarioSchedules = { [scenario.id]: scheduled };
  const before = JSON.stringify(data),
    model = buildPresentation(data, options);
  assert.equal(model.trajectory[0].projected, 2); // Effort/capacity is missing, so the dated absolute level 3 is not feasible.
  assert.equal(model.summary.averageCurrent, 2);
  assert.equal(JSON.stringify(data), before);
});
test("missing scenario and legacy captures expose unavailable modules rather than live fallbacks", () => {
  const data = fixture();
  delete data.finance;
  delete data.planning;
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

test("all improvements remain in reports while funding selection stays explicit", () => {
  const source = fixture();
  const original = source.planning!.rows[0];
  source.planning!.rows.push({
    ...structuredClone(original),
    id: "unfunded",
    values: {
      ...original.values,
      title: "Unfunded role effort",
      startDate: null,
      endDate: null,
      targetPeriod: "Q2 2027",
      effortHours: 9999,
    },
    teamEfforts: [
      {
        teamId: "team",
        role: "Architect",
        hours: 80,
        startDate: null,
        endDate: null,
        notes: "",
      },
      {
        teamId: "team",
        role: "Engineer",
        hours: 120,
        startDate: null,
        endDate: null,
        notes: "",
      },
    ],
  });
  source.planning!.options.teams = [
    { id: "team", label: "Architecture", active: true },
  ];
  const before = JSON.stringify(source);
  const report = buildReport(source, options);
  const register = report.sections.find((s) => s.id === "initiatives")!;
  assert.equal(register.rows.length, 2);
  assert.match(String(register.rows[1][2]), /Outside Synthetic plan/);
  assert.match(String(register.rows[1][3]), /Desired: Q2 2027/);
  assert.match(String(register.rows[1][3]), /Capacity unknown/);
  assert.match(String(register.rows[1][4]), /200 h/);
  assert.match(String(register.rows[1][4]), /Architect: 80 h/);
  assert.match(String(register.rows[1][4]), /Engineer: 120 h/);
  const presentation = buildPresentation(source, options);
  assert.deepEqual(
    presentation.excludedImprovements.map((i) => i.id),
    ["unfunded"],
  );
  assert.equal(
    presentation.priorities.some((i) => i.id === "unfunded"),
    false,
  );
  assert.equal(JSON.stringify(source), before);
  assert.equal(report.improvementPlan!.currentQ, 2026 * 4 + 3);
});

test("historical improvement projections use captured fiscal methods and date", () => {
  const source = fixture();
  source.capturedAt = "2025-11-01T00:00:00Z";
  source.methods = {
    ...source.methods,
    values: { ...source.methods.values, fiscalStartMonth: 10 },
  };
  const result = buildReport(source, options);
  assert.equal(result.improvementPlan!.currentQ, 2026 * 4);
  assert.match(
    result.sections.find((s) => s.id === "initiatives")!.note,
    /inputs were not captured/,
  );
});

test("timeline bars distinguish desired, forecast and committed dates", () => {
  const row = { startDate: null, endDate: null, targetPeriod: "Q1 2028" };
  const forecast = {
    state: "scheduled" as const,
    startQ: 2028 * 4 + 1,
    endQ: 2028 * 4 + 2,
    desiredEndQ: 2028 * 4,
    varianceQuarters: 2,
    reasons: [],
  };
  assert.deepEqual(improvementTiming(row, undefined, 10), {
    start: "2027-10-01",
    end: "2027-12-31",
    basis: "Desired",
  });
  assert.deepEqual(improvementTiming(row, forecast, 10), {
    start: "2028-01-01",
    end: "2028-06-30",
    basis: "Forecast",
  });
  assert.equal(
    improvementTiming(
      { ...row, startDate: "2028-07-01", endDate: "2028-08-01" },
      forecast,
      10,
    ).basis,
    "Committed",
  );
  assert.equal(
    improvementTiming({ ...row, startDate: "2028-07-01" }, forecast, 10).basis,
    "Forecast",
  );
});

test("reports reconcile shared selected technology once and retain both improvements", () => {
  const source = fixture();
  const original = source.planning!.rows[0];
  original.values.technologyIds = ["technology"];
  source.planning!.rows.push({ ...structuredClone(original), id: "second" });
  source.planning!.rows.push({
    id: "technology",
    kind: "technology",
    revision: "1",
    values: {
      title: "Shared platform",
      state: "proposed",
      capabilityIds: ["c1"],
      oneTimeCost: 999,
      annualCost: 999,
      productOptions: [
        { name: "Selected", oneTimeCost: 100, annualCost: 200, notes: "" },
        { name: "Alternative", oneTimeCost: 500, annualCost: 600, notes: "" },
      ],
      selectedOption: "Selected",
      currency: "USD",
    },
  });
  const result = buildReport(source, options);
  const reconciliation = result.sections.find(
    (s) => s.id === "improvement-technology",
  )!;
  assert.equal(reconciliation.rows.length, 1);
  assert.deepEqual(reconciliation.rows[0].slice(0, 4), [
    "Shared platform",
    "Selected",
    100,
    200,
  ]);
  assert.equal(
    result.sections.find((s) => s.id === "initiatives")!.rows.length,
    2,
  );
});
