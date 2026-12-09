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
  function result(scope: string | null, rows: PlanningRow[]) {
    const scoped = capacityDataInScope(data, planning, scope, rows);
    return {
      report: capacityReport(scoped, workforce, year),
      coverage: Object.fromEntries(
        scoped.rows
          .filter((r) => r.kind === "constraint")
          .map(
            (r) =>
              [
                r.id,
                constraintStatus(
                  r.values as Constraint,
                  scoped,
                  workforce,
                  `${year}-12-31`,
                ),
              ] as const,
          ),
      ),
    };
  }
  return {
    year,
    scopes: [null, ...workforce.pillars.map((p) => p.key)].map((scope) => ({
      scope,
      workspace: result(scope, responsibilities),
      report: result(scope, active),
    })),
  };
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
  if (!saved || saved.year !== year || selection) return null;
  return saved.scopes.find((s) => s.scope === scope)?.[view] ?? null;
}
