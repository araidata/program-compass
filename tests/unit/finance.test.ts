import test from "node:test";
import assert from "node:assert/strict";
import {
  annualCost,
  scheduledCost,
  costLines,
  scenarioReport,
  type Scenario,
  type CostLine,
  type FinanceData,
  type FinanceRow,
} from "../../src/lib/domain/finance";
import { defaultMethods } from "../../src/lib/domain/methods";
import type { PlanningData, PlanningRow } from "../../src/lib/domain/planning";
import type { WorkforceData } from "../../src/lib/domain/workforce";
import type { CapabilityView } from "../../src/lib/domain/capabilities";
const scenario: Scenario = {
  title: "Plan",
  kind: "existing-funding",
  source: "Synthetic planning basis",
  methodVersionId: defaultMethods.id,
  startYear: 2027,
  fiscalStartMonth: 1,
  currency: "USD",
  active: true,
};
const line: CostLine = {
  identity: "additional:test",
  title: "Annual service",
  initiativeId: "i",
  positionId: null,
  technologyId: null,
  capabilityId: null,
  component: "additional",
  category: "operating",
  frequency: "annual",
  amount: "1200.00",
  currency: "USD",
  startDate: "2027-07-01",
  endDate: null,
  escalationPercent: 10,
  baseline: false,
  saving: false,
  source: "Synthetic quote",
  active: true,
  derived: false,
};
const workforce: WorkforceData = {
  positions: [],
  ownership: [],
  pillars: [],
};

