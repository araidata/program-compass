import { captureCapacityResults } from "../../src/lib/domain/captured-capacity";
import { plannedMaturity } from "../../src/lib/domain/maturity-projection";
import {
  executiveReport,
  executiveComparison,
} from "../../src/lib/domain/executive-report";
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
    // This historical fixture predates the switch to the federal calendar.
    methods: {
      ...defaultMethods,
      values: { ...defaultMethods.values, fiscalStartMonth: 1 },
    },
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
test("reports keep a stable assessed cohort and never turn unknown maturity into zero", () => {
  const model = buildPresentation(fixture(), options);
  assert.equal(model.cohortCount, 1);
  assert.equal(
    model.trajectory.every((p) => p.projected === null),
    true,
  );
  assert.equal(model.summary.unassessed, 1);
  assert.equal(model.summary.averageCurrent, 2);
  assert.equal(model.priorities.length, 1);
});

test("reports preserve captured records without displaying retired maturity projections", () => {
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
  assert.equal(
    model.trajectory.every((p) => p.projected === null),
    true,
  );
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

test("all initiatives remain in reports while funding selection stays explicit", () => {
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

test("historical initiative projections use captured fiscal methods and date", () => {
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

test("reports reconcile shared selected technology once and retain both initiatives", () => {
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

test("executive reporting reconciles ledger totals and selected periods without maturity forecasts or source writes", async () => {
  const { executiveReport } =
    await import("../../src/lib/domain/executive-report");
  const data = fixture();
  const financial = buildReport(data, options).financial!;
  const schedule = scenarioSchedule(
    data.finance!,
    data.planning!,
    data.workforce!,
    data.capabilities,
    data.finance!.rows[0],
    financial,
  );
  data.scenarioResults = { s1: financial };
  data.scenarioSchedules = { s1: schedule };
  const before = JSON.stringify(data);
  for (const horizon of [1, 2, 3, 4, 5] as const) {
    const result = executiveReport(data, { ...options, horizon });
    assert.equal(result.knownTotal, (horizon * 0.1).toFixed(2));
    assert.equal(
      result.sections.find((s) => s.id === "financial-outlook")!.rows.length,
      horizon,
    );
    assert.equal(
      result.sections.some((s) => s.id === "forecast"),
      false,
    );
    assert.equal(result.projection, undefined);
    assert.equal(result.end, financial.annual[horizon - 1].end);
    assert.deepEqual(
      result.model.report.financial!.annual.map((a) => a.total),
      financial.annual.map((a) => a.total),
    );
    assert.equal(result.model.summary.averageCurrent, 2);
  }
  assert.equal(JSON.stringify(data), before);
});

test("executive historical evidence never substitutes missing schedules or fabricates an assessed baseline", async () => {
  const { executiveReport } =
    await import("../../src/lib/domain/executive-report");
  const data = fixture();
  const result = executiveReport(data, { ...options, horizon: 3 });
  assert.equal(result.projection, undefined);
  assert.equal(result.schedule, undefined);
  assert.equal(
    result.sections.some((s) => s.id === "forecast"),
    false,
  );
  assert.equal(
    result.sections.find((s) => s.id === "resources-executive")!.rows.length,
    0,
  );
  assert.equal(result.model.summary.unassessed, 1);
});

test("executive comparison reports exact Decimal differences and declines incompatible period comparisons", async () => {
  const { executiveReport, executiveComparison } =
    await import("../../src/lib/domain/executive-report");
  const data = fixture();
  const baseline = executiveReport(data, { ...options, horizon: 3 });
  const alternative = fixture();
  alternative.finance!.rows.find((r) => r.id === "cost1")!.values.amount =
    "0.20";
  const changed = executiveReport(alternative, { ...options, horizon: 3 });
  assert.equal(executiveComparison(baseline, changed, 3).rows[0][3], "0.30");
  alternative.finance!.rows[0].values.fiscalStartMonth = 7;
  const incompatible = executiveReport(alternative, { ...options, horizon: 3 });
  assert.ok(
    executiveComparison(baseline, incompatible, 3).rows.every(
      (r) => r[0] === "Scenario assumptions" || r[3] === "Not comparable",
    ),
  );
});

test("executive objectives use direct feasible work and retain owner-confirmed outcome status", async () => {
  const { executiveReport } =
    await import("../../src/lib/domain/executive-report");
  const data = fixture();
  data.context = {
    profile: null,
    threats: [],
    positions: [],
    objectives: [
      {
        id: "o",
        revision: "r",
        title: "Strategic outcome",
        rationale: "Business need",
        desiredOutcome: "Verified operating domain",
        outcomeConfirmation: "",
        targetPeriod: "FY2027",
        lifecycleStatus: "in-progress",
        active: true,
        ownerId: null,
        priority: null,
        capabilityIds: ["c1"],
        deficiencyIds: [],
      },
    ],
  };
  data.planning!.rows[0].values.objectiveIds = ["o"];
  const financial = buildReport(data, options).financial!;
  data.scenarioSchedules = {
    s1: scenarioSchedule(
      data.finance!,
      data.planning!,
      data.workforce!,
      data.capabilities,
      data.finance!.rows[0],
      financial,
    ),
  };
  const result = executiveReport(data, { ...options, horizon: 3 });
  assert.equal(result.objectives[0].objective.lifecycleStatus, "in-progress");
  assert.equal(result.objectives[0].delivery.direct.length, 1);
  assert.ok(!result.objectives[0].outlook.includes("Outcome confirmed"));
  data.planning!.rows[0].values.objectiveIds = [];
  assert.equal(
    executiveReport(data, { ...options, horizon: 3 }).objectives[0].outlook,
    "No active initiatives linked directly",
  );
  data.planning!.rows[0].values.objectiveIds = ["o"];
  data.context.objectives[0].desiredOutcome = "";
  assert.equal(
    executiveReport(data, { ...options, horizon: 3 }).objectives[0].outlook,
    "No desired outcome recorded",
  );
});

test("executive objectives use enterprise dates when no scenario is selected", async () => {
  const { executiveReport } =
    await import("../../src/lib/domain/executive-report");
  const data = fixture();
  data.context = {
    profile: null,
    threats: [],
    positions: [],
    objectives: [
      {
        id: "o",
        revision: "r",
        title: "Strategic outcome",
        rationale: "Business need",
        desiredOutcome: "Verified operating domain",
        outcomeConfirmation: "",
        targetPeriod: "FY2027",
        lifecycleStatus: "in-progress",
        active: true,
        ownerId: null,
        priority: null,
        capabilityIds: ["c1"],
        deficiencyIds: [],
      },
    ],
  };
  const row = data.planning!.rows[0];
  row.values.objectiveIds = ["o"];
  const noScenario = { ...options, scenarioId: null, horizon: 3 as const };
  data.plannedDates = [{ id: row.id, end: null }];
  assert.equal(
    executiveReport(data, noScenario).objectives[0].outlook,
    "1 of 1 initiative without an end date or forecast",
  );
  data.plannedDates = [{ id: row.id, end: "2026-06-30" }];
  const dated = executiveReport(data, noScenario).objectives[0];
  assert.equal(dated.date, "2026-06-30");
  assert.equal(dated.basis, "enterprise");
  assert.ok(dated.outlook.startsWith("Supporting delivery"));
  data.plannedDates = [{ id: row.id, end: "2028-03-31" }];
  assert.equal(
    executiveReport(data, noScenario).objectives[0].outlook,
    "At risk: after target date",
  );
  data.plannedDates = undefined;
  assert.equal(
    executiveReport(data, noScenario).objectives[0].outlook,
    "No delivery dates in this capture",
  );
});

test("executive scope preserves Enterprise costs while restricting domain and objective evidence", async () => {
  const { executiveReport } =
    await import("../../src/lib/domain/executive-report");
  const data = fixture();
  const financial = buildReport(data, options).financial!;
  data.scenarioSchedules = {
    s1: scenarioSchedule(
      data.finance!,
      data.planning!,
      data.workforce!,
      data.capabilities,
      data.finance!.rows[0],
      financial,
    ),
  };
  const result = executiveReport(data, {
    ...options,
    scope: "secops",
    horizon: 5,
  });
  assert.equal(result.knownTotal, "0.50");
  assert.equal(result.capabilities.length, 0);
});

test("executive staffing justification exposes excluded demand separately from allocator utilization", async () => {
  const { executiveReport } =
    await import("../../src/lib/domain/executive-report");
  const data = fixture();
  data.planning!.rows[0].values.effortHours = 2400;
  data.finance!.rows.find((r) => r.id === "m1")!.values.included = false;
  const result = executiveReport(data, { ...options, horizon: 3 });
  const excluded = result.sections.find((s) => s.id === "excluded-demand")!;
  assert.equal(excluded.rows.length, 1);
  assert.equal(excluded.rows[0][1], 2400);
  assert.equal(result.schedule, undefined);
  assert.ok(
    result.sections
      .find((s) => s.id === "executive-summary")!
      .rows.some(
        (r) =>
          r[0] ===
            "Excluded source initiatives / known excluded effort / missing estimates" &&
          String(r[1]).includes("2400 hours"),
      ),
  );
});

test("enterprise reports preserve historical projections while showing manual assessments", () => {
  const data = fixture();
  delete data.finance;
  const cap = data.capabilities[0];
  const row = data.planning!.rows.find((r) => r.kind === "initiative")!;
  row.values.expectedMaturity = 5;
  row.values.endDate = "2027-09-30";
  row.values.investmentState = "proposed";
  data.capabilities.push({ ...cap, id: "baseline", currentLevel: 3 });
  const periods = Array.from({ length: 5 }, (_, n) => ({
    year: 2027 + n,
    end: `${2027 + n}-12-31`,
  }));
  data.plannedMaturity = plannedMaturity(
    data.capabilities,
    data.planning!.rows,
    periods,
  );
  const before = JSON.stringify(data);
  const opts = { ...options, scenarioId: null };
  const model = buildPresentation(data, opts);
  const report = executiveReport(data, { ...opts, horizon: 5 });
  assert.equal(
    model.trajectory.every((p) => p.projected === null),
    true,
  );
  assert.equal(report.projection, undefined);
  assert.equal(buildReport(data, opts).maturity, undefined);
  assert.equal(model.summary.averageCurrent, 2.5);
  assert.equal(JSON.stringify(data), before);
  delete data.plannedMaturity;
  assert.equal(
    executiveReport(data, { ...opts, horizon: 5 }).projection,
    undefined,
  );
});

test("executive report limits a requested five-year view to a saved three-year calculation", () => {
  const data = fixture();
  data.finance!.rows[0].values.assumptions = JSON.stringify({
    horizonYears: 3,
  });
  const result = executiveReport(data, { ...options, horizon: 5 });
  assert.equal(
    result.sections.find((s) => s.id === "financial-outlook")!.rows.length,
    3,
  );
  assert.equal(
    result.sections.some((s) => s.id === "forecast"),
    false,
  );
});

test("executive comparison declines numeric differences across different scenario durations", () => {
  const data = fixture();
  const baseline = executiveReport(data, { ...options, horizon: 3 });
  data.finance!.rows[0].values.assumptions = JSON.stringify({
    horizonYears: 3,
  });
  const alternative = executiveReport(data, { ...options, horizon: 3 });
  assert.equal(
    executiveComparison(baseline, alternative, 3).rows[0][3],
    "Not comparable",
  );
});
test("current presentation excludes retired responsibility capacity under every planning boundary", () => {
  const d = fixture();
  d.workforce = {
    ...d.workforce!,
    pillars: [{ id: "security", key: "sec", name: "Security" }],
    positions: ["internal", "external"].map((id) => ({
      id,
      title: id,
      revision: "r",
      status: "filled" as const,
      fte: 1,
      pillarId: id === "internal" ? "security" : null,
      annualCost: 100,
      currency: "USD",
      startYear: null,
      justification: null,
    })),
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
      defaultPlanningBoundary: {
        kind: "pillar",
        id: "security",
        sharedPositions: [{ positionId: "external", allocation: 0.25 }],
      },
    },
  };
  d.planning!.rows.push({
    id: "responsibility",
    kind: "responsibility",
    revision: "r",
    values: {
      title: "Service",
      active: true,
      capabilityIds: ["c1"],
      positionIds: [],
      source: "",
    },
  });
  d.capacity = {
    nice: [],
    niceRelations: [],
    rows: ["internal", "external"].map((positionId) => ({
      id: `assignment:${positionId}`,
      kind: "assignment" as const,
      revision: "r",
      values: {
        title: positionId,
        source: "",
        active: true,
        positionId,
        responsibilityId: "responsibility",
        startDate: "2027-01-01",
        endDate: null,
        allocatedFte: 1,
        paidHours: 2000,
        productiveHours: 1000,
        runShare: 1,
      },
    })),
  };
  const opts = {
    scope: null,
    year: 2027,
    scenarioId: "s1",
    pack: "executive" as const,
  };
  for (const scenarioId of ["s1", null]) {
    const current = buildPresentation(d, { ...opts, scenarioId });
    assert.equal(current.capacity, null);
    assert.ok(
      !current.report.sections.some((s) =>
        ["capacity", "coverage", "workload"].includes(s.id),
      ),
    );
  }
  assert.equal(d.capacity.rows.length, 2);
  assert.equal(d.workforce.positions[1].fte, 1);
});

test("executive delivery shows allocated internal dates while external completion stays unconfirmed", () => {
  const data = fixture();
  const schedule = scenarioSchedule(
    data.finance!,
    data.planning!,
    data.workforce!,
    data.capabilities,
    data.finance!.rows[0],
  );
  const work = schedule.improvements[0];
  work.start = null;
  work.end = null;
  work.internalStart = "2027-02-01";
  work.internalEnd = "2027-06-30";
  work.internalScheduled = true;
  work.feasible = false;
  work.constraints = [
    { type: "external", message: "Confirm external participation" },
  ];
  data.scenarioSchedules = { s1: schedule };
  const result = executiveReport(data, { ...options, horizon: 3 });
  const delivery = result.sections.find((s) => s.id === "strategic-delivery")!
    .rows[0][2];
  assert.match(String(delivery), /Internal work.*2027-02-01.*2027-06-30/);
  assert.match(String(delivery), /completion unconfirmed/);
  assert.equal(work.end, null);
});

test("organizational reports preserve responsible and contributing visibility and split labor by saved parent", () => {
  const data = fixture();
  const planning = data.planning!;
  const row = planning.rows[0];
  planning.options.pillars = ["a", "b", "c", "d"].map((id) => ({
    id,
    key: "key-" + id,
    label: "Same name",
  }));
  planning.options.teams = ["a", "b", "c"].map((id) => ({
    id: "team-" + id,
    pillarId: id,
    label: "Same team",
    active: true,
  }));
  planning.options.positions = [
    { id: "pos", label: "Same position", pillarId: "b" },
  ];
  row.values = {
    ...row.values,
    teamId: "team-a",
    capabilityIds: ["c1"],
    objectiveIds: ["obj"],
    effortHours: 999,
    recurringHoursPerMonth: 999,
  };
  const effort = { role: "", notes: "", startDate: null, endDate: null };
  row.teamEfforts = [
    { ...effort, teamId: "team-b", hours: 8, recurringHoursPerMonth: 2 },
    {
      ...effort,
      teamId: null,
      pillarId: "c",
      hours: 12,
      recurringHoursPerMonth: 3,
    },
  ];
  data.context = {
    profile: null,
    threats: [],
    positions: [],
    objectives: [
      {
        id: "obj",
        revision: "r",
        title: "Objective",
        active: true,
        responsibleTeamId: "team-c",
        ownerId: null,
        rationale: "",
        desiredOutcome: "",
        priority: null,
        targetPeriod: null,
        lifecycleStatus: "planning",
        outcomeConfirmation: "",
        capabilityIds: [],
        deficiencyIds: [],
      },
    ],
  };
  data.capabilities[0].pillarKeys = ["key-d"];
  for (const [scope, hours, monthly] of [
    [null, 20, 5],
    ["key-a", 0, 0],
    ["key-b", 8, 2],
    ["key-c", 12, 3],
  ] as const) {
    const model = executiveReport(data, {
      ...options,
      scenarioId: null,
      scope,
      horizon: 3,
    });
    assert.deepEqual(
      model.model.priorities.map((r) => r.id),
      ["i1"],
    );
    assert.deepEqual(
      model.objectives.map((o) => [o.objective.id, o.delivery.knownHours]),
      [["obj", hours]],
    );
    const labor = String(
      model.model.report.sections.find((s) => s.id === "initiatives")
        ?.rows[0]?.[4],
    );
    assert.ok(labor.startsWith(hours + " h"), labor);
    assert.ok(labor.includes(monthly + " h/month"), labor);
  }
  for (const scope of ["unknown", "key-d"]) {
    const model = executiveReport(data, {
      ...options,
      scope,
      scenarioId: null,
      horizon: 3,
    });
    assert.equal(model.model.priorities.length, 0);
    assert.equal(model.objectives.length, 0);
    assert.equal(model.model.summary.total, scope === "key-d" ? 1 : 0);
  }
  row.values.teamId = null;
  row.values.positionIds = ["pos"];
  row.teamEfforts = [];
  row.values.capabilityIds = [];
  data.context.objectives[0].responsibleTeamId = "team-c";
  assert.equal(
    executiveReport(data, {
      ...options,
      scenarioId: null,
      scope: "key-b",
      horizon: 1,
    }).model.priorities.length,
    1,
  );
  const ownerOnly = executiveReport(data, {
    ...options,
    scenarioId: null,
    scope: "key-c",
    horizon: 1,
  });
  assert.equal(ownerOnly.objectives.length, 1);
  assert.equal(ownerOnly.model.priorities.length, 0);
});

test("historical responsibility workload retains frozen scope and allocated supply", () => {
  const d = fixture();
  delete d.finance;
  const p = d.planning!;
  p.options.pillars = ["a", "b"].map((id) => ({ id, key: id, label: id }));
  p.options.teams = ["a", "b"].map((id) => ({
    id: "team-" + id,
    pillarId: id,
    label: id,
    active: true,
  }));
  p.options.positions = ["a", "b"].map((id) => ({
    id,
    teamId: "team-" + id,
    label: id,
  }));
  p.rows.push({
    id: "resp",
    kind: "responsibility",
    revision: "r",
    values: {
      title: "Service",
      functionId: "team-a",
      active: true,
      capabilityIds: [],
      positionIds: [],
      source: "",
    },
  });
  d.workforce!.positions = ["a", "b"].map((id) => ({
    id,
    teamId: "team-" + id,
    pillarId: id,
    title: id,
    revision: "r",
    status: "filled",
    fte: 1,
    annualCost: null,
    currency: "USD",
    startYear: null,
    justification: "",
  }));
  d.capacity = {
    nice: [],
    niceRelations: [],
    rows: [
      {
        id: "activity",
        revision: "r",
        kind: "activity",
        values: {
          title: "Service demand",
          active: true,
          year: 2027,
          responsibilityId: "resp",
          volume: 1,
          frequency: 1,
          hoursPerUnit: 30,
          fixedHours: 0,
          projectHours: 0,
          growth: 1,
          outsourcedHours: 0,
          automatedHours: 0,
          productiveHoursPerFte: 1000,
        },
      },
      ...["a", "b"].map((positionId) => ({
        id: "as-" + positionId,
        revision: "r",
        kind: "assignment" as const,
        values: {
          positionId,
          responsibilityId: "resp",
          active: true,
          startDate: "2027-01-01",
          endDate: null,
          allocatedFte: 1,
          productiveHours: 1000,
          paidHours: 1000,
          runShare: 1,
        },
      })),
    ],
  };
  d.workforce!.pillars = ["a", "b"].map((id) => ({ id, key: id, name: id }));
  d.capacityResults = captureCapacityResults(
    d.capacity!,
    d.planning!,
    d.workforce!,
    options.year,
  );
  d.historical = true;
  const orgA = buildPresentation(d, {
    ...options,
    scenarioId: null,
    scope: "a",
  });
  const orgB = buildPresentation(d, {
    ...options,
    scenarioId: null,
    scope: "b",
  });
  assert.equal(orgA.capacity?.activities.length, 1);
  assert.equal(orgB.capacity?.activities.length, 0);
  assert.equal(orgA.capacity?.knownCapacity, 1000);
  assert.equal(orgB.capacity?.knownCapacity, 1000);
});

test("historical reports retain frozen forecasts and disclose missing scenario or plan results", () => {
  const d = fixture();
  const initial = buildReport(d, options);
  d.historical = true;
  d.improvementPlan = initial.improvementPlan!;
  d.scenarioResults = { s1: initial.financial! };
  const frozen = buildReport(d, options);
  assert.equal(frozen.improvementPlan, d.improvementPlan);
  assert.equal(frozen.financial, d.scenarioResults.s1);
  delete d.scenarioResults;
  delete d.improvementPlan;
  const historic = buildReport(d, options);
  assert.equal(historic.financial, null);
  assert.equal(historic.improvementPlan, null);
  assert.equal(
    historic.sections.find((s) => s.id === "initiatives")?.rows.length,
    1,
  );
  assert.match(JSON.stringify(historic.sections), /not captured/i);
});

test("the technology catalogue shows saved owning and funding teams independently from Domain analysis", () => {
  const d = fixture();
  const planning = d.planning!;
  planning.options.pillars = ["a", "b"].map((id) => ({
    id,
    key: id,
    label: "Same",
  }));
  planning.options.teams = ["a", "b"].map((id) => ({
    id: "team-" + id,
    pillarId: id,
    label: "Same",
    active: true,
  }));
  planning.rows.push({
    id: "tech",
    kind: "technology",
    revision: "r",
    values: {
      title: "Tool",
      owningDepartmentId: "team-a",
      payingDepartmentId: "team-b",
      capabilityIds: [],
    },
  });
  for (const scope of ["a", "b"]) {
    const report = buildReport(d, { ...options, scope, scenarioId: null });
    assert.equal(
      report.sections.find((s) => s.id === "technology")?.rows.length,
      1,
    );
  }
});

test("historical brief uses recorded completion instead of desired timing", () => {
  const d = fixture();
  d.historical = true;
  d.plannedDates = [{ id: d.planning!.rows[0].id, end: "2028-12-31" }];
  const report = buildPresentation(d, { ...options, scenarioId: null });
  assert.equal(report.priorities[0].end, "2028-12-31");
});

test("initiative report references retain native IDs even when names match", () => {
  const data = fixture();
  const original = data.planning!.rows[0];
  data.planning!.rows.push({
    ...original,
    id: "i2",
    values: { ...original.values },
  });
  const source = buildReport(data, { ...options, scenarioId: null });
  const references = source.sections
    .find((s) => s.id === "initiatives")!
    .rows.map((row) => row[0])
    .filter((cell) => typeof cell === "object" && cell !== null);
  assert.deepEqual(references.map((cell) => cell.initiativeId).sort(), [
    "i1",
    "i2",
  ]);
  assert.equal(references[0].label, references[1].label);
  const selected = executiveReport(data, { ...options, horizon: 3 });
  const scenarioReferences = selected.sections
    .flatMap((s) => s.rows.flat())
    .filter(
      (cell) =>
        typeof cell === "object" && cell !== null && cell.initiativeId === "i1",
    );
  assert.ok(scenarioReferences.length > 0);
  assert.ok(
    scenarioReferences.every(
      (cell) =>
        typeof cell === "object" && cell !== null && cell.scenarioId === "s1",
    ),
  );
  assert.equal(buildPresentation(data, options).scenarioId, "s1");
});
