import "server-only";
import {
  forecastSchedule,
  improvementFromRow,
  improvementLabor,
  quarterOf,
  readiness,
  teamPlans,
  technologyFromRow,
  type ImprovementPlan,
} from "@/lib/domain/improvements";
import { teamCapacity } from "@/lib/domain/team-capacity";
import { loadPlanning } from "./planning";
import { loadWorkforce } from "./workforce";
import { loadMethods } from "./methods";

/**
 * Derived improvement plan: readiness, quarterly forecast and team demand.
 * Team improvement capacity = filled capacity − BAU − recurring workload of
 * improvements already completed. Teams without filled positions have unknown
 * capacity and are reported, never treated as unlimited.
 */
export async function loadImprovementPlan(
  today = new Date().toISOString().slice(0, 10),
): Promise<ImprovementPlan> {
  const [planning, workforce, methods] = await Promise.all([
    loadPlanning(),
    loadWorkforce(),
    loadMethods(),
  ]);
  const fsm = methods.values.fiscalStartMonth;
  const currentQ = quarterOf(today, fsm);
  const firstFy = Math.floor(currentQ / 4);
  const improvements = planning.rows
    .filter((r) => r.kind === "initiative")
    .map(improvementFromRow);
  const technologies = planning.rows
    .filter((r) => r.kind === "technology")
    .map(technologyFromRow);
  const defaultHoursPerFte = workforce?.defaultProductiveHours ?? 1500;
  const teams = (workforce?.teams ?? []).map((team) => {
    const cap = teamCapacity(
      team,
      {
        positions: workforce?.positions ?? [],
        bauWork: workforce?.bauWork ?? [],
        efforts: [],
        defaultProductiveHours: defaultHoursPerFte,
      },
      firstFy,
    );
    const operational = improvements
      .filter((i) => i.status === "completed" && i.teamId === team.id)
      .reduce((s, i) => s + (i.recurringHoursPerMonth ?? 0) * 12, 0);
    return {
      id: team.id,
      name: team.name,
      availableHours:
        cap.capacityHours > 0 ? cap.availableHours - operational : null,
      filledFte: cap.filledFte,
    };
  });
  const schedule = forecastSchedule({
    improvements,
    startQ: currentQ,
    fiscalStartMonth: fsm,
    teamCapacity: Object.fromEntries(
      teams.map((t) => [t.id, t.availableHours]),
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