test("new investment limits exclude existing payroll and technology but include requested headcount", () => {
  const s = row("s", "scenario", {
    ...scenario,
    assumptions: JSON.stringify({ fundingLimitBasis: "new-investment" }),
  });
  const i: PlanningRow = {
    id: "i",
    kind: "initiative",
    revision: "r",
    values: {
      title: "New work",
      status: "proposed",
      investmentState: "proposed",
      currency: "USD",
      oneTimeCost: 100,
      recurringCost: 0,
      startDate: "2027-01-01",
      endDate: "2027-12-31",
      capabilityIds: [],
      positionIds: [],
      technologyIds: [],
      dependencyIds: [],
    },
  };
  const t: PlanningRow = {
    id: "t",
    kind: "technology",
    revision: "r",
    values: {
      title: "Existing service",
      state: "existing",
      currency: "USD",
      annualLicenseCost: 600000,
      annualOperatingCost: 0,
      implementationCost: 0,
    },
  };
  const w: WorkforceData = {
    ...workforce,
    positions: [
      {
        id: "filled",
        title: "Current staff",
        revision: "r",
        pillarId: null,
        status: "filled",
        fte: 1,
        annualCost: 200000,
        currency: "USD",
        startYear: 2020,
        justification: null,
      },
    ],
  };
  const p: PlanningData = {
    rows: [i, t],
    options: { functions: [], positions: [], capabilities: [], objectives: [] },
  };
  const data: FinanceData = {
    methods: [defaultMethods],
    rows: [
      s,
      row("item", "item", {
        title: "Work",
        scenarioId: "s",
        initiativeId: "i",
        positionId: null,
        technologyId: null,
        included: true,
        startDate: null,
        endDate: null,
      }),
      row("limit", "budget", {
        scenarioId: "s",
        year: 2027,
        title: "New requests",
        amount: "150.00",
        source: "Approved new investment only",
      }),
    ],
  };
  let a = scenarioReport(data, p, w, [], s).annual[0];
  assert.equal(a.total, "800100.00");
  assert.equal(a.fundingRequirement, "100.00");
  assert.equal(a.overBudget, false);
  w.positions.push({
    ...w.positions[0],
    id: "new",
    title: "Requested hire",
    status: "proposed",
    annualCost: 50000,
    startYear: 2027,
  });
  i.values.positionIds = ["new"];
  a = scenarioReport(data, p, w, [], s).annual[0];
  assert.equal(a.fundingRequirement, "50100.00");
  assert.equal(a.overBudget, true);
});
test("whole-technology recurring overrides replace the split estimate regardless of line order", () => {
  const tech: PlanningRow = {
    id: "t",
    kind: "technology",
    revision: "r",
    values: {
      title: "Tool",
      state: "existing",
      annualLicenseCost: 1200,
      annualOperatingCost: 200,
      currency: "USD",
    },
  };
  const whole = row("whole", "cost", {
    ...line,
    identity: "",
    initiativeId: null,
    technologyId: "t",
    component: "resource-recurring",
    amount: "900",
    baseline: true,
  });
  const license = row("license", "cost", {
    ...line,
    identity: "",
    initiativeId: null,
    technologyId: "t",
    component: "resource-license",
    amount: "800",
    baseline: true,
  });
  for (const rows of [
    [whole, license],
    [license, whole],
  ]) {
    const lines = costLines(
      { methods: [defaultMethods], rows },
      { ...planning, rows: [tech] },
      workforce,
      scenario,
    );
    assert.equal(lines.length, 1);
    assert.equal(lines[0].amount, "900");
    assert.equal(lines[0].component, "resource-recurring");
  }
});
test("labor-assigned positions are derived requirements reported once when unavailable", () => {
  const s = row("s", "scenario", scenario);
  const i: PlanningRow = {
    id: "i",
    kind: "initiative",
    revision: "r",
    values: {
      title: "Work",
      status: "planned",
      investmentState: "approved",
      startDate: "2027-01-01",
      endDate: "2027-06-30",
      oneTimeCost: 0,
      recurringCost: 0,
      currency: "USD",
      capabilityIds: [],
      positionIds: [],
      technologyIds: [],
      dependencyIds: [],
    },
    teamEfforts: [
      {
        positionId: "role",
        teamId: "t",
        role: "",
        hours: 100,
        startDate: null,
        endDate: null,
        notes: "",
      },
    ],
  };
  const member = row("member", "item", {
    title: "Work",
    scenarioId: "s",
    initiativeId: "i",
    positionId: null,
    technologyId: null,
    included: true,
    startDate: null,
    endDate: null,
    deferral: null,
  });
  const data: FinanceData = { methods: [defaultMethods], rows: [s, member] };
  // "role" is not in Workforce, so the plan cannot supply it: one notice, no selection needed.
  const unavailable = (d: FinanceData) =>
    scenarioReport(
      d,
      { ...planning, rows: [i] },
      workforce,
      [],
      s,
    ).constraints.filter((c) => c.type === "Requirement unavailable");
  assert.equal(unavailable(data).length, 1);
  assert.ok(
    !scenarioReport(
      data,
      { ...planning, rows: [i] },
      workforce,
      [],
      s,
    ).constraints.some((c) => c.type === "Unfunded resource"),
  );
  data.rows.push(
    row("role-member", "item", {
      ...member.values,
      initiativeId: null,
      positionId: "role",
    }),
  );
  // A direct scenario item for the missing position never duplicates the notice.
  assert.equal(unavailable(data).length, 1);
});
test("a reported aggregate baseline on an older scenario is ignored", () => {
  const w: WorkforceData = {
    ...workforce,
    positions: [
      {
        id: "old",
        revision: "r",
        title: "Existing staff",
        pillarId: null,
        status: "vacant",
        fte: 1,
        annualCost: 20000,
        currency: "USD",
        startYear: 2020,
        justification: null,
      },
      {
        id: "new",
        revision: "r",
        title: "Proposed specialist",
        pillarId: null,
        status: "proposed",
        fte: 1,
        annualCost: 1000,
        currency: "USD",
        startYear: 2027,
        justification: "Capability case",
      },
    ],
  };
  const selected: FinanceRow = {
    id: "s",
    kind: "scenario",
    revision: "r",
    values: {
      ...scenario,
      baselineAnnualCost: "5000.00",
      baselineSource: "Reported organizational budget",
    },
  };
  const data: FinanceData = {
    methods: [defaultMethods],
    rows: [
      selected,
      {
        id: "m",
        kind: "item",
        revision: "r",
        values: {
          title: "Add specialist",
          scenarioId: "s",
          initiativeId: null,
          positionId: "new",
          technologyId: null,
          included: true,
          startDate: "2027-01-01",
          endDate: null,
          source: "Proposed",
          deferral: "Capability delayed",
        },
      },
    ],
  };
  const report = scenarioReport(data, planning, w, [], selected);
  // Commitments stay itemized from Workforce; the stored aggregate still parses.
  assert.equal(report.annual[0].baseline, "20000.00");
  assert.equal(report.annual[0].incremental, "1000.00");
  assert.equal(report.annual[0].total, "21000.00");
  assert.ok(report.lines.every((l) => l.title !== "Reported annual baseline"));
  const other = { ...selected, id: "other", values: { ...scenario } };
  assert.equal(
    scenarioReport(data, planning, w, [], other).annual[0].baseline,
    "20000.00",
  );
});
const planning: PlanningData = {
  rows: [],
  options: {
    positions: [],
    functions: [],
    capabilities: [],
    objectives: [],
  },
};
const cap: CapabilityView = {
  id: "c",
  code: "C",
  groupCode: "G",
  name: "Capability",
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
  pillarKeys: [],
  indicators: [],
};
const row = (
  id: string,
  kind: FinanceRow["kind"],
  values: FinanceRow["values"],
): FinanceRow => ({ id, kind, values, revision: "fixture" });
const member = (
  id: string,
  scenarioId: string,
  startDate: string,
  endDate: string,
): FinanceRow =>
  row(id, "item", {
    title: "Include investment",
    scenarioId,
    initiativeId: "i",
    positionId: null,
    technologyId: null,
    included: true,
    startDate,
    endDate,
    source: "Synthetic schedule",
    deferral: "Gap persists",
  });
