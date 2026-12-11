import test from "node:test";
import assert from "node:assert/strict";
import {
  capabilitySummary,
  forecastSchedule,
  improvementLabor,
  improvementOperations,
  investment,
  parsePastedRows,
  parsePeriod,
  parsePriority,
  quarterOf,
  fiscalYearOf,
  readiness,
  teamPlans,
  selectedTeamDemand,
  technologyCost,
  type ImprovementInput,
  type ImprovementPlan,
} from "../../src/lib/domain/improvements";

const imp = (p: Partial<ImprovementInput>): ImprovementInput => ({
  id: "i",
  title: "Initiative",
  status: "proposed",
  priority: 3,
  teamId: null,
  effortHours: null,
  teamEfforts: [],
  oneTimeCost: null,
  recurringCost: null,
  recurringHoursPerMonth: null,
  targetPeriod: null,
  startDate: null,
  endDate: null,
  dependencyIds: [],
  technologyIds: [],
  capabilityIds: ["cap"],
  issueIds: [],
  ...p,
});
test("monthly breakdown preserves zero and legacy fallback without adding the summary", () => {
  assert.deepEqual(
    improvementOperations({
      teamId: "owner",
      recurringHoursPerMonth: 50,
      teamEfforts: [
        { teamId: "support", hours: 10, recurringHoursPerMonth: 0 },
      ],
    }),
    [{ teamId: "support", hours: 0 }],
  );
  assert.deepEqual(
    improvementOperations({
      teamId: "owner",
      recurringHoursPerMonth: 50,
      teamEfforts: [{ teamId: "support", hours: 10 }],
    }),
    [{ teamId: "owner", hours: 50 }],
  );
  assert.deepEqual(
    improvementOperations({
      teamEfforts: [
        {
          teamId: null,
          pillarId: "pillar",
          hours: 10,
          recurringHoursPerMonth: 5,
        },
      ],
    }),
    [{ teamId: "pillar:pillar", hours: 5 }],
  );
});
test("recurring effort starts after committed completion even when the forecast is earlier", () => {
  const work = imp({
    teamId: "t",
    status: "planned",
    endDate: "2027-06-30",
    recurringHoursPerMonth: 10,
  });
  const result = teamPlans({
    improvements: [work],
    teams: [{ id: "t", name: "Team", availableHours: 1000 }],
    forecasts: {
      i: {
        state: "scheduled",
        startQ: 2026 * 4 + 3,
        endQ: 2026 * 4 + 3,
        desiredEndQ: 2027 * 4 + 1,
        varianceQuarters: -2,
        reasons: [],
      },
    },
    firstFy: 2027,
    defaultHoursPerFte: 1000,
  });
  assert.equal(result[0].years[0].recurring, 60);
  assert.equal(result[0].years[0].available, 940);
  assert.equal(result[0].years[1].recurring, 120);
});

test("periods follow the configured fiscal year", () => {
  assert.equal(parsePeriod("Q1 2027")?.start, "2027-01-01");
  assert.equal(parsePeriod("Q4 2027")?.end, "2027-12-31");
  assert.equal(parsePeriod("fy2028")?.label, "FY2028");
  // October fiscal start: FY2028 runs Oct 2027 – Sep 2028.
  assert.equal(parsePeriod("FY2028", 10)?.start, "2027-10-01");
  assert.equal(parsePeriod("FY2028", 10)?.end, "2028-09-30");
  assert.equal(parsePeriod("Q1 2028", 10)?.end, "2027-12-31");
  assert.equal(quarterOf("2027-11-15", 10), 2028 * 4);
  assert.equal(fiscalYearOf("2026-12-11", 10), 2027);
  assert.equal(fiscalYearOf("2026-09-30", 10), 2026);
  assert.equal(fiscalYearOf("2026-10-01", 10), 2027);
  assert.equal(fiscalYearOf("2026-12-11"), 2026);
  assert.equal(parsePeriod("2027 Q3")?.label, "Q3 2027");
  assert.equal(parsePeriod("soon"), null);
});

test("a labor breakdown replaces the summary estimate", () => {
  const simple = improvementLabor({ teamId: "sae", effortHours: 400 });
  assert.equal(simple.basis, "team");
  assert.equal(simple.totalHours, 400);
  assert.equal(simple.rolesDetermined, false);
  const detailed = improvementLabor({
    teamId: "sae",
    effortHours: 400,
    teamEfforts: [
      { teamId: "sae", role: "Security Architect", hours: 200 },
      { teamId: "sae", role: "Security Engineer", hours: 160 },
      { teamId: "net", role: "Network Engineer", hours: 80 },
      { teamId: "grc", role: "", hours: 40 },
    ],
  });
  assert.equal(detailed.totalHours, 480);
  assert.equal(detailed.rolesDetermined, false);
  assert.equal(improvementLabor({ teamId: "sae" }).totalHours, null);
});

