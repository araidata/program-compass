import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  RoadmapTimeline,
  barLook,
} from "../../src/components/planning/roadmap-timeline";
import {
  buildRoadmapItems,
  deliveredShare,
  fiscalYearOf,
  monthsLate,
  objectiveLanes,
  scenarioRoadmapItems,
  roadmapScheduleReason,
  workSpan,
  pillarColor,
  type RoadmapItem,
} from "../../src/components/planning/roadmap-model";

test("unplaced work explains actual constraints separately from dates outside the window", () => {
  assert.equal(
    roadmapScheduleReason(item("outside"), "FY2028"),
    "Outside FY2028 · Jan 2027 – Jun 2027",
  );
  assert.equal(
    roadmapScheduleReason(
      item("pending", {
        unscheduled: true,
        flags: ["Insufficient team capacity"],
      }),
      "FY2028",
    ),
    "Insufficient team capacity Outside FY2028 · Jan 2027 – Jun 2027",
  );
  const waiting = item("waiting", {
    start: null,
    end: null,
    forecastText: "Waiting on prerequisite",
    flags: ["Prerequisite cannot be scheduled within the planning horizon."],
  });
  assert.equal(
    roadmapScheduleReason(waiting, "FY2027"),
    "Prerequisite cannot be scheduled within the planning horizon.",
  );
  assert.equal(
    roadmapScheduleReason(item("empty", { start: null, end: null }), "FY2027"),
    "Schedule not yet calculated",
  );
});
import type { ScheduledImprovement } from "../../src/lib/domain/resource-schedule";

function item(
  id: string,
  patch: Partial<RoadmapItem> = {},
  objectiveIds: string[] = [],
): RoadmapItem {
  return {
    row: {
      id,
      revision: "r",
      kind: "initiative",
      values: { title: id, objectiveIds },
    },
    title: id,
    short: id,
    start: "2027-01-01",
    end: "2027-06-30",
    basis: "Committed",
    fill: "funded",
    status: "planned",
    statusLabel: "Planned",
    pillar: null,
    dependencyIds: [],
    priority: null,
    hours: 100,
    teams: [],
    capabilities: [],
    forecast: undefined,
    forecastText: "",
    flags: [],
    late: false,
    oneTimeCost: null,
    recurringCost: null,
    currency: "USD",
    ...patch,
  };
}
function scheduled(
  id: string,
  patch: Partial<ScheduledImprovement> = {},
): ScheduledImprovement {
  return {
    id,
    title: id,
    state: "scheduled",
    requestedStart: "2027-01-01",
    targetEnd: "2027-06-30",
    earliestStart: "2027-01-01",
    start: "2027-02-01",
    end: "2027-09-30",
    durationMonths: 8,
    fixed: false,
    constraints: [],
    allocations: [],
    unmetHours: 0,
    late: false,
    feasible: true,
    ...patch,
  };
}

test("scenario items take calculated dates, keep requested dates when unscheduled and drop excluded work to the tray", () => {
  const [a, b, c] = scenarioRoadmapItems(
    [item("a"), item("b"), item("c")],
    [
      scheduled("a"),
      scheduled("b", {
        state: "unscheduled",
        start: null,
        end: null,
        feasible: false,
        constraints: [
          { type: "commitment", message: "Over.", hours: 2 },
          { type: "commitment", message: "Over.", hours: 2 },
        ],
      }),
    ],
  );
  assert.equal(a.start, "2027-02-01");
  assert.equal(a.end, "2027-09-30");
  assert.equal(a.basis, "Scenario schedule");
  assert.equal(b.start, "2027-01-01");
  assert.equal(b.end, "2027-06-30");
  assert.equal(b.fill, "proposed");
  assert.deepEqual(b.flags, ["Internal schedule pending"]);
  assert.equal(c.start, null);
  assert.equal(c.basis, "Not in this scenario");
});