test("Decimal cost arithmetic uses monthly activation and anniversary escalation without binary currency errors", () => {
  assert.equal(
    annualCost(line, scenario, 2027, defaultMethods).amount,
    "600.00",
  );
  assert.equal(
    annualCost(line, scenario, 2028, defaultMethods).amount,
    "1260.00",
  );
  assert.equal(
    annualCost(line, scenario, 2029, defaultMethods).amount,
    "1386.00",
  );
  assert.equal(
    annualCost(
      {
        ...line,
        amount: "0.10",
        escalationPercent: 0,
        startDate: "2027-01-01",
      },
      scenario,
      2027,
      defaultMethods,
    ).amount,
    "0.10",
  );
  assert.equal(
    annualCost(
      { ...line, frequency: "once", amount: "0.10" },
      scenario,
      2027,
      defaultMethods,
    ).amount,
    "0.10",
  );
  assert.equal(
    annualCost({ ...line, frequency: "once" }, scenario, 2028, defaultMethods)
      .amount,
    "0.00",
  );
  assert.equal(
    annualCost({ ...line, saving: true }, scenario, 2027, defaultMethods)
      .amount,
    "-600.00",
  );
  assert.equal(
    annualCost(
      { ...line, startDate: "2027-10-01", escalationPercent: 0 },
      { ...scenario, fiscalStartMonth: 7 },
      2028,
      defaultMethods,
    ).amount,
    "900.00",
  );
  assert.equal(
    annualCost(
      { ...line, endDate: "2027-08-31" },
      scenario,
      2027,
      defaultMethods,
    ).amount,
    "200.00",
  );
});
test("unknown amounts, dates and mismatched currency stay incomplete", () => {
  for (const v of [{ amount: null }, { startDate: null }, { currency: "CAD" }])
    assert.equal(
      annualCost({ ...line, ...v }, scenario, 2027, defaultMethods).amount,
      null,
    );
});
test("resource costs have unique identities, technology licensing and operating stay separate and explicit overrides replace once", () => {
  const technology: PlanningRow = {
    id: "t",
    kind: "technology",
    revision: "fixture",
    values: {
      title: "Existing tool",
      state: "existing",
      startDate: "2020-01-01",
      annualLicenseCost: 1200,
      annualOperatingCost: 200,
      implementationCost: 999,
      currency: "USD",
    },
  };
  const data: FinanceData = { methods: [defaultMethods], rows: [] };
  let lines = costLines(
    data,
    { ...planning, rows: [technology] },
    workforce,
    scenario,
  );
  assert.equal(lines.length, 2);
  assert.equal(new Set(lines.map((l) => l.identity)).size, 2);
  assert.ok(lines.every((l) => l.startDate === "2027-01-01"));
  data.rows.push(
    row("override", "cost", {
      ...line,
      identity: "technology:t:resource-license",
      initiativeId: null,
      technologyId: "t",
      component: "resource-license",
      category: "licensing",
      amount: "900.00",
      startDate: "2027-01-01",
      escalationPercent: 0,
      baseline: true,
    }),
  );
  lines = costLines(
    data,
    { ...planning, rows: [technology] },
    workforce,
    scenario,
  );
  assert.equal(lines.length, 2);
  assert.equal(
    lines.find((l) => l.identity === "technology:t:resource-license")?.amount,
    "900.00",
  );
});
test("scenario timing and budgets are isolated; initiative completion dates do not stop recurring operational spending", () => {
  const s1 = row("s1", "scenario", { ...scenario });
  const s2 = row("s2", "scenario", { ...scenario, title: "Deferred" });
  const initiative: PlanningRow = {
    id: "i",
    kind: "initiative",
    revision: "fixture",
    values: {
      title: "Investment",
      expectedMaturity: 3,
      capabilityIds: ["c"],
      investmentState: "approved",
      status: "planned",
      startDate: "2027-01-01",
      endDate: "2027-06-30",
      oneTimeCost: 120,
      recurringCost: 1200,
      currency: "USD",
      dependencyIds: ["unfunded"],
      positionIds: [],
      technologyIds: [],
    },
    uplifts: [{ capabilityId: "c", uplift: 1, rationale: "Synthetic uplift" }],
  };
  const p = { ...planning, rows: [initiative] };
  const d: FinanceData = {
    methods: [defaultMethods],
    rows: [
      s1,
      s2,
      member("m1", "s1", "2027-01-01", "2027-06-30"),
      member("m2", "s2", "2028-01-01", "2028-06-30"),
      row("budget", "budget", {
        title: "Limit",
        source: "Synthetic budget",
        scenarioId: "s1",
        year: 2027,
        amount: "100.00",
      }),
    ],
  };
  const saved = JSON.stringify({ d, p, cap });
  const a = scenarioReport(d, p, workforce, [cap], s1);
  const b = scenarioReport(d, p, workforce, [cap], s2);
  assert.equal(a.annual[0].total, "1320.00");
  assert.equal(a.annual[1].total, "1200.00");
  assert.equal(b.annual[0].total, "0.00");
  assert.equal(b.annual[1].total, "1320.00");
  assert.equal(a.annual[0].gaps[0].projected, cap.currentLevel);
  assert.equal(b.annual[0].gaps[0].projected, 2);
  assert.equal(a.annual[0].overBudget, true);
  assert.ok(a.constraints.some((c) => c.type === "Requirement unavailable"));
  assert.equal(JSON.stringify({ d, p, cap }), saved);
});

