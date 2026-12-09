import type { SnapshotDataset } from "../server/capture";
import type { PlanningRow } from "./planning";
import type { ScheduledImprovement } from "./resource-schedule";
import { MAX_LEVEL } from "./maturity";
import { mean, type CapabilityView } from "./capabilities";
import { quarterPeriod, type Forecast } from "./improvements";

export type EnterpriseDate = { id: string; end: string | null };

/** A shared initiative's scalar is an ambition, not evidence for every capability. */
export function expectedCapabilityOutcome(
  row: PlanningRow,
  capabilityId: string,
) {
  const explicit = (
    row.values.capabilityOutcomes as
      import("./planning").CapabilityOutcome[] | undefined
  )?.find((o) => o.capabilityId === capabilityId);
  if (explicit) return explicit;
  const linked = (row.values.capabilityIds as string[]) ?? [];
  return linked.length === 1 && linked[0] === capabilityId
    ? {
        expectedMaturity: row.values.expectedMaturity as number | null,
        rationale: String(row.values.maturityRationale ?? ""),
      }
    : null;
}

/** Enterprise dates are commitments first, otherwise the existing capacity forecast.
 * Funding selection and investment approval do not gate the strategic plan. */
export function enterpriseImprovementDates(
  rows: PlanningRow[],
  forecasts: Record<string, Forecast> = {},
  fiscalStartMonth = 1,
): EnterpriseDate[] {
  return rows
    .filter((r) => r.kind === "initiative")
    .map((r) => {
      const forecast = forecasts[r.id];
      const end =
        typeof r.values.endDate === "string"
          ? r.values.endDate
          : forecast?.endQ != null
            ? quarterPeriod(forecast.endQ, fiscalStartMonth).end
            : null;
      return { id: r.id, end };
    });
}

export function plannedMaturity(
  capabilities: Parameters<typeof maturityProjection>[0],
  rows: PlanningRow[],
  periods: { year: number; end: string }[],
  forecasts: Record<string, Forecast> = {},
  fiscalStartMonth = 1,
) {
  return maturityProjection(
    capabilities,
    rows,
    enterpriseImprovementDates(rows, forecasts, fiscalStartMonth).map(
      ({ id, end }) => ({ id, end, feasible: end !== null, constraints: [] }),
    ),
    periods,
    "planned",
  );
}

export type MaturityOutcome = {
  improvementId: string;
  title: string;
  level: number;
  rationale: string;
  date: string | null;
  unverified: boolean;
  issues: string[];
  constraints: string[];
};
export type CapabilityProjection = {
  id: string;
  code: string;
  name: string;
  actual: number | null;
  target: number | null;
  years: {
    year: number;
    end: string;
    projected: number | null;
    gap: number | null;
    exceedsTarget: boolean;
  }[];
  targetDate: string | null;
  outcomes: MaturityOutcome[];
  unmapped: number;
  information: string[];
};
/** Absolute professional judgement, gated by the existing schedule. Never adds legacy uplift.
 * Outcome prerequisites constrain recognition, not implementation. Completion of a
 * prerequisite need not carry a maturity mapping. Cycles are invalid even if dated.
 */
