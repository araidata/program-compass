import type { BudgetsData } from "./budgets";
import type { Scenario } from "./finance";
import type { ScenarioAssumptions } from "./scenario-assumptions";

/** Move the scenario perspective and suppress covered source expense in its
 * original period. Annual Budget rows/releases are never modified. */
export function scenarioBudgetPeriod(
  data: BudgetsData,
  scenario: Scenario,
  assumptions: ScenarioAssumptions,
  year: number,
): BudgetsData {
  const plans = new Map<string, BudgetsData["plans"][number]>();
  const lines: BudgetsData["lines"] = [];
  for (const line of data.lines.filter((l) =>
    assumptions.budgetIds.includes(l.id),
  )) {
    const plan = data.plans.find((p) => p.id === line.planId)!;
    const originalYear = Number(plan.periodStart.slice(0, 4));
    if (Number(plan.periodStart.slice(5, 7)) !== scenario.fiscalStartMonth)
      continue;
    const effectiveYear = assumptions.budgetYears[line.id] ?? originalYear;
    if (
      effectiveYear < scenario.startYear ||
      effectiveYear > scenario.startYear + 4
    )
      continue;
    if (effectiveYear !== year && originalYear !== year) continue;
    const id = `${plan.id}:${year}`;
    plans.set(id, {
      ...plan,
      id,
      periodStart: `${year}-${String(scenario.fiscalStartMonth).padStart(2, "0")}-01`,
      periodEnd: new Date(Date.UTC(year + 1, scenario.fiscalStartMonth - 1, 0))
        .toISOString()
        .slice(0, 10),
      label: `${plan.label}${effectiveYear === originalYear ? "" : ` · scenario FY ${effectiveYear}`}`,
    });
    lines.push({
      ...line,
      planId: id,
      ...(effectiveYear !== year
        ? { requested: "0.00", approved: "0.00", revisedApproved: "0.00" }
        : {}),
    });
  }
  return { ...data, plans: [...plans.values()], lines };
}
