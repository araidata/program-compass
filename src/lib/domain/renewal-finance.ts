import type { ResolvedCostLine } from "./finance";
import {
  renewalAmount,
  validateRenewalCoverage,
  type RenewalsData,
} from "./renewals";
/** Resolve observations before annual aggregation. Existing annualCost owns Decimal/monthly rounding. */
export function reconcileRenewals(
  lines: ResolvedCostLine[],
  data: RenewalsData,
): ResolvedCostLine[] {
  validateRenewalCoverage(data);
  const result = lines.map((l) => ({ ...l }));
  for (const c of data.cycles) {
    const o = data.obligations.find((o) => o.id === c.obligationId)!;
    const resolved = data.resolved?.[c.id] ?? renewalAmount(c, data.asOf);
    const covers = (l: ResolvedCostLine) =>
      o.technologyId !== null &&
      l.technologyId === o.technologyId &&
      o.coverage !== "additional" &&
      (o.coverage === l.component ||
        (o.coverage === "resource-recurring" &&
          [
            "resource-license",
            "resource-operating",
            "resource-recurring",
          ].includes(l.component)));
    for (const l of result.filter(covers)) {
      // Partial children cannot replace an aggregate without an explicitly priced residual.
      l.excludedPeriods = [
        ...(l.excludedPeriods ?? []),
        { start: c.serviceStart, end: c.serviceEnd },
      ];
    }
    if (
      o.coverage !== "additional" &&
      o.coverage !== "resource-recurring" &&
      result.some(
        (l) =>
          l.technologyId === o.technologyId &&
          l.component === "resource-recurring",
      )
    )
      throw new Error(
        "Split renewal cannot replace an aggregate technology estimate",
      );
    result.push({
      identity: `obligation:${o.id}:cycle:${c.id}`,
      technologyId: o.technologyId,
      initiativeId: null,
      positionId: null,
      capabilityId: null,
      title: c.productOrService,
      component: "additional",
      category: o.coverage === "resource-license" ? "licensing" : "operating",
      frequency: "annual",
      amount: resolved.amount,
      currency: o.currency,
      startDate: c.serviceStart,
      endDate: c.serviceEnd,
      escalationPercent: 0,
      baseline: true,
      saving: false,
      active: true,
      derived: false,
      source: `Renewal ${c.id} revision ${c.revision}; obligation ${o.id}; ${resolved.basis}; ${c.periodLabel} (${c.periodStart}–${c.periodEnd}); replaces ${o.technologyId && o.coverage !== "additional" ? `technology:${o.technologyId}:${o.coverage}` : "no portfolio estimate (distinct expense)"}`,
      renewalBasis: {
        obligationId: o.id,
        cycleId: c.id,
        revision: c.revision,
        basis: resolved.basis,
        coverage: o.coverage,
        periodStart: c.periodStart,
        periodEnd: c.periodEnd,
      },
    });
  }
  return result;
}