test("rescheduling preserves distinct cost offsets and baseline horizon assumptions", () => {
  const p: PlanningData = {
    ...planning,
    rows: [
      {
        id: "i",
        kind: "initiative",
        revision: "fixture",
        values: { startDate: "2027-01-01" },
      },
    ],
  };
  const m = {
    title: "Schedule",
    scenarioId: "s",
    initiativeId: "i",
    positionId: null,
    technologyId: null,
    included: true,
    startDate: "2028-01-01",
    endDate: "2028-06-30",
    source: "Source",
    deferral: "Deferral",
  };
  const shifted = scheduledCost(
    { ...line, startDate: "2029-03-01" },
    m,
    p,
    workforce,
    scenario,
  );
  assert.equal(shifted.startDate, "2030-03-01");
  assert.equal(shifted.endDate, null);
  const t = {
    ...planning,
    rows: [
      {
        id: "t",
        kind: "technology" as const,
        revision: "fixture",
        values: { startDate: "2020-01-01" },
      },
    ],
  };
  const baseline = scheduledCost(
    {
      ...line,
      baseline: true,
      initiativeId: null,
      technologyId: "t",
      startDate: "2027-01-01",
    },
    { ...m, initiativeId: null, technologyId: "t" },
    t,
    workforce,
    scenario,
  );
  assert.equal(baseline.startDate, "2028-01-01");
  assert.equal(baseline.endDate, "2028-06-30");
});

