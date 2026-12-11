import { planningWorkforce, boundaryResourceKinds } from "./planning-boundary";
import {
  planScheduling,
  scenarioHorizon,
  type ScenarioAssumptions,
} from "./scenario-assumptions";
import { withAddedPeople } from "./scenario-people";
import { withInheritedPriority } from "./planning";
import { fiscalYearStartIso } from "./improvements";
import {
  scenarioReport,
  type FinanceData,
  type FinanceRow,
  type Scenario,
  type ScenarioItem,
} from "./finance";
import { scenarioInputs } from "./scenario-workspace";
import { resourceSchedule, type FundingGate } from "./resource-schedule";
import type { PlanningData, PlanningRow } from "./planning";
import type { MaturityProjection } from "./maturity-projection";
import type { WorkforceData } from "./workforce";
import type { CapabilityView } from "./capabilities";
import { isAuthorized } from "./position-status";

/** Schedule what the plan takes. Funding is a comparison, never a gate: approved,
 * requested or unknown funding never hides the hires, acquisitions and delivery
 * timing the selected improvements require. Hours (capacity) still set timing.
 */
export function scenarioSchedule(
  data: FinanceData,
  planning: PlanningData,
  workforce: WorkforceData,
  capabilities: CapabilityView[],
  row: FinanceRow,
  financial = scenarioReport(data, planning, workforce, capabilities, row),
  /** Today (ISO) for a live plan: unstarted work is never placed in past months. */
  today?: string,
) {
  ({ data, workforce, row } = withAddedPeople(data, workforce, row));
  const input = scenarioInputs(data, row),
    scenario = row.values as Scenario;
  const sourceWorkforce = workforce;
  const boundary = input.assumptions.planningBoundary ?? {
    kind: "enterprise" as const,
  };
  workforce = planningWorkforce(workforce, boundary);
  // Retain organization names while only positions inside the saved boundary
  // supply capacity. Collaborators need coordination, not a copied workforce plan.
  const resourceKinds = boundaryResourceKinds(
    sourceWorkforce,
    workforce,
    boundary,
  );
  // Effective members: chosen improvements, their prerequisites and requirements.
  const members: ScenarioItem[] = financial.members;
  const start = fiscalYearStartIso(
    scenario.startYear,
    scenario.fiscalStartMonth,
  );
  // Availability of required technology; funding never gates the schedule.
  const availability: Record<string, FundingGate> = {};
  const selectedIds = members
    .filter((m) => m.initiativeId && m.included)
    .map((m) => m.initiativeId!);
  for (const improvement of planning.rows.filter(
    (r) => r.kind === "initiative" && selectedIds.includes(r.id),
  )) {
    const gates: FundingGate[] = [];
    for (const technologyId of (improvement.values.technologyIds as string[]) ??
      []) {
      const technology = planning.rows.find(
        (r) => r.kind === "technology" && r.id === technologyId,
      );
      if (!technology || technology.values.state === "retired") {
        gates.push({
          from: null,
          message: `Required technology ${technology?.values.title ?? "not found"} is ${technology ? "retired" : "missing"}.`,
        });
        continue;
      }
      // The counted alternative stands in for an option that is not counted.
      const alternatives = new Set([
        technologyId,
        ...((technology.values.alternativeIds as string[]) ?? []),
        ...planning.rows
          .filter((r) =>
            ((r.values.alternativeIds as string[]) ?? []).includes(
              technologyId,
            ),
          )
          .map((r) => r.id),
      ]);
      const member = members.find(
        (m) =>
          m.included && !!m.technologyId && alternatives.has(m.technologyId),
      );
      // Existing technology is in service; required technology is available from
      // its recorded or derived start.
      gates.push({
        from:
          member?.startDate ??
          (typeof technology.values.startDate === "string" &&
          technology.values.state !== "existing"
            ? technology.values.startDate
            : start),
        until: technology.values.retirementDate as string | null,
      });
    }
    if (gates.length)
      availability[improvement.id] = gates.some((g) => !g.from)
        ? {
            from: null,
            message: gates
              .filter((g) => !g.from)
              .map((g) => g.message)
              .join(" "),
          }
        : {
            from: gates
              .map((g) => g.from!)
              .sort()
              .at(-1)!,
            until: gates
              .map((g) => g.until)
              .filter((s): s is string => !!s)
              .sort()[0],
            message: gates
              .map((g) => g.message)
              .filter(Boolean)
              .join(" "),
          };
  }
  const rows = withInheritedPriority(planning);
  const schedule = resourceSchedule({
    startYear: scenario.startYear,
    horizonYears: scenarioHorizon(scenario),
    fiscalStartMonth: scenario.fiscalStartMonth,
    workforce,
    rows,
    selectedIds,
    notBefore: today ? `${today.slice(0, 7)}-01` : undefined,
    members,
    assumptions: planScheduling(
      withFirstObjectives(input.assumptions, rows, selectedIds),
    ),
    funding: availability,
    resourceKinds,
    collaboratorPositions: sourceWorkforce.positions
      .filter(
        (p) => !workforce.positions.some((included) => included.id === p.id),
      )
      .map((p) => ({ id: p.id, title: p.title })),
  });
  // Historical captures may retain projections; new plans use manual assessments.
  const historicalMaturity: { maturity?: MaturityProjection } = {};
  const annual = financial.annual.map((a, yearIndex) => {
    const buckets = schedule.resources.flatMap((p) =>
      p.months.slice(yearIndex * 12, yearIndex * 12 + 12),
    );
    const sum = (
      key: "fte" | "productive" | "operational" | "allocated" | "remaining",
    ) => buckets.reduce((s, b) => s + b[key], 0);
    const unstaffedBaseline = Object.entries(
      schedule.requirements?.baselineOperational ?? {},
    )
      .filter(([id]) => !schedule.resources.some((r) => r.teamId === id))
      .reduce(
        (n, [, series]) =>
          n +
          series
            .slice(yearIndex * 12, yearIndex * 12 + 12)
            .reduce((v, h) => v + h, 0),
        0,
      );
    return {
      year: a.year,
      end: a.end,
      fte: sum("fte") / 12,
      productive: sum("productive"),
      operational: sum("operational") + unstaffedBaseline,
      strategic: sum("productive") - sum("operational") - unstaffedBaseline,
      allocated: sum("allocated"),
      remaining: sum("remaining") - unstaffedBaseline,
      completed: schedule.improvements.filter(
        (i) => i.feasible && i.end && i.end <= a.end,
      ).length,
      gaps: capabilities
        .filter((c) => c.applicable)
        .map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          actual: c.currentLevel,
          target: a.gaps.find((g) => g.id === c.id)?.target ?? c.targetLevel,
          projected: c.currentLevel,
        })),
    };
  });
  const objectives = planning.options.objectives
    .map((o) => {
      const linked = planning.rows.filter(
        (r) =>
          r.kind === "initiative" &&
          ((r.values.objectiveIds as string[]) ?? []).includes(o.id),
      );
      const work = linked.map((r) =>
        schedule.improvements.find((i) => i.id === r.id),
      );
      return {
        id: o.id,
        title: o.label,
        total: linked.length,
        completed: work.filter((i) => i?.feasible && i.end).length,
        outstanding: linked
          .filter((_, n) => !work[n]?.feasible || !work[n]?.end)
          .map((r) => String(r.values.title)),
        constraints: [
          ...new Set(
            work.flatMap(
              (i) => i?.constraints.map((c) => c.type) ?? ["dependency"],
            ),
          ),
        ],
      };
    })
    .filter((o) => o.total > 0);
  return {
    ...schedule,
    ...historicalMaturity,
    annual,
    objectives,
    staffing: {
      authorized: workforce.positions.filter((p) => isAuthorized(p, start))
        .length,
      filled: workforce.positions.filter((p) => p.status === "filled").length,
      vacant: workforce.positions.filter((p) => p.status === "vacant").length,
      proposed: workforce.positions.filter(
        (p) =>
          p.status === "proposed" &&
          members.some((m) => m.positionId === p.id && m.included),
      ).length,
    },
  };
}

/** "Do first" objectives outrank all other work; an initiative's own scenario priority still wins. */
function withFirstObjectives(
  assumptions: ScenarioAssumptions,
  rows: PlanningRow[],
  selectedIds: string[],
): ScenarioAssumptions["scheduling"] {
  const first = new Set(assumptions.firstObjectives);
  if (!first.size) return assumptions.scheduling;
  const improvements = { ...assumptions.scheduling.improvements };
  for (const id of selectedIds) {
    const row = rows.find((r) => r.id === id);
    if (!row || improvements[id]?.priority != null) continue;
    const isFirst = ((row.values.objectiveIds as string[]) ?? []).some((o) =>
      first.has(o),
    );
    improvements[id] = {
      ...(improvements[id] ?? {
        earliestStart: null,
        fixed: false,
        deferred: false,
        effortMultiplier: 1,
      }),
      priority: isFirst
        ? 5
        : Math.min(4, (row.values.priority as number | null) ?? 3),
    };
  }
  return { ...assumptions.scheduling, improvements };
}
export type ScenarioSchedule = ReturnType<typeof scenarioSchedule>;