test("constrained initiatives remain outlined on the timeline without manufacturing schedule dates", () => {
  const [pending, conditional] = scenarioRoadmapItems(
    [item("pending"), item("conditional")],
    [
      scheduled("pending", {
        start: null,
        end: null,
        requestedStart: null,
        targetEnd: null,
        state: "unscheduled",
      }),
      scheduled("conditional", { conditional: true, feasible: false }),
    ],
  );
  assert.equal(pending.start, null);
  assert.equal(pending.end, null);
  for (const i of [pending, conditional]) {
    assert.match(barLook(i).className, /border-2/);
    assert.equal(barLook(i).inProgress, false);
  }
  const lanes = objectiveLanes([pending, conditional], []);
  const markup = renderToStaticMarkup(
    createElement(RoadmapTimeline, {
      items: [pending, conditional],
      startYear: 2027,
      today: "2027-01-01",
      scope: null,
      scopedCapIds: new Set<string>(),
      onOpen: () => {},
      objectiveLanes: lanes,
      span: "3",
    }),
  );
  assert.match(markup, /data-roadmap-id="pending"/);
  assert.match(markup, /data-roadmap-id="conditional"/);
  assert.match(markup, /Timing unconfirmed/);
  assert.match(markup, /outline is not confirmed delivery/);
});

test("constrained display retains saved dates and conditional objectives do not claim completion", () => {
  const original = item("saved");
  original.row.values.startDate = "2028-02-01";
  original.row.values.endDate = "2028-08-31";
  const [result] = scenarioRoadmapItems(
    [original],
    [
      scheduled("saved", {
        start: null,
        end: null,
        requestedStart: null,
        targetEnd: null,
        state: "unscheduled",
      }),
    ],
  );
  assert.equal(result.start, "2028-02-01");
  assert.equal(result.end, "2028-08-31");
  const [lane] = objectiveLanes(
    [item("conditional", { conditional: true }, ["goal"])],
    [{ id: "goal", label: "Goal", targetPeriod: "FY2028" }],
  );
  assert.equal(lane.completion, null);
  assert.equal(lane.targetEnd, "2028-12-31");
});

test("partial work uses one window while preserving reserved months and leave missing finishes and empty work explicit", () => {
  const [partial, empty] = scenarioRoadmapItems(
    [item("partial"), item("empty")],
    [
      scheduled("partial", {
        state: "unscheduled",
        start: "2027-01-01",
        end: null,
        internalEnd: null,
        unmetHours: 70,
        allocations: [
          { positionId: "p", month: 0, hours: 10 },
          { positionId: "p", month: 2, hours: 20 },
        ],
      }),
      scheduled("empty", {
        state: "unscheduled",
        start: null,
        end: null,
        requestedStart: null,
        targetEnd: null,
        internalEnd: null,
        allocations: [],
        unmetHours: 100,
      }),
    ],
    ["2027-01-01", "2027-02-01", "2027-03-01"],
  );
  assert.equal(partial.end, null);
  assert.equal(partial.unscheduled, true);
  assert.equal(partial.basis, "Partial allocation");
  assert.equal(empty.basis, "Allocation pending");
  assert.equal(partial.allocatedHours, 30);
  assert.equal(partial.unplacedHours, 70);
  assert.deepEqual(partial.allocationMonths, [
    { start: "2027-01-01", end: "2027-01-31", hours: 10 },
    { start: "2027-03-01", end: "2027-03-31", hours: 20 },
  ]);
  const markup = renderToStaticMarkup(
    createElement(RoadmapTimeline, {
      items: [partial, empty],
      startYear: 2027,
      today: "2027-01-01",
      scope: null,
      scopedCapIds: new Set<string>(),
      onOpen: () => {},
      span: "3",
    }),
  );
  assert.match(markup, /data-delivery-window="partial"/);
  assert.match(markup, /data-delivery-window="unscheduled"/);
  assert.doesNotMatch(markup, /data-allocation-month/);
  assert.match(markup, /Partial . 70 h unplaced/);
  assert.match(markup, /Timing unconfirmed; finish unconfirmed/);
  assert.match(markup, /30 hours allocated; 70 hours unplaced/);
  assert.match(markup, /No work allocated/);
  assert.match(markup, /width:min\(100%, 280px\)/);
  assert.equal(
    objectiveLanes([partial], [{ id: "goal", label: "Goal" }])[0]?.completion,
    null,
  );
});