test("product options are not summed and unknown costs stay unknown", () => {
  const options = [
    { name: "Axonius", oneTimeCost: 50000, annualCost: 120000, notes: "" },
    { name: "Device42", oneTimeCost: 20000, annualCost: 60000, notes: "" },
  ];
  assert.deepEqual(
    technologyCost({ state: "proposed", productOptions: options }),
    {
      oneTime: null,
      annual: null,
      basis: "estimate",
      product: null,
    },
  );
  const chosen = technologyCost({
    state: "proposed",
    productOptions: options,
    selectedOption: "Device42",
    implementationCost: 99999,
  });
  assert.equal(chosen.oneTime, 20000);
  assert.equal(chosen.annual, 60000);
  assert.equal(
    technologyCost({ state: "existing", annualLicenseCost: 5 }).annual,
    0,
  );
});

test("a technology shared by initiatives is counted once", () => {
  const tech = [
    {
      id: "t",
      title: "Platform",
      state: "proposed",
      implementationCost: 1000,
      annualLicenseCost: 300,
    },
  ];
  const result = investment(
    [
      imp({ id: "a", technologyIds: ["t"], oneTimeCost: 50 }),
      imp({ id: "b", technologyIds: ["t"] }),
    ],
    tech,
  );
  assert.deepEqual(result.oneTime, { known: 1050, unknown: 0 });
  assert.deepEqual(result.annual, { known: 300, unknown: 0 });
  const unknown = investment(
    [imp({ technologyIds: ["u"] })],
    [{ id: "u", title: "TBD", state: "proposed" }],
  );
  assert.deepEqual(unknown.oneTime, { known: 0, unknown: 1 });
});

test("readiness is derived from the information entered", () => {
  assert.equal(readiness(imp({ teamId: "grc" }), []).level, "conceptual");
  const estimated = readiness(
    imp({ effortHours: 80, targetPeriod: "Q1 2027" }),
    [],
  );
  assert.equal(estimated.level, "estimated");
  assert.ok(estimated.missing.includes("Responsible team"));
  assert.equal(
    readiness(
      imp({ teamId: "grc", effortHours: 80, targetPeriod: "Q1 2027" }),
      [],
    ).level,
    "ready",
  );
});

test("scheduling respects capacity, priority and dependencies", () => {
  const startQ = 2027 * 4; // Q1 2027
  const s = forecastSchedule({
    startQ,
    teamCapacity: { sae: 400, grc: 400, secops: null },
    improvements: [
      imp({
        id: "a",
        title: "A",
        teamId: "sae",
        effortHours: 150,
        priority: 4,
        targetPeriod: "Q2 2027",
      }),
      imp({
        id: "b",
        title: "B",
        teamId: "sae",
        effortHours: 100,
        priority: 5,
        targetPeriod: "Q1 2027",
      }),
      imp({
        id: "c",
        title: "C",
        teamId: "grc",
        effortHours: 50,
        dependencyIds: ["a"],
      }),
      imp({ id: "d", title: "D", teamId: "secops", effortHours: 50 }),
      imp({ id: "e", title: "E", teamId: "sae" }),
      imp({
        id: "f",
        title: "F",
        status: "completed",
        teamId: "sae",
        effortHours: 999,
      }),
    ],
  });
  // 100 h/quarter for SAE: B fills Q1, A spans Q2–Q3 and misses Q2.
  assert.equal(s.forecasts.b.endQ, startQ);
  assert.equal(s.forecasts.a.startQ, startQ + 1);
  assert.equal(s.forecasts.a.endQ, startQ + 2);
  assert.equal(s.forecasts.a.state, "late");
  assert.equal(s.forecasts.a.varianceQuarters, 1);
  assert.equal(s.forecasts.c.startQ, startQ + 3);
  assert.equal(s.forecasts.d.state, "unknown-capacity");
  assert.equal(s.forecasts.e.state, "missing-estimate");
  assert.equal(s.forecasts.f.state, "completed");
  // The desired period is untouched.
  assert.equal(s.forecasts.a.desiredEndQ, startQ + 1);
});

test("circular prerequisites are reported, not scheduled", () => {
  const s = forecastSchedule({
    startQ: 0,
    teamCapacity: { t: 1000 },
    improvements: [
      imp({ id: "a", teamId: "t", effortHours: 1, dependencyIds: ["b"] }),
      imp({ id: "b", teamId: "t", effortHours: 1, dependencyIds: ["a"] }),
    ],
  });
  assert.equal(s.forecasts.a.state, "dependency");
});

test("team shortfall converts to FTE at the team's initiative hours per person", () => {
  const [sae] = teamPlans({
    firstFy: 2027,
    defaultHoursPerFte: 1500,
    forecasts: {},
    teams: [{ id: "sae", name: "SAE", availableHours: 1440, filledFte: 3 }],
    improvements: [
      imp({
        id: "a",
        teamId: "sae",
        effortHours: 3200,
        targetPeriod: "FY2027",
      }),
      imp({
        id: "b",
        teamId: "sae",
        effortHours: 10,
        status: "completed",
        targetPeriod: "FY2027",
      }),
    ],
  });
  assert.equal(sae.years[0].demand, 3200);
  assert.equal(sae.years[0].shortfall, 1760);
  // The fixed BAU load is already deducted: a new FTE supplies configured productive hours.
  assert.ok(Math.abs((sae.years[0].fteNeeded ?? 0) - 1760 / 1500) < 1e-9);
  assert.equal(sae.undeterminedRoleHours, 3200);
});

