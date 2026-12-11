import type { FinanceData, FinanceRow } from "@/lib/domain/finance";
import type { PlanningData } from "@/lib/domain/planning";
import type { WorkforceData } from "@/lib/domain/workforce";
import { evaluateScenario } from "@/lib/domain/scenario-outcome";

export type WorkerBase = {
  /** Finance records without any scenario's own decisions. */
  data: FinanceData;
  planning: PlanningData;
  workforce: WorkforceData;
  today: string;
};
export type WorkerRequest =
  { base: WorkerBase } | { job: number; rows: FinanceRow[] };

export function calculate(source: WorkerBase, rows: FinanceRow[]) {
  return evaluateScenario(
    { ...source.data, rows: [...source.data.rows, ...rows] },
    source.planning,
    source.workforce,
    rows.find((r) => r.kind === "scenario")!,
    source.today,
  );
}
