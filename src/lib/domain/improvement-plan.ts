import {
  planningWorkforce,
  defaultPlanningBoundary,
} from "./planning-boundary";
import {
  forecastSchedule,
  improvementFromRow,
  improvementLabor,
  improvementOperations,
  quarterOf,
  readiness,
  teamPlans,
  technologyFromRow,
  parsePeriod,
  quarterPeriod,
  type ImprovementInput,
  type Forecast,
  type ImprovementPlan,
  committedWork,
} from "./improvements";
import { laborResourceId } from "./labor";
import { teamCapacity } from "./team-capacity";
import { withInheritedPriority, type PlanningData } from "./planning";
import type { WorkforceData } from "./workforce";
import type { Methods } from "./methods";

/** A bar uses one timing basis; partial commitments remain separately disclosed. */
export function improvementTiming(
  improvement: Pick<ImprovementInput, "startDate" | "endDate" | "targetPeriod">,
  forecast: Forecast | undefined,
  fiscalStartMonth: number,
  /** The record's stage: dates on uncommitted work are intended, not committed. */
  stage?: { status?: unknown; investmentState?: unknown },
) {
  if (improvement.startDate && improvement.endDate)
    return {
      start: improvement.startDate,
      end: improvement.endDate,
      basis: !stage || committedWork(stage) ? "Committed" : "Intended",
    };
  if (forecast?.startQ != null && forecast.endQ != null)
    return {
      start: quarterPeriod(forecast.startQ, fiscalStartMonth).start,
      end: quarterPeriod(forecast.endQ, fiscalStartMonth).end,
      basis: "Forecast",
    };
  const desired = parsePeriod(improvement.targetPeriod, fiscalStartMonth);
  return {
    start: desired?.start ?? null,
    end: desired?.end ?? null,
    basis: desired ? "Desired" : "Unscheduled",
  };
}

/** Pure projection: historical callers supply the captured inputs and date. */
export function buildImprovementPlan(
  planning: PlanningData,
  workforce: WorkforceData | null,
  methods: Methods,
  today: string,
): ImprovementPlan {
  if (workforce)
    workforce = planningWorkforce(
      workforce,
      defaultPlanningBoundary(workforce),
    );
  const fsm = methods.values.fiscalStartMonth;
  const currentQ = quarterOf(today, fsm);
  const firstFy = Math.floor(currentQ / 4);
  const improvements = withInheritedPriority(planning)
    .filter((r) => r.kind === "initiative")
    .map(improvementFromRow);
  const technologies = planning.rows
    .filter((r) => r.kind === "technology")
    .map(technologyFromRow);
  const defaultHoursPerFte = workforce?.defaultProductiveHours ?? null;
  const laborPools = [
    ...(workforce?.teams ?? []),
    ...(workforce?.pillars ?? [])
      .filter(
        (p) =>
          workforce?.positions.some((x) => !x.teamId && x.pillarId === p.id) ||
          planning.rows.some((r) =>
            r.teamEfforts?.some((e) => e.pillarId === p.id),
          ),
      )
      .map((p) => ({
        id: `pillar:${p.id}`,
        name: `${p.name} (pillar positions)`,
      })),
  ];
  const teams = laborPools.map((team) => {
    const cap = teamCapacity(
      team,
      {
        positions: (workforce?.positions ?? []).map((p) => ({
          ...p,
          teamId: laborResourceId(p),
        })),
        bauWork: workforce?.bauWork ?? [],
        efforts: [],
        defaultProductiveHours: workforce?.defaultProductiveHours ?? null,
      },
      firstFy,
    );
    return {
      id: team.id,
      name: team.name,
      availableHours:
        cap.missingCapacity || cap.roles.length === 0
          ? null
          : cap.availableHours,
      filledFte: cap.filledFte,
    };
  });
  const schedule = forecastSchedule({
    improvements,
    startQ: currentQ,
    fiscalStartMonth: fsm,
    teamCapacity: Object.fromEntries(
      teams.map((t) => [
        t.id,
        t.availableHours == null
          ? null
          : t.availableHours -
            improvements
              .filter((i) => i.status === "completed")
              .reduce(
                (sum, i) =>
                  sum +
                  improvementOperations(i)
                    .filter((l) => l.teamId === t.id)
                    .reduce((n, l) => n + l.hours * 12, 0),
                0,
              ),
      ]),
    ),
    teamNames: Object.fromEntries(teams.map((t) => [t.id, t.name])),
  });
  const plans = teamPlans({
    improvements,
    teams,
    forecasts: schedule.forecasts,
    firstFy,
    fiscalStartMonth: fsm,
    defaultHoursPerFte,
  });
  let unassignedHours = 0;
  let missingEstimates = 0;
  for (const i of improvements) {
    if (["completed", "deferred", "cancelled"].includes(i.status)) continue;
    const labor = improvementLabor(i);
    if (labor.totalHours == null) missingEstimates++;
    unassignedHours += labor.lines
      .filter((l) => !l.teamId)
      .reduce((s, l) => s + l.hours, 0);
  }
  return {
    fiscalStartMonth: fsm,
    currentQ,
    firstFy,
    defaultHoursPerFte,
    forecasts: schedule.forecasts,
    readiness: Object.fromEntries(
      improvements.map((i) => {
        const r = readiness(i, technologies);
        return [i.id, { level: r.level, missing: r.missing }];
      }),
    ),
    teams: plans.map((p) => ({
      ...p,
      quarterCapacity: schedule.quarterCapacity[p.id] ?? null,
      allocated: schedule.allocated[p.id] ?? [],
    })),
    unassignedHours,
    missingEstimates,
  };
}