test("shared investments count once per year across improvements; internal effort adds no payroll", () => {
  const s = row("shared", "scenario", scenario);
  const improvements: PlanningRow[] = ["a", "b"].map((id) => ({
    id,
    kind: "initiative",
    revision: "fixture",
    values: {
      title: id,
      status: "planned",
      startDate: "2027-01-01",
      endDate: "2027-12-31",
      oneTimeCost: 0,
      recurringCost: 0,
      currency: "USD",
      dependencyIds: [],
      technologyIds: ["shared-tool"],
      positionIds: ["staff"],
    },
    teamEfforts: [
      {
        teamId: "team",
        positionId: "staff",
        role: "",
        hours: 500,
        startDate: null,
        endDate: null,
        notes: "",
      },
    ],
  }));
  const p: PlanningData = {
    ...planning,
    rows: [
      ...improvements,
      {
        id: "shared-tool",
        kind: "technology",
        revision: "fixture",
        values: {
          title: "Shared tool",
          state: "proposed",
          startDate: "2027-01-01",
          implementationCost: 999999,
          annualLicenseCost: 999999,
          annualOperatingCost: 999999,
          currency: "USD",
          selectedOption: "Chosen",
          productOptions: [
            { name: "Chosen", oneTimeCost: 100, annualCost: 250000, notes: "" },
            {
              name: "Alternative",
              oneTimeCost: 900000,
              annualCost: 900000,
              notes: "",
            },
          ],
        },
      },
    ],
  };
  const w: WorkforceData = {
    ...workforce,
    positions: [
      {
        id: "staff",
        revision: "fixture",
        title: "Staff",
        pillarId: null,
        status: "filled",
        fte: 1,
        annualCost: 100000,
        currency: "USD",
        startYear: 2027,
        justification: null,
      },
    ],
  };
  const data: FinanceData = {
    methods: [
      {
        ...defaultMethods,
        values: {
          ...defaultMethods.values,
          salaryEscalation: 0,
          licensingEscalation: 0,
        },
      },
    ],
    rows: [
      s,
      ...["a", "b", "shared-tool"].map((id) =>
        row(id, "item", {
          title: id,
          scenarioId: s.id,
          initiativeId: id === "shared-tool" ? null : id,
          technologyId: id === "shared-tool" ? id : null,
          positionId: null,
          included: true,
          startDate: null,
          endDate: null,
          source: "",
          deferral: "",
        }),
      ),
    ],
  };
  const before = JSON.stringify({ data, p, w });
  const report = scenarioReport(data, p, w, [], s);
  assert.deepEqual(
    report.annual.map((a) => a.total),
    ["350100.00", "350000.00", "350000.00", "350000.00", "350000.00"],
  );
  assert.equal(report.cumulative, "1750100.00");
  assert.equal(
    report.lines.filter((l) => l.technologyId === "shared-tool").length,
    2,
  );
  assert.equal(report.lines.filter((l) => l.positionId === "staff").length, 1);
  assert.equal(JSON.stringify({ data, p, w }), before);
});

test("financial year keys are labelled by the ending year at fiscal boundaries and captures retain their inputs", () => {
  const fiscal = { ...scenario, startYear: 2028, fiscalStartMonth: 7 };
  const s = row("fiscal", "scenario", fiscal);
  const sourceCost = row("obligation", "cost", {
    ...line,
    initiativeId: null,
    technologyId: "t",
    identity: "",
    component: "resource-license",
    category: "licensing",
    baseline: true,
    amount: "250000",
    startDate: "2027-07-01",
    escalationPercent: 0,
  });
  const data: FinanceData = {
    methods: [defaultMethods],
    rows: [s, sourceCost],
  };
  const frozen = structuredClone(data);
  const captured = scenarioReport(
    frozen,
    planning,
    workforce,
    [],
    frozen.rows[0],
  );
  assert.equal(captured.annual[0].year, 2028);
  assert.equal(captured.annual[0].end, "2028-06-30");
  assert.deepEqual(
    captured.annual.map((a) => a.total),
    Array(5).fill("250000.00"),
  );
  assert.equal(captured.cumulative, "1250000.00");
  for (const [date, first, second] of [
    ["2027-06-30", "0.00", "0.00"],
    ["2027-07-01", "275000.00", "0.00"],
    ["2028-06-30", "275000.00", "0.00"],
    ["2028-07-01", "0.00", "275000.00"],
  ]) {
    const once = {
      ...line,
      frequency: "once" as const,
      amount: "275000",
      startDate: date,
    };
    assert.equal(annualCost(once, fiscal, 2028, defaultMethods).amount, first);
    assert.equal(annualCost(once, fiscal, 2029, defaultMethods).amount, second);
  }
  sourceCost.values.amount = "240000";
  assert.equal(
    scenarioReport(data, planning, workforce, [], s).annual[0].total,
    "240000.00",
  );
  assert.deepEqual(
    scenarioReport(frozen, planning, workforce, [], frozen.rows[0]),
    captured,
  );
});

