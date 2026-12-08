import { planningWorkforce } from "./planning-boundary";
import { planScheduling, scenarioHorizon } from "./scenario-assumptions";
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
import type { PlanningData } from "./planning";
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
) {
  const input = scenarioInputs(data, row),
    scenario = row.values as Scenario;
  const sourceWorkforce = workforce;
  const boundary = input.assumptions.planningBoundary ?? {
    kind: "enterprise" as const,
  };
  workforce = planningWorkforce(workforce, boundary);
  // Retain organization names while only positions inside the saved boundary
  // supply capacity. Collaborators need coordination, not a copied workforce plan.
  const internalPillar = (id: string) =>
    boundary.kind === "enterprise" ||
    (boundary.kind === "pillar" && boundary.id === id) ||
    (boundary.kind === "department" &&
      sourceWorkforce.pillars.some(
        (p) => p.id === id && p.departmentId === boundary.id,
      ));
  const resourceKinds: Record<string, "managed" | "external"> =
    Object.fromEntries([
      ...sourceWorkforce.pillars.map((p) => [
        `pillar:${p.id}`,
        internalPillar(p.id) ? "managed" : "external",
      ]),
      ...(sourceWorkforce.teams ?? []).map((t) => [
        t.id,
        boundary.kind === "team"
          ? boundary.id === t.id
            ? "managed"
            : "external"
          : internalPillar(t.pillarId)
            ? "managed"
            : "external",
      ]),
    ]);
  for (const position of workforce.positions) {
    const id =
      position.teamId ||
      (position.pillarId ? `pillar:${position.pillarId}` : null);
    if (id) resourceKinds[id] = "managed";
  }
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
  const schedule = resourceSchedule({
    startYear: scenario.startYear,
    horizonYears: scenarioHorizon(scenario),
    fiscalStartMonth: scenario.fiscalStartMonth,
    workforce,
    rows: withInheritedPriority(planning),
    selectedIds,
    members,
    assumptions: planScheduling(input.assumptions.scheduling),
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
    return {
      year: a.year,
      end: a.end,
      fte: sum("fte") / 12,
      productive: sum("productive"),
      operational: sum("operational"),
      strategic: sum("productive") - sum("operational"),
      allocated: sum("allocated"),
      remaining: sum("remaining"),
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
export type ScenarioSchedule = ReturnType<typeof scenarioSchedule>;