test("recurring workload starts when the initiative becomes operational", () => {
  const [team] = teamPlans({
    firstFy: 2027,
    defaultHoursPerFte: 1500,
    forecasts: {},
    teams: [{ id: "t", name: "T", availableHours: 1000, filledFte: 1 }],
    improvements: [
      imp({
        teamId: "t",
        effortHours: 100,
        targetPeriod: "Q2 2027",
        recurringHoursPerMonth: 10,
      }),
    ],
  });
  // Operational from Q3 2027: two quarters in 2027, four in 2028.
  assert.equal(team.years[0].recurring, 60);
  assert.equal(team.years[1].recurring, 120);
  assert.equal(team.years[1].available, 880);
});

test("selected demand preserves total team shortfall, capacity and recurring workload", () => {
  const cloud = imp({
    id: "cloud",
    capabilityIds: ["cloud", "shared"],
    effortHours: 9999,
    targetPeriod: "FY2027",
    teamEfforts: [
      { teamId: "sae", role: "Architect", hours: 200 },
      { teamId: "secops", role: "", hours: 50 },
    ],
  });
  const undated = imp({ id: "undated", teamId: "sae", effortHours: 40 });
  const all = [
    cloud,
    undated,
    imp({
      id: "other",
      teamId: "sae",
      effortHours: 1000,
      targetPeriod: "FY2027",
      recurringHoursPerMonth: 10,
    }),
    imp({ id: "unrelated", teamId: "other", effortHours: 80 }),
  ];
  const base = {
    firstFy: 2027,
    fiscalStartMonth: 1,
    defaultHoursPerFte: 1500,
    forecasts: {},
  };
  const plan: ImprovementPlan = {
    ...base,
    currentQ: 2027 * 4,
    readiness: {},
    unassignedHours: 0,
    missingEstimates: 0,
    teams: teamPlans({
      ...base,
      improvements: all,
      teams: [
        { id: "sae", name: "SAE", availableHours: 500 },
        { id: "secops", name: "SecOps", availableHours: null },
        { id: "other", name: "Other", availableHours: 500 },
      ],
    }).map((t) => ({ ...t, quarterCapacity: null, allocated: [] })),
  };
  const before = structuredClone(plan);
  const [sae, secops] = selectedTeamDemand(plan, [cloud, undated]);
  assert.equal(sae.totalDemand, 240);
  assert.equal(sae.years[0].demand, 200);
  assert.equal(sae.unscheduledDemand, 40);
  assert.deepEqual(sae.roles, [{ role: "Architect", hours: 200 }]);
  assert.equal(sae.undeterminedRoleHours, 40);
  assert.equal(sae.years[0].shortfall, 700);
  assert.equal(sae.years[0].fteNeeded, 700 / 1500);
  assert.equal(sae.availableHours, 500);
  for (const t of [sae, secops]) {
    const total = plan.teams.find((team) => team.id === t.id)!;
    assert.deepEqual(
      t.years.map(({ demand: _demand, ...rest }) => rest),
      total.years.map(({ demand: _demand, ...rest }) => rest),
    );
  }
  assert.equal(sae.years[1].recurring, 120);
  assert.equal(secops.totalDemand, 50);
  assert.equal(secops.years[0].available, null);
  assert.equal(secops.years[0].fteNeeded, null);
  assert.deepEqual(selectedTeamDemand(plan, []), []);
  assert.deepEqual(
    selectedTeamDemand(plan, [imp({ ...cloud, status: "completed" })]),
    [],
  );
  assert.deepEqual(selectedTeamDemand(plan, all), plan.teams);
  assert.deepEqual(plan, before);
});

test("domain summary separates progress from maturity", () => {
  const improvements = [
    imp({ id: "a", status: "completed", effortHours: 80, teamId: "grc" }),
    imp({
      id: "b",
      status: "completed",
      effortHours: 100,
      teamId: "sae",
      enhancementCapabilityIds: [],
    }),
    imp({ id: "c", effortHours: 40, enhancementCapabilityIds: ["cap"] }),
  ];
  const s = capabilitySummary({
    capabilityId: "cap",
    targetPeriod: "Q4 2027",
    targetDate: null,
    gap: 2,
    improvements,
    technologies: [],
    forecasts: {},
  });
  assert.equal(s.totalHours, 220);
  assert.equal(s.completed, 2);
  // The open enhancement does not hold back reassessment.
  assert.equal(s.readyForReassessment, true);
});

test("pasted spreadsheet rows skip a header row", () => {
  const rows = parsePastedRows(
    "Initiative\tTeam\tHours\nEstablish standards\tGRC\t80\n\nEvaluate tools\tSAE\t100\n",
  );
  assert.deepEqual(rows, [
    ["Establish standards", "GRC", "80"],
    ["Evaluate tools", "SAE", "100"],
  ]);
  assert.equal(parsePriority("High"), 4);
  assert.equal(parsePriority("medium"), 3);
});
