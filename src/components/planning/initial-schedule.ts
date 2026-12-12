// Shared by the server (PlanningModule) and the browser (PlanningWorkspace) so
// both derive the priority-and-capacity schedule inputs the same way.
import type { PlanningData, PlanningKind } from "@/lib/domain/planning";
import type { WorkforceData } from "@/lib/domain/workforce";
import { fiscalYearStartIso } from "@/lib/domain/improvements";
import { priorityCapacitySchedule } from "@/lib/domain/priority-schedule";

type Params = { get(key: string): string | null };

/** Workspace view kind from the URL, as the workspace resolves it. */
export const viewKind = (kinds: PlanningKind[], params: Params) =>
  kinds.includes(params.get("view") as PlanningKind)
    ? (params.get("view") as PlanningKind)
    : kinds[0];

/** Roadmap horizon from the URL: 1 and 3 plan three years, 5 plans five. */
export const horizonSpan = (params: Params) =>
  (["1", "3", "5"].includes(params.get("years") ?? "")
    ? params.get("years")
    : "3") as "1" | "3" | "5";

/** Units doing the planned work, the one with the most hours first. */
export function waitOptions(
  data: PlanningData,
  workforce: WorkforceData | null,
) {
  const pillarHours = new Map<string, number>();
  for (const row of data.rows.filter((r) => r.kind === "initiative"))
    for (const effort of row.teamEfforts ?? []) {
      const pillarId =
        workforce?.teams?.find((t) => t.id === effort.teamId)?.pillarId ??
        effort.pillarId;
      if (pillarId && effort.hours > 0)
        pillarHours.set(
          pillarId,
          (pillarHours.get(pillarId) ?? 0) + effort.hours,
        );
    }
  return (workforce?.pillars ?? [])
    .filter((p) => pillarHours.has(p.id))
    .sort(
      (a, b) =>
        pillarHours.get(b.id)! - pillarHours.get(a.id)! ||
        a.name.localeCompare(b.name),
    );
}

/** Every value besides planning and workforce that the base schedule reads. */
export type ScheduleInputs = {
  startYear: number;
  fiscalStartMonth: number;
  horizonYears: number;
  hireFrom: string;
  waitForPillarId: string | undefined;
};

export function scheduleInputs(
  data: PlanningData,
  workforce: WorkforceData | null,
  methodValues: { planStartYear: number; fiscalStartMonth: number },
  params: Params,
): ScheduleInputs {
  const startYear = methodValues.planStartYear;
  const fiscalStartMonth = methodValues.fiscalStartMonth;
  return {
    startYear,
    fiscalStartMonth,
    horizonYears: horizonSpan(params) === "5" ? 5 : 3,
    hireFrom: fiscalYearStartIso(startYear, fiscalStartMonth),
    waitForPillarId: waitOptions(data, workforce).find(
      (p) => p.key === params.get("wait"),
    )?.id,
  };
}

export const sameInputs = (a: ScheduleInputs, b: ScheduleInputs) =>
  a.startYear === b.startYear &&
  a.fiscalStartMonth === b.fiscalStartMonth &&
  a.horizonYears === b.horizonYears &&
  a.hireFrom === b.hireFrom &&
  a.waitForPillarId === b.waitForPillarId;

export type BaseSchedule = ReturnType<typeof priorityCapacitySchedule>;

/** The base (no added headcount) schedule and the inputs it was computed from. */
export type InitialSchedule = { inputs: ScheduleInputs; result: BaseSchedule };

export const computeBaseSchedule = (
  planning: PlanningData,
  workforce: WorkforceData,
  inputs: ScheduleInputs,
): BaseSchedule => priorityCapacitySchedule({ planning, workforce, ...inputs });

/**
 * The server's schedule, only while it was computed from exactly the planning
 * records, workforce and inputs now in use; otherwise undefined (recompute).
 */
export const reusableSchedule = (
  initial: InitialSchedule | null | undefined,
  inputs: ScheduleInputs,
  sameRecords: boolean,
) =>
  initial && sameRecords && sameInputs(initial.inputs, inputs)
    ? initial.result
    : undefined;
