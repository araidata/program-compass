import type { ResolvedCostLine } from "./finance";
import {
  afterCoverage,
  coverageEndDate,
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
  // The following year of the same agreement, so a shared boundary month is paid once.
  const nextOf = (c: RenewalsData["cycles"][number]) =>
    data.cycles
      .filter(
        (n) =>
          n.obligationId === c.obligationId &&
          n.id !== c.id &&
          n.serviceStart > c.serviceStart,
      )
      .sort((a, b) => a.serviceStart.localeCompare(b.serviceStart))[0];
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
        { start: c.serviceStart, end: coverageEndDate(c, nextOf(c)) },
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
      endDate: coverageEndDate(c, nextOf(c)),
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
  // Continue the last annual estimate after recorded coverage. Captures without
  // recurrence metadata retain their original calculation semantics.
  for (const o of data.obligations) {
    const latest = data.cycles
      .filter((c) => c.obligationId === o.id)
      .sort((a, b) => b.serviceEnd.localeCompare(a.serviceEnd))[0];
    if (!latest) continue;
    const retired =
      o.retiredOn ||
      (["RETIRED", "DECOMMISSION", "NON_RENEWAL_PLANNED", "REPLACE"].includes(
        latest.renewalStatus,
      )
        ? latest.serviceStart
        : null);
    if (!retired && latest.contractTermYears === undefined) continue;
    const start = retired ?? afterCoverage(latest);
    for (const line of result) {
      if (
        o.technologyId &&
        line.technologyId === o.technologyId &&
        !line.renewalBasis &&
        o.coverage !== "additional" &&
        (line.component === o.coverage ||
          (o.coverage === "resource-recurring" &&
            [
              "resource-license",
              "resource-operating",
              "resource-recurring",
            ].includes(line.component)))
      )
        line.excludedPeriods = [
          ...(line.excludedPeriods ?? []),
          { start, end: "9999-12-31" },
        ];
    }
    if (retired) continue;
    const source = result.find(
      (line) => line.renewalBasis?.cycleId === latest.id,
    )!;
    result.push({
      ...source,
      identity: `obligation:${o.id}:projection`,
      startDate: start,
      endDate: null,
      amount: source.amount,
      derived: true,
      source: `Annual continuation estimate from renewal ${latest.id}; not a confirmed payment`,
      renewalBasis: {
        ...source.renewalBasis!,
        basis: "continuation estimate",
        periodStart: start,
        periodEnd: "9999-12-31",
      },
    });
  }
  return result;
}