test("objective lanes order by target, project completion from linked work and collect unlinked work", () => {
  const lanes = objectiveLanes(
    [
      item("a", { end: "2027-03-31" }, ["late"]),
      item("b", { end: "2027-12-31" }, ["late"]),
      item("c", { end: null }, ["open"]),
      item("d", { status: "cancelled", end: null }, ["done"]),
      item("e", { end: "2026-12-31" }, ["done"]),
      item("f"),
    ],
    [
      { id: "late", label: "Late", targetPeriod: "Q1 2027" },
      { id: "open", label: "Open", targetPeriod: null },
      { id: "done", label: "Done", targetPeriod: "FY2027" },
      { id: "gone", label: "Gone", active: false },
    ],
  );
  assert.deepEqual(
    lanes.map((l) => l.key),
    ["late", "done", "open", "none"],
  );
  const [late, done, open, none] = lanes;
  assert.equal(late.targetEnd, "2027-03-31");
  assert.equal(late.completion, "2027-12-31");
  assert.equal(late.late, true);
  assert.equal(done.completion, "2026-12-31");
  assert.equal(done.late, false);
  assert.equal(open.completion, null);
  assert.equal(open.undated, 1);
  assert.deepEqual(
    none.items.map((i) => i.row.id),
    ["f"],
  );
  const [scenarioLane] = objectiveLanes(
    [item("g", { end: "2027-06-30", unscheduled: true }, ["late"])],
    [{ id: "late", label: "Late", targetPeriod: "Q1 2027" }],
  );
  assert.equal(scenarioLane.completion, null);
  assert.equal(scenarioLane.undated, 1);
});

test("external participation preserves prominent internally calculated implementation dates without claiming completion", () => {
  const [result] = scenarioRoadmapItems(
    [item("internal")],
    [
      scheduled("internal", {
        state: "unscheduled",
        feasible: false,
        start: null,
        end: null,
        internalStart: "2027-03-01",
        internalEnd: "2027-07-31",
        internalScheduled: true,
        constraints: [
          {
            type: "external",
            message: "Network & Telecom participation needs coordination",
          },
        ],
      }),
    ],
  );
  assert.equal(result.start, "2027-03-01");
  assert.equal(result.end, "2027-07-31");
  assert.equal(result.fill, "proposed");
  assert.equal(result.unscheduled, true);
  assert.match(result.forecastText, /Internal work through Jul 2027/);
  assert.match(result.forecastText, /external coordination/);
  assert.deepEqual(result.flags, [
    "Network & Telecom participation needs coordination",
  ]);
});

test("pillar grouping follows the saved responsible team before the accountable position", () => {
  const row = item("owned").row;
  row.values.ownerId = "architect";
  row.values.teamId = "operations";
  const [result] = buildRoadmapItems(
    [row],
    {
      fiscalStartMonth: 10,
      currentQ: 0,
      firstFy: 2027,
      defaultHoursPerFte: 1500,
      forecasts: {},
      readiness: {},
      teams: [],
      unassignedHours: 0,
      missingEstimates: 0,
    },
    {
      rows: [row],
      options: {
        functions: [],
        positions: [
          {
            id: "architect",
            label: "Security Architect",
            teamId: "architecture",
          },
        ],
        teams: [
          {
            id: "operations",
            label: "Security Operations",
            active: true,
            pillar: "secops",
          },
          {
            id: "architecture",
            label: "Security Architecture",
            active: true,
            pillar: "sae",
          },
        ],
        capabilities: [],
        objectives: [],
      },
    },
    () => [],
  );
  assert.equal(result.pillar, "secops");
});

test("fiscal years take their ending year and lateness counts whole months", () => {
  assert.equal(fiscalYearOf("2026-11-15", 10), 2027);
  assert.equal(fiscalYearOf("2027-09-30", 10), 2027);
  assert.equal(fiscalYearOf("2027-03-01", 1), 2027);
  assert.equal(monthsLate("2028-06-30", "2028-06-30"), 0);
  assert.equal(monthsLate("2028-10-31", "2028-06-30"), 4);
  assert.equal(monthsLate("2028-07-05", "2028-06-30"), 1);
});

