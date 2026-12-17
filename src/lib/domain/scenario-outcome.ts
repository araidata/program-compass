import {
  strategicInvestment,
  type StrategicInvestment,
  isStrategicInvestment,
} from "./strategic-investment";
import { Prisma } from "../../generated/prisma/browser";
import { scenarioReport, type FinanceData, type FinanceRow } from "./finance";
import {
  improvementFromRow,
  improvementLabor,
  parsePeriod,
} from "./improvements";
import type { PlanningData } from "./planning";
import { scenarioSchedule, type ScenarioSchedule } from "./scenario-schedule";
import type { WorkforceData } from "./workforce";

export type PlanInitiative = {
  id: string;
  title: string;
  /** The objective it is listed under; "" when it has none. */
  objectiveId: string;
  hours: number;
  hasCost: boolean;
};
export type PlanObjective = {
  id: string;
  title: string;
  priority: number;
  period: string | null;
  /** Last day of the target period. */
  due: string | null;
  initiatives: PlanInitiative[];
};

/** Active objectives with the work each brings into a scenario. */
export function planObjectives(
  planning: PlanningData,
  fiscalStartMonth: number,
): PlanObjective[] {
  const list: PlanObjective[] = planning.options.objectives
    .filter((o) => o.active !== false)
    .map((o) => ({
      id: o.id,
      title: o.label,
      priority: o.priority ?? 0,
      period: o.targetPeriod ?? null,
      due: parsePeriod(o.targetPeriod ?? null, fiscalStartMonth)?.end ?? null,
      initiatives: [],
    }));
  const byId = new Map(list.map((o) => [o.id, o]));
  const loose: PlanObjective = {
    id: "",
    title: "Initiatives without an objective",
    priority: 0,
    period: null,
    due: null,
    initiatives: [],
  };
  for (const r of planning.rows) {
    if (r.kind !== "initiative" || r.values.status === "cancelled") continue;
    const owner =
      ((r.values.objectiveIds as string[]) ?? [])
        .map((id) => byId.get(id))
        .find(Boolean) ?? loose;
    owner.initiatives.push({
      id: r.id,
      title: String(r.values.title),
      objectiveId: owner.id,
      hours: improvementLabor(improvementFromRow(r)).totalHours ?? 0,
      hasCost: r.values.oneTimeCost != null || r.values.recurringCost != null,
    });
  }
  return loose.initiatives.length ? [...list, loose] : list;
}

export type InitiativeOutcome = {
  id: string;
  start: string | null;
  end: string | null;
  /** Last month of managed work when the rest waits on another team. */
  internalEnd: string | null;
  completed: boolean;
  /** Teams outside the scenario whose part has no confirmed date. */
  waitsFor: string[];
  reason: "external" | "blocked" | "estimate" | "capacity" | null;
};
export type TeamLoad = { have: number; used: number };
export type ScenarioOutcome = {
  improvements: InitiativeOutcome[];
  /** Hours by team and plan year, from the current month on. */
  load: Record<string, TeamLoad[]>;
  /** New spending by plan year, without pay; known amounts only. */
  spending: { year: number; amount: number; complete: boolean }[];
  investment?: StrategicInvestment;
  proposedPositions?: {
    id: string;
    title: string;
    teamId: string | null;
    startDate: string | null;
  }[];
  /** Work added because a chosen initiative cannot start without it. */
  pulledIn: { id: string; title: string; neededBy: string[] }[];
};
type Report = ReturnType<typeof scenarioReport>;

