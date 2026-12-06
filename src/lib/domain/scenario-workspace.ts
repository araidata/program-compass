import { Prisma } from "../../generated/prisma/browser";
import {
  costLines,
  resourceIdentity,
  type FinanceData,
  type FinanceRow,
  type Scenario,
} from "./finance";
import type { PlanningData } from "./planning";
import type { WorkforceData } from "./workforce";
import { readScenarioAssumptions } from "./scenario-assumptions";

export const startingPoints = [
  "Current Staffing and Funding",
  "All Planned Investments",
  "Approved Investments",
  "Duplicate Existing Scenario",
  "Custom Selection",
] as const;
export function startingSelections(
  start: (typeof startingPoints)[number],
  data: FinanceData,
  planning: PlanningData,
  workforce: WorkforceData,
  scenario: Scenario,
) {
  const all = start === "All Planned Investments";
  const approved = start === "Approved Investments";
  const lines = costLines(data, planning, workforce, scenario);
  const items = [
    ...planning.rows
      .filter((r) => r.kind === "initiative" || r.kind === "technology")
      .map((r) => ({
        title: String(r.values.title),
        initiativeId: r.kind === "initiative" ? r.id : null,
        technologyId: r.kind === "technology" ? r.id : null,
        positionId: null,
        included:
          r.values.status !== "cancelled" &&
          r.values.state !== "retired" &&
          (lines.some(
            (l) => resourceIdentity(l) === `${r.kind}:${r.id}` && l.baseline,
          ) ||
            all ||
            (approved &&
              r.kind === "initiative" &&
              r.values.investmentState === "approved")),
      })),
    ...workforce.positions.map((p) => ({
      title: p.title,
      initiativeId: null,
      technologyId: null,
      positionId: p.id,
      included:
        ["filled", "vacant", "approved_future", "eliminated"].includes(
          p.status,
        ) ||
        (all && p.status === "proposed"),
    })),
  ].map((i) => ({
    ...i,
    startDate: null,
    endDate: null,
    source: start,
    deferral: "",
  }));
  // Approval is evidence for an expense perspective, never evidence of funded cash.
  const budgetIds =
    data.annualBudgets?.lines
      .filter(
        (l) => all || (approved && (l.revisedApproved ?? l.approved) !== null),
      )
      .map((l) => l.id) ?? [];
  return {
    items,
    assumptions: JSON.stringify({
      perspective: approved ? "approved" : "requested",
      budgetIds,
      excludedRenewalIds: [],
    }),
  };
}

/** Scenario inputs for Phase 7. Dates are financial assumptions, not validated schedules. */
export function scenarioInputs(data: FinanceData, scenario: FinanceRow) {
  return {
    scenarioId: scenario.id,
    scenario: { ...scenario.values },
    assumptions: readScenarioAssumptions(scenario.values.assumptions),
    items: data.rows
      .filter((r) => r.kind === "item" && r.values.scenarioId === scenario.id)
      .map((r) => ({ ...r.values })),
    budgets: data.rows
      .filter((r) => r.kind === "budget" && r.values.scenarioId === scenario.id)
      .map((r) => ({ ...r.values })),
  };
}
export function sumMoney(values: (string | null)[]) {
  return values
    .reduce((sum, v) => sum.plus(v ?? 0), new Prisma.Decimal(0))
    .toFixed(2);
}