test("work span and delivered share follow active work and hours", () => {
  const items = [
    item("done", {
      status: "completed",
      hours: 300,
      start: "2026-01-01",
      end: "2026-06-30",
    }),
    item("half", {
      status: "in-progress",
      hours: 600,
      start: "2027-01-01",
      end: "2027-12-31",
    }),
    item("later", {
      status: "planned",
      hours: 300,
      start: "2028-01-01",
      end: "2028-09-30",
    }),
    item("gone", {
      status: "cancelled",
      hours: 900,
      start: "2025-01-01",
      end: "2030-01-01",
    }),
  ];
  assert.deepEqual(workSpan(items), { start: "2026-01-01", end: "2028-09-30" });
  // 300 done + about half of 600 out of 1,200 active hours.
  const share = deliveredShare(items, "2027-07-02");
  assert.ok(share > 0.49 && share < 0.51, String(share));
  assert.equal(workSpan([]), null);
  assert.equal(deliveredShare([], "2027-01-01"), 0);
});

test("TRC retains 280 implementation hours, all participation identities and native responsible placement", () => {
  const row = item("trc").row;
  row.values = {
    title: "Complete OneTrust TRC Deployment",
    teamId: "grc-team",
    ownerId: "architect",
    capabilityIds: ["domain"],
  };
  row.teamEfforts = [
    {
      teamId: "engineering",
      hours: 48,
      recurringHoursPerMonth: 4,
      role: "",
      notes: "",
      startDate: null,
      endDate: null,
    },
    {
      teamId: "architecture",
      hours: 32,
      recurringHoursPerMonth: 0,
      role: "",
      notes: "",
      startDate: null,
      endDate: null,
    },
    {
      teamId: "grc-team",
      hours: 200,
      recurringHoursPerMonth: 8,
      role: "",
      notes: "",
      startDate: null,
      endDate: null,
    },
  ];
  const data = {
    rows: [row],
    options: {
      functions: [],
      pillars: [
        { id: "saved-security", key: "secops", label: "Information Security" },
        { id: "other", key: "custom", label: "Same label" },
      ],
      teams: [
        {
          id: "engineering",
          label: "Same label",
          active: true,
          pillarId: "saved-security",
        },
        {
          id: "architecture",
          label: "Same label",
          active: true,
          pillarId: "saved-security",
        },
        {
          id: "grc-team",
          label: "Governance Risk & Compliance",
          name: "Governance Risk & Compliance",
          active: true,
          pillarId: "saved-security",
          pillar: "grc",
        },
      ],
      positions: [{ id: "architect", label: "Architect", pillarId: "other" }],
      capabilities: [
        {
          id: "domain",
          label: "Domain",
          pillars: ["custom"],
          applicable: true,
          current: null,
          target: null,
        },
      ],
      objectives: [],
    },
  };
  const plan = {
    fiscalStartMonth: 10,
    currentQ: 0,
    firstFy: 2027,
    defaultHoursPerFte: 1500,
    forecasts: {},
    readiness: {},
    teams: [],
    unassignedHours: 0,
    missingEstimates: 0,
  };
  const [result] = buildRoadmapItems([row], plan, data, () => []);
  assert.equal(result.pillar, "secops");
  assert.equal(result.hours, 280);
  assert.deepEqual(result.teamIds, ["engineering", "architecture", "grc-team"]);
  assert.deepEqual(result.teams, [
    "Same label",
    "Same label",
    "Governance Risk & Compliance",
  ]);
  assert.equal(
    row.teamEfforts.reduce(
      (sum, e) => sum + (e.recurringHoursPerMonth ?? 0),
      0,
    ),
    12,
  );
  data.options.teams[2].name = "Renamed";
  data.options.teams[2].label = "Renamed";
  assert.equal(
    buildRoadmapItems([row], plan, data, () => [])[0].pillar,
    "secops",
  );
  row.values.teamId = "engineering";
  row.teamEfforts[2].hours = 1000;
  assert.equal(
    buildRoadmapItems([row], plan, data, () => [])[0].responsibleTeamId,
    "engineering",
  );
  row.values.teamId = null;
  assert.equal(buildRoadmapItems([row], plan, data, () => [])[0].pillar, null);
  assert.equal(pillarColor("custom"), "var(--neutral)");
});