test("three-year scenario allocates only three fiscal cost periods", () => {
  const s = row("short", "scenario", {
    ...scenario,
    startYear: 2027,
    fiscalStartMonth: 10,
    assumptions: JSON.stringify({ horizonYears: 3 }),
  });
  const report = scenarioReport(
    { methods: [defaultMethods], rows: [s] },
    planning,
    workforce,
    [],
    s,
  );
  assert.equal(report.annual.length, 3);
  assert.equal(report.annual[0].year, 2027);
  assert.equal(report.annual.at(-1)?.end, "2029-09-30");
});
test("scenario personnel boundary applies to explicit override and additional lines", () => {
  const staff: WorkforceData = {
    ...workforce,
    pillars: [{ id: "security", key: "sec", name: "Security" }],
    positions: ["inside", "shared", "cio"].map((id) => ({
      id,
      revision: "r",
      title: id,
      status: "filled" as const,
      pillarId: id === "inside" ? "security" : null,
      fte: 1,
      annualCost: 100,
      currency: "USD",
      startYear: null,
      justification: null,
    })),
  };
  const scoped = {
    ...scenario,
    assumptions: JSON.stringify({
      planningBoundary: {
        kind: "pillar",
        id: "security",
        sharedPositions: [{ positionId: "shared", allocation: 0.25 }],
      },
    }),
  };
  const rows = [
    row("override", "cost", {
      ...line,
      initiativeId: null,
      positionId: "shared",
      component: "resource-recurring",
      amount: "200",
      baseline: true,
    }),
    row("additional", "cost", {
      ...line,
      initiativeId: null,
      positionId: "shared",
      component: "additional",
      amount: "40",
      baseline: true,
    }),
    row("excluded", "cost", {
      ...line,
      initiativeId: null,
      positionId: "cio",
      component: "additional",
      amount: "900",
      baseline: true,
    }),
  ];
  const result = costLines(
    { methods: [defaultMethods], rows },
    planning,
    staff,
    scoped,
  );
  assert.equal(
    result.some((l) => l.positionId === "cio"),
    false,
  );
  assert.equal(
    result.find(
      (l) => l.positionId === "shared" && l.component === "resource-recurring",
    )?.amount,
    "50.00",
  );
  assert.equal(
    result.find(
      (l) => l.positionId === "shared" && l.component === "additional",
    )?.amount,
    "10.00",
  );
  const report = scenarioReport(
    { methods: [defaultMethods], rows },
    planning,
    staff,
    [],
    row("scope", "scenario", scoped),
  );
  assert.equal(report.annual[0].total, "130.00");
  assert.equal(
    costLines(
      { methods: [defaultMethods], rows: [] },
      planning,
      staff,
      scenario,
    ).length,
    3,
  );
});
test("shared personnel overrides round cents from the exact requested allocation", () => {
  for (const fte of [0.3, 0.17]) {
    const staff: WorkforceData = {
      ...workforce,
      pillars: [{ id: "security", key: "sec", name: "Security" }],
      positions: ["inside", "shared"].map((id) => ({
        id,
        revision: "r",
        title: id,
        status: "filled" as const,
        pillarId: id === "inside" ? "security" : null,
        fte,
        annualCost: 0.05,
        currency: "USD",
        startYear: null,
        justification: null,
      })),
    };
    const scoped = {
      ...scenario,
      assumptions: JSON.stringify({
        planningBoundary: {
          kind: "pillar",
          id: "security",
          sharedPositions: [
            { positionId: "shared", allocation: 0.3 },
            { positionId: "inside", allocation: 0.3 },
          ],
        },
      }),
    };
    const rows = ["inside", "shared"].map((positionId) =>
      row(`override:${positionId}`, "cost", {
        ...line,
        initiativeId: null,
        positionId,
        component: "resource-recurring",
        amount: "0.05",
        baseline: true,
      }),
    );
    const result = costLines(
      { methods: [defaultMethods], rows },
      planning,
      staff,
      scoped,
    );
    assert.equal(
      result.find((l) => l.positionId === "shared")?.amount,
      "0.02",
      `source FTE ${fte}`,
    );
    assert.equal(result.find((l) => l.positionId === "inside")?.amount, "0.05");
  }
});