/** The part of a scenario's report and schedule the Planning & Funding pages show. */
export function scenarioOutcome(
  report: Pick<Report, "annual" | "requirements"> & Partial<Report>,
  schedule: Pick<ScenarioSchedule, "improvements"> &
    Partial<Pick<ScenarioSchedule, "resources" | "start">>,
  today?: string,
  planning?: PlanningData | null,
): ScenarioOutcome {
  const load: ScenarioOutcome["load"] = {};
  const years = report.annual.length;
  const start = schedule.start;
  const elapsed =
    today && start
      ? (+today.slice(0, 4) - +start.slice(0, 4)) * 12 +
        +today.slice(5, 7) -
        +start.slice(5, 7)
      : 0;
  for (const r of schedule.resources ?? []) {
    if (!r.teamId) continue;
    const team = (load[r.teamId] ??= Array.from({ length: years }, () => ({
      have: 0,
      used: 0,
    })));
    r.months.forEach((m, i) => {
      const year = team[Math.floor(i / 12)];
      if (!year || i < elapsed) return;
      year.have += m.productive;
      year.used += m.allocated + m.operational;
    });
  }
  const investment =
    report.lines && report.scenario && report.methods && report.members
      ? strategicInvestment(report as Report, planning)
      : undefined;
  return {
    investment,
    proposedPositions: schedule.resources
      ?.filter((p) => p.status === "proposed" || p.status === "conditional")
      .map((p) => ({
        id: p.id,
        title: p.title,
        teamId: p.teamId,
        startDate: p.availableFrom,
      })),
    load,
    improvements: schedule.improvements.map((i) => {
      const waits = (i.unallocated ?? []).filter(
        (u) => u.reason === "external",
      );
      return {
        id: i.id,
        start: i.start ?? i.internalStart ?? null,
        end: i.end,
        internalEnd: i.internalEnd ?? null,
        completed: i.state === "completed",
        waitsFor: [
          ...new Set(waits.map((u) => u.teamId).filter((t) => t !== null)),
        ],
        reason:
          i.end || i.state === "completed"
            ? null
            : waits.length
              ? "external"
              : i.constraints.some((c) => c.type === "estimate")
                ? "estimate"
                : (i.unallocated ?? []).some((u) => u.reason === "blocked")
                  ? "blocked"
                  : "capacity",
      };
    }),
    spending: investment
      ? investment.annual.map((a) => ({
          year: a.year,
          amount: Number(a.total),
          complete: a.complete,
        }))
      : report.annual.map((a) => {
          const added = a.details.filter(isStrategicInvestment);
          return {
            year: a.year,
            amount: added
              .reduce((s, d) => s.plus(d.total ?? 0), new Prisma.Decimal(0))
              .toNumber(),
            complete: added.every((d) => d.total !== null),
          };
        }),
    pulledIn: report.requirements
      .filter((r) => r.kind === "improvement")
      .map((r) => ({ id: r.id, title: r.title, neededBy: r.requiredBy })),
  };
}

export function evaluateScenario(
  data: FinanceData,
  planning: PlanningData,
  workforce: WorkforceData,
  row: FinanceRow,
  today: string,
): ScenarioOutcome {
  const report = scenarioReport(data, planning, workforce, [], row);
  return scenarioOutcome(
    report,
    scenarioSchedule(data, planning, workforce, [], row, report, today),
    today,
    planning,
  );
}

export type ObjectiveStatus = {
  kind: "on-time" | "late" | "waiting" | "no-fit";
  start: string | null;
  end: string | null;
  monthsLate: number;
  /** Teams outside the scenario it waits for. */
  waitsFor: string[];
};
const monthsBetween = (a: string, b: string) =>
  (+a.slice(0, 4) - +b.slice(0, 4)) * 12 + +a.slice(5, 7) - +b.slice(5, 7);

/** One status for an objective, from the initiatives of it that a scenario includes. */
export function objectiveStatus(
  objective: Pick<PlanObjective, "due">,
  chosen: string[],
  outcome: ScenarioOutcome | null | undefined,
): ObjectiveStatus | null {
  if (!chosen.length || !outcome) return null;
  const byId = new Map(outcome.improvements.map((i) => [i.id, i]));
  const work = chosen.map((id) => byId.get(id));
  if (!work.every((w) => w !== undefined)) return null;
  const dates = (values: (string | null)[]) =>
    values.filter((v) => v !== null).sort();
  const start = dates(work.map((w) => w.start))[0] ?? null;
  const end = dates(work.map((w) => w.end ?? w.internalEnd)).at(-1) ?? null;
  const open = work.filter((w) => !w.end && !w.completed);
  const waitsFor = [...new Set(open.flatMap((w) => w.waitsFor))];
  const base = { start, end, monthsLate: 0, waitsFor };
  if (open.length)
    return { ...base, kind: waitsFor.length ? "waiting" : "no-fit" };
  const monthsLate =
    objective.due && end && end > objective.due
      ? monthsBetween(end, objective.due)
      : 0;
  return {
    ...base,
    monthsLate: Math.max(0, monthsLate),
    kind: monthsLate > 0 ? "late" : "on-time",
  };
}