export function maturityProjection(
  capabilities: readonly Pick<
    CapabilityView,
    "id" | "code" | "name" | "applicable" | "currentLevel" | "targetLevel"
  >[],
  rows: PlanningRow[],
  schedule: Pick<
    ScheduledImprovement,
    "id" | "end" | "feasible" | "constraints"
  >[],
  periods: { year: number; end: string }[],
  basis: "planned" | "scenario" = "scenario",
) {
  const improvements = rows
      .filter((r) => r.kind === "initiative")
      .sort((a, b) => a.id.localeCompare(b.id)),
    byId = new Map(improvements.map((r) => [r.id, r]));
  const completions = new Map(schedule.map((s) => [s.id, s]));
  const memo = new Map<
    string,
    { date: string | null; issues: string[]; constraints: string[] }
  >();
  const visiting = new Set<string>();
  function recognition(id: string): {
    date: string | null;
    issues: string[];
    constraints: string[];
  } {
    if (visiting.has(id))
      return {
        date: null,
        issues: ["Circular maturity advancement prerequisites"],
        constraints: ["prerequisite"],
      };
    const cached = memo.get(id);
    if (cached) return cached;
    const row = byId.get(id);
    if (!row)
      return {
        date: null,
        issues: [`Missing maturity prerequisite ${id}`],
        constraints: ["prerequisite"],
      };
    visiting.add(id);
    const completed = row.values.status === "completed",
      timing = completions.get(id);
    let date = completed
      ? typeof row.values.endDate === "string"
        ? row.values.endDate
        : null
      : !["deferred", "blocked", "cancelled"].includes(
            String(row.values.status),
          ) && timing?.feasible
        ? timing.end
        : null;
    const issues: string[] = [],
      constraints: string[] = [];
    if (!date) {
      issues.push(
        completed
          ? `${row.values.title}: actual completion date is missing`
          : `${row.values.title}: ${basis === "planned" ? "no planned completion date" : "no feasible completion in this scenario"}`,
      );
      constraints.push(
        ...(timing?.constraints.map((c) => c.type) ?? ["selection"]),
      );
    }
    for (const prerequisite of [
      ...((row.values.maturityPrerequisiteIds as string[]) ?? []),
    ].sort()) {
      const p = recognition(prerequisite);
      if (!p.date) {
        date = null;
        issues.push(
          `Maturity prerequisite ${byId.get(prerequisite)?.values.title ?? prerequisite}: ${p.issues.join("; ")}`,
        );
        constraints.push("prerequisite", ...p.constraints);
      } else if (date && p.date > date) date = p.date;
    }
    visiting.delete(id);
    const result = {
      date,
      issues: [...new Set(issues)],
      constraints: [...new Set(constraints)],
    };
    memo.set(id, result);
    return result;
  }
  const projections: CapabilityProjection[] = capabilities
    .filter((c) => c.applicable)
    .map((cap) => {
      const linked = improvements.filter((r) =>
        ((r.values.capabilityIds as string[]) ?? []).includes(cap.id),
      );
      const mapped = linked.filter((r) => {
        const level = expectedCapabilityOutcome(r, cap.id)?.expectedMaturity;
        return (
          Number.isInteger(level) &&
          Number(level) >= 1 &&
          Number(level) <= MAX_LEVEL
        );
      });
      const outcomes = mapped.map((r) => {
        const p = recognition(r.id);
        const outcome = expectedCapabilityOutcome(r, cap.id)!;
        return {
          improvementId: r.id,
          title: String(r.values.title),
          level: Number(outcome.expectedMaturity),
          rationale: outcome.rationale,
          ...p,
          unverified:
            r.values.status === "completed" &&
            (cap.currentLevel === null ||
              Number(outcome.expectedMaturity) > cap.currentLevel),
        };
      });
      const at = (end: string) =>
        cap.currentLevel === null
          ? null
          : Math.max(
              cap.currentLevel,
              ...outcomes
                .filter((o) => o.date && o.date <= end)
                .map((o) => o.level),
            );
      const information: string[] = [];
      if (cap.currentLevel === null)
        information.push(
          "Current assessed maturity is unavailable; no baseline is invented.",
        );
      if (!mapped.length)
        information.push(
          "No explicit maturity mappings; unchanged baseline is not a forecast of no advancement.",
        );
      if (linked.length > mapped.length)
        information.push(
          `${linked.length - mapped.length} initiatives have no expected maturity. This may be intentional or incomplete planning information.`,
        );
      if (outcomes.some((o) => !o.date))
        information.push(
          "Some mapped outcomes have outstanding scheduling or maturity prerequisites.",
        );
      if (outcomes.some((o) => o.unverified))
        information.push(
          "Completed initiative outcomes remain unverified against the current assessment.",
        );
      const targetDate =
        cap.targetLevel === null || cap.currentLevel === null
          ? null
          : cap.currentLevel >= cap.targetLevel
            ? null
            : (outcomes
                .filter((o) => o.date && o.level >= cap.targetLevel!)
                .map((o) => o.date!)
                .sort()[0] ?? null);
      return {
        id: cap.id,
        code: cap.code,
        name: cap.name,
        actual: cap.currentLevel,
        target: cap.targetLevel,
        years: periods.map((p) => {
          const projected = at(p.end);
          return {
            ...p,
            projected,
            gap:
              projected === null || cap.targetLevel === null
                ? null
                : Math.max(0, cap.targetLevel - projected),
            exceedsTarget:
              projected !== null &&
              cap.targetLevel !== null &&
              projected > cap.targetLevel,
          };
        }),
        targetDate,
        outcomes,
        unmapped: linked.length - mapped.length,
        information,
      };
    });
  // Reuse the authoritative unweighted assessed-capability mean. Unknown baselines
  // are excluded; baseline-only values remain included and counted explicitly.
  const program = periods.map((period, index) => {
    const assessed = projections
      .map((p) => p.years[index].projected)
      .filter((n): n is number => n !== null);
    return {
      ...period,
      projected: mean(assessed),
      targetGapClosed: projections.reduce(
        (sum, p) =>
          sum +
          (p.actual === null || p.target === null
            ? 0
            : Math.max(0, p.target - p.actual) - (p.years[index].gap ?? 0)),
        0,
      ),
      remainingTargetGap: projections.reduce(
        (sum, p) => sum + (p.years[index].gap ?? 0),
        0,
      ),
      assessed: assessed.length,
      unassessed: projections.length - assessed.length,
      baselineOnly: projections.filter(
        (p) =>
          p.actual !== null &&
          !p.outcomes.some((o) => o.date && o.date <= period.end),
      ).length,
      atTarget: projections.filter(
        (p) =>
          p.target !== null &&
          p.years[index].projected !== null &&
          p.years[index].projected! >= p.target,
      ).length,
      aboveTarget: projections.filter((p) => p.years[index].exceedsTarget)
        .length,
      insufficient: projections.filter(
        (p) =>
          !p.outcomes.length ||
          p.actual === null ||
          p.outcomes.some((o) => !o.date),
      ).length,
    };
  });
  return {
    version: 1 as const,
    basis,
    assessedCurrent: mean(
      projections.map((c) => c.actual).filter((n): n is number => n !== null),
    ),
    capabilities: projections,
    program,
  };
}
export type MaturityProjection = ReturnType<typeof maturityProjection>;

/** Historical objective timing uses saved output or the recorded source dates. */
export function capturedInitiativeTiming(data: SnapshotDataset | null) {
  if (data?.roadmapResults)
    return Object.entries(data.roadmapResults.items).map(
      ([id, { start, end, basis }]) => ({ id, start, end, basis }),
    );
  const recorded = new Map(data?.plannedDates?.map((d) => [d.id, d.end]));
  return (data?.planning?.rows ?? [])
    .filter((r) => r.kind === "initiative")
    .map((r) => ({
      id: r.id,
      start: typeof r.values.startDate === "string" ? r.values.startDate : null,
      end: recorded.has(r.id)
        ? recorded.get(r.id)!
        : typeof r.values.endDate === "string"
          ? r.values.endDate
          : null,
      basis: "Captured",
    }));
}
