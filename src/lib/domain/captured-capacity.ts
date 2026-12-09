import type { SnapshotDataset } from "../server/capture";
import { capacityDataInScope } from "./context";
import {
  capacityReport,
  constraintStatus,
  type CapacityData,
  type Constraint,
} from "./capacity";
import type { PlanningData, PlanningRow } from "./planning";
import type { WorkforceData } from "./workforce";

export function captureCapacityResults(
  data: CapacityData,
  planning: PlanningData,
  workforce: WorkforceData,
  year: number,
) {
  const responsibilities = planning.rows.filter(
    (r) => r.kind === "responsibility",
  );
  const active = responsibilities.filter((r) => r.values.active);
  function result(
    scope: string | null,
    rows: PlanningRow[],
    selectedYear: number,
    selection?: string,
  ) {
    const initial = capacityDataInScope(data, planning, scope, rows);
    const scoped = selection
      ? {
          ...initial,
          rows: initial.rows.filter(
            (r) =>
              r.kind === "skill" || r.values.responsibilityId === selection,
          ),
        }
      : initial;
    return {
      report: capacityReport(scoped, workforce, selectedYear),
      coverage: Object.fromEntries(
        scoped.rows
          .filter((r) => r.kind === "constraint")
          .map(
            (r) =>
              [
                r.id,
                constraintStatus(
                  r.values as Constraint,
                  data,
                  workforce,
                  `${selectedYear}-12-31`,
                ),
              ] as const,
          ),
      ),
    };
  }
  const years = [
    ...new Set([
      year,
      ...data.rows
        .filter(
          (r) => r.kind === "activity" && typeof r.values.year === "number",
        )
        .map((r) => Number(r.values.year)),
    ]),
  ];
  const entries = years.map((selectedYear) => ({
    year: selectedYear,
    scopes: [null, ...workforce.pillars.map((p) => p.key)].map((scope) => ({
      scope,
      workspace: result(scope, responsibilities, selectedYear),
      report: result(scope, active, selectedYear),
      responsibilities: Object.fromEntries(
        responsibilities.map((r) => [
          r.id,
          result(scope, responsibilities, selectedYear, r.id),
        ]),
      ),
    })),
  }));
  return { ...entries[0], years: entries };
}

/** Match only the recorded year, scope and unfiltered population. */
export function capturedCapacityResult(
  data: SnapshotDataset | null,
  year: number,
  scope: string | null,
  view: "report" | "workspace",
  selection?: string | null,
) {
  const saved = data?.capacityResults;
  const entry =
    saved?.years?.find((e) => e.year === year) ??
    (saved?.year === year ? saved : null);
  const group = entry?.scopes.find((s) => s.scope === scope);
  return selection
    ? (group?.responsibilities?.[selection] ?? null)
    : (group?.[view] ?? null);
}
