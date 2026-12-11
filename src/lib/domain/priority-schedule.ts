import { laborResourceId } from "./labor";
import { isDeliveryPosition } from "./position-status";
import {
  defaultPlanningBoundary,
  planningWorkforce,
  boundaryResourceKinds,
} from "./planning-boundary";
import { withInheritedPriority, type PlanningData } from "./planning";
import {
  resourceSchedule,
  type ResourceSchedule,
  type ScheduledImprovement,
  type ResourceScheduleInput,
} from "./resource-schedule";
import { schedulingAssumptions } from "./scenario-assumptions";
import {
  positionInput,
  type PositionView,
  type WorkforceData,
} from "./workforce";

/** Additional people per delivery team for a what-if schedule. */
export type AddedHeadcount = Record<string, number>;

/** Work that keeps its recorded dates: it has started or finished. */
const KEEP_DATES = new Set(["in-progress", "completed"]);
const INACTIVE = new Set(["cancelled", "deferred"]);
const ADDED_PREFIX = "added-headcount:";

export const isAddedPosition = (id: string) => id.startsWith(ADDED_PREFIX);

/** Reads `team:2,team-b:1` from the URL; ignores malformed or zero entries. */
export function parseHeadcount(value: string | null | undefined) {
  const out: AddedHeadcount = {};
  for (const part of (value ?? "").split(",")) {
    const at = part.lastIndexOf(":");
    if (at <= 0) continue;
    const n = Math.round(Number(part.slice(at + 1)));
    if (Number.isFinite(n) && n > 0) out[part.slice(0, at)] = Math.min(n, 20);
  }
  return out;
}

