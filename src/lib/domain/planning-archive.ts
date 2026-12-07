import type { WorkforceData } from "./workforce";
import type { FinanceData } from "./finance";
import { validatePlanningBoundary } from "./planning-boundary";
import {
  readScenarioAssumptions,
  scenarioHorizon,
} from "./scenario-assumptions";

/** Validate only the supplied restored/captured records; never consult live sources. */
export function validatePlanningArchive(
  workforce: WorkforceData | null,
  finance: Pick<FinanceData, "rows"> | null,
): string | null {
  const configured = workforce?.configuration?.defaultPlanningBoundary;
  if (configured) {
    const error = validatePlanningBoundary(workforce!, configured);
    if (error) return `Default planning boundary: ${error}`;
  }
  for (const scenario of finance?.rows.filter((r) => r.kind === "scenario") ??
    []) {
    let assumptions;
    try {
      assumptions = readScenarioAssumptions(scenario.values.assumptions);
    } catch {
      return "Invalid scenario assumptions";
    }
    if (assumptions.planningBoundary) {
      if (!workforce)
        return "Scenario planning boundary requires its captured workforce";
      const error = validatePlanningBoundary(
        workforce,
        assumptions.planningBoundary,
      );
      if (error) return `Scenario planning boundary: ${error}`;
    }
  }
  for (const row of finance?.rows ?? []) {
    if (row.kind !== "target" && row.kind !== "budget") continue;
    const scenario = finance!.rows.find(
      (s) => s.kind === "scenario" && s.id === row.values.scenarioId,
    );
    if (
      !scenario ||
      Number(row.values.year) < Number(scenario.values.startYear) ||
      Number(row.values.year) >=
        Number(scenario.values.startYear) + scenarioHorizon(scenario.values)
    )
      return "Annual target/budget is outside its planning horizon";
  }
  return null;
}