export function formatHeadcount(added: AddedHeadcount) {
  return Object.entries(added)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${id}:${n}`)
    .join(",");
}

/** A filled eligible role, then native identity: titles never determine staffing assumptions. */
export function headcountTemplates(workforce: WorkforceData) {
  const byTeam = new Map<string, PositionView[]>();
  for (const p of workforce.positions) {
    if (
      p.status === "eliminated" ||
      !isDeliveryPosition(p) ||
      (p.productiveHours ?? workforce.defaultProductiveHours ?? 0) <= 0
    )
      continue;
    const team = laborResourceId(p);
    if (!team) continue;
    byTeam.set(team, [...(byTeam.get(team) ?? []), p]);
  }
  const templates = new Map(
    [...byTeam].map(([team, list]) => {
      const template = list.toSorted(
        (a, b) =>
          Number(b.status === "filled") - Number(a.status === "filled") ||
          a.id.localeCompare(b.id),
      )[0];
      return [team, template];
    }),
  );
  // A real empty team can be simulated using the configured standard FTE.
  // No persisted position or shared-position setup is required.
  const kinds = boundaryResourceKinds(
    workforce,
    workforce,
    defaultPlanningBoundary(workforce),
  );
  if ((workforce.defaultProductiveHours ?? 0) > 0)
    for (const team of workforce.teams ?? []) {
      if (templates.has(team.id) || kinds[team.id] !== "managed") continue;
      templates.set(team.id, {
        ...positionInput.parse({
          title: "Team position",
          teamId: team.id,
          pillarId: team.pillarId,
          status: "proposed",
          fte: 1,
          annualCost: null,
          currency: "USD",
          startYear: null,
          justification: null,
          productiveHours: workforce.defaultProductiveHours,
        }),
        id: `template:${team.id}`,
        revision: "simulation",
      });
    }
  return templates;
}

/** Calculated schedule that ignores entered start and completion dates for
 * work that has not started: improvements are placed by objective priority,
 * initiative priority, earlier target, dependencies and each team's free hours. Work already in
 * progress or completed keeps its recorded dates. Added headcount supplies
 * hours from the hire date and copies the team's typical role. */
export function priorityCapacitySchedule(input: {
  planning: PlanningData;
  workforce: WorkforceData;
  startYear: number;
  fiscalStartMonth: number;
  horizonYears?: number;
  added?: AddedHeadcount;
  /** First day added people supply hours, ISO yyyy-mm-dd. */
  hireFrom: string;
  /** Pillar whose teams must all have time before unstarted work begins. */
  waitForPillarId?: string;
  /** Optional calculation-only search budget; source planning decisions stay intact. */
  optimization?: ResourceScheduleInput["optimization"];
}): ResourceSchedule {
  const base = planningWorkforce(
    input.workforce,
    defaultPlanningBoundary(input.workforce),
  );
  const templates = headcountTemplates(base);
  const extra: PositionView[] = Object.entries(input.added ?? {}).flatMap(
    ([team, count]) => {
      const template = templates.get(team);
      if (!template) return [];
      return Array.from({ length: count }, (_, n) => ({
        ...template,
        id: `${ADDED_PREFIX}${team}:${n + 1}`,
        title: `Added ${template.title}`,
        status: "approved_future" as PositionView["status"],
        effectiveDate: input.hireFrom,
        anticipatedFillDate: input.hireFrom,
        managerPositionId: null,
        fte: 1,
        productiveHours:
          base.defaultProductiveHours ?? template.productiveHours,
      }));
    },
  );
  const workforce: WorkforceData = {
    ...base,
    positions: [...base.positions, ...extra],
  };
  const rows = withInheritedPriority(input.planning)
    .filter((r) => r.kind === "initiative")
    .map((r) =>
      KEEP_DATES.has(String(r.values.status))
        ? r
        : {
            ...r,
            values: { ...r.values, startDate: null, endDate: null },
            teamEfforts: r.teamEfforts?.map((e) => ({
              ...e,
              startDate: null,
              endDate: null,
            })),
          },
    );
  const objectiveRanks = new Map(
    (input.planning.options?.objectives ?? [])
      .filter((o) => o.active !== false && o.priority != null)
      .map((o) => [o.id, o.priority!]),
  );
  const objectivePriorities: Record<string, number> = {};
  const objectiveGroups: Record<string, string> = {};
  for (const row of rows) {
    const ids = (row.values.objectiveIds ?? []) as string[];
    // Shared initiatives are scheduled once, with their highest-priority objective.
    const objective = ids
      .filter((id) => objectiveRanks.has(id))
      .sort(
        (a, b) =>
          objectiveRanks.get(b)! - objectiveRanks.get(a)! || a.localeCompare(b),
      )[0];
    if (objective) {
      objectivePriorities[row.id] = objectiveRanks.get(objective)!;
      objectiveGroups[row.id] = objective;
    }
  }
  const waitFor = input.waitForPillarId
    ? workforce.pillars.find((p) => p.id === input.waitForPillarId)
    : undefined;
  return resourceSchedule({
    optimization: input.optimization,
    startGate: waitFor && {
      label: waitFor.name,
      teamIds: [
        `pillar:${waitFor.id}`,
        ...(workforce.teams ?? [])
          .filter((t) => t.pillarId === waitFor.id)
          .map((t) => t.id),
      ],
    },
    strategic: true,
    objectivePriorities,
    objectiveGroups,
    startYear: input.startYear,
    horizonYears: input.horizonYears ?? 3,
    fiscalStartMonth: input.fiscalStartMonth,
    workforce,
    rows,
    selectedIds: rows
      .filter((r) => !INACTIVE.has(String(r.values.status)))
      .map((r) => r.id),
    members: [],
    assumptions: schedulingAssumptions.parse({}),
    funding: {},
    resourceKinds: boundaryResourceKinds(
      input.workforce,
      workforce,
      defaultPlanningBoundary(input.workforce),
    ),
    collaboratorPositions: input.workforce.positions
      .filter(
        (p) => !workforce.positions.some((included) => included.id === p.id),
      )
      .map((p) => ({ id: p.id, title: p.title })),
  });
}

export type TeamPressure = {
  id: string;
  name: string;
  role: string;
  /** Whole strategic workload divided by productive capacity over the horizon. */
  utilization: number | null;
  /** Improvement hours that could not be placed for lack of this team's time. */
  unmetHours: number;
  /** Improvements whose completion waits on this team. */
  waiting: number;
};

/** Delivery teams ordered by how much they hold back the schedule. */
export function teamPressure(
  schedule: ResourceSchedule,
  teamName: (id: string) => string,
  templates: Map<string, PositionView>,
): TeamPressure[] {
  const teams = new Set(
    schedule.resources.map((r) => r.teamId).filter((id): id is string => !!id),
  );
  const unmet = new Map<string, number>();
  const waiting = new Map<string, Set<string>>();
  const late = (i: ScheduledImprovement) => i.state === "unscheduled" || i.late;
  for (const i of schedule.improvements) {
    for (const u of i.unallocated ?? [])
      if (u.teamId && templates.has(u.teamId))
        unmet.set(u.teamId, (unmet.get(u.teamId) ?? 0) + u.hours);
    if (!late(i)) continue;
    const owner = schedule.resources.find((r) =>
      i.allocations.some((a) => a.positionId === r.id),
    )?.teamId;
    for (const team of new Set(
      [...(i.unallocated ?? []).map((u) => u.teamId), owner].filter(
        (t): t is string => !!t,
      ),
    ))
      waiting.set(team, (waiting.get(team) ?? new Set()).add(i.id));
  }
  const requirements = new Map(
    schedule.resourceRequirements?.teams.map((t) => [t.teamId, t]),
  );
  return [...teams]
    .filter((id) => templates.has(id))
    .map((id) => ({
      id,
      name: teamName(id),
      role: templates.get(id)!.title,
      utilization: (() => {
        const req = requirements.get(id);
        return req?.productiveHours != null && req.productiveHours > 0
          ? (req.implementationHours +
              (req.operationalHours ??
                schedule.resources
                  .filter((r) => r.teamId === id)
                  .reduce(
                    (n, r) =>
                      n + r.months.reduce((s, m) => s + m.operational, 0),
                    0,
                  ))) /
              req.productiveHours
          : req?.productiveHours === 0
            ? Infinity
            : null;
      })(),
      unmetHours: Math.round(unmet.get(id) ?? 0),
      waiting: waiting.get(id)?.size ?? 0,
    }))
    .sort(
      (a, b) =>
        b.unmetHours - a.unmetHours ||
        b.waiting - a.waiting ||
        (b.utilization ?? 0) - (a.utilization ?? 0) ||
        a.name.localeCompare(b.name),
    );
}

/** Headline differences between a baseline and a what-if schedule. */
export function scheduleImpact(
  baseline: ResourceSchedule,
  scenario: ResourceSchedule,
) {
  const active = (s: ResourceSchedule) =>
    s.improvements.filter(
      (i) => i.state === "scheduled" || i.state === "unscheduled",
    );
  const lastEnd = (s: ResourceSchedule) =>
    active(s)
      .map((i) => i.end)
      .filter((e): e is string => !!e)
      .sort()
      .at(-1) ?? null;
  const before = new Map(baseline.improvements.map((i) => [i.id, i.end]));
  let sooner = 0;
  let later = 0;
  for (const i of active(scenario)) {
    const was = before.get(i.id);
    if (!i.end || !was) continue;
    if (i.end < was) sooner++;
    else if (i.end > was) later++;
  }
  const unscheduled = (s: ResourceSchedule) =>
    active(s).filter((i) => !i.end).length;
  const lateCount = (s: ResourceSchedule) =>
    active(s).filter((i) => i.late).length;
  return {
    lastEnd: { before: lastEnd(baseline), after: lastEnd(scenario) },
    unscheduled: {
      before: unscheduled(baseline),
      after: unscheduled(scenario),
    },
    late: { before: lateCount(baseline), after: lateCount(scenario) },
    sooner,
    later,
  };
}

/** Delivery position of one schedule. A completion date for the whole plan is
 * reported only when every active initiative is scheduled within the horizon. */
export function deliveryOutcome(schedule: ResourceSchedule) {
  const active = schedule.improvements.filter(
    (i) => i.state === "scheduled" || i.state === "unscheduled",
  );
  const scheduled = active.filter((i) => i.state === "scheduled" && i.end);
  const unscheduled = active.length - scheduled.length;
  const conditional = scheduled.filter((i) => i.conditional).length;
  const unplacedHours = Math.round(
    active.reduce(
      (s, i) => s + (i.unallocated ?? []).reduce((n, u) => n + u.hours, 0),
      0,
    ),
  );
  const lastScheduledEnd =
    scheduled
      .map((i) => i.end!)
      .sort()
      .at(-1) ?? null;
  return {
    active: active.length,
    conditional,
    scheduled: scheduled.length,
    unscheduled,
    unplacedHours,
    late: scheduled.filter((i) => i.late).length,
    lastScheduledEnd,
    allComplete:
      unscheduled === 0 && conditional === 0 ? lastScheduledEnd : null,
  };
}
export type DeliveryOutcome = ReturnType<typeof deliveryOutcome>;
