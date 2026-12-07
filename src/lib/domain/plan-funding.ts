import type { BudgetsData } from "./budgets";

/**
 * How a plan's new non-personnel spending is covered by Annual Budget, without any
 * selection. Annual Budget is the source for new fiscal-year expenditure only:
 * renewals (Maintenance), personnel (Workforce) and existing technology are never
 * matched, so no expense is counted twice. Each figure uses the best available
 * amount: approved, then submitted request, then source estimate, then draft request.
 */
export type CoverageStatus =
  "Approved" | "Submitted" | "Draft" | "Not yet requested";

export type CoverageSource = {
  identity: string;
  expenditureId: string;
  component: string;
  currency: string;
  amount: string | null;
};

export type Coverage = {
  status: CoverageStatus;
  /** Replacement amount, or null to keep the source estimate. */
  amount: string | null;
  note: string | null;
};

const rank: Record<string, number> = { Approved: 0, Submitted: 1, Draft: 2 };
const covers = (request: string, source: string) =>
  request === source ||
  (request === "resource-recurring" &&
    ["resource-license", "resource-operating"].includes(source));

export function fundingCoverage(
  budgets: BudgetsData | undefined,
  periodStart: string,
  periodEnd: string,
  sources: CoverageSource[],
) {
  const result = new Map<string, Coverage>();
  const notices: string[] = [];
  const plans = (budgets?.plans ?? [])
    .filter((p) => p.periodStart === periodStart && p.periodEnd === periodEnd)
    .sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3));
  const plan = plans[0];
  if (plans.length > 1)
    notices.push(
      `Several Annual Budget plans cover ${periodStart} to ${periodEnd}; ${plan.label} (${plan.status}) is used.`,
    );
  const lines = plan
    ? budgets!.lines.filter(
        (l) =>
          l.planId === plan.id &&
          !l.additionalExpense &&
          !l.obligationId &&
          (l.technologyId || l.initiativeId),
      )
    : [];
  for (const s of sources)
    result.set(s.identity, {
      status: "Not yet requested",
      amount: null,
      note: null,
    });
  for (const line of lines) {
    const matched = sources.filter(
      (s) =>
        s.expenditureId === line.expenditureId &&
        covers(line.component, s.component),
    );
    if (!matched.length) {
      if (sources.some((s) => s.expenditureId === line.expenditureId))
        notices.push(
          `${line.title}: the Annual Budget request is split differently from the source estimate, so the estimate is used.`,
        );
      continue;
    }
    const approvedAmount = line.revisedApproved ?? line.approved;
    const status: CoverageStatus =
      plan.status === "Approved" && approvedAmount !== null
        ? "Approved"
        : plan.status === "Draft"
          ? "Draft"
          : "Submitted";
    const estimateUnknown = matched.some((s) => s.amount === null);
    let amount =
      status === "Approved"
        ? approvedAmount
        : status === "Submitted"
          ? line.requested
          : estimateUnknown
            ? line.requested
            : null;
    if (amount !== null && matched.some((s) => s.currency !== plan.currency)) {
      notices.push(
        `${line.title}: Annual Budget currency ${plan.currency} differs from the estimate, so the estimate is used.`,
      );
      amount = null;
    }
    const note = `Annual Budget · ${plan.label} · ${status.toLowerCase()}`;
    // One request covering split estimates replaces their sum once.
    matched.forEach((s, n) =>
      result.set(s.identity, {
        status,
        amount: amount === null ? null : n === 0 ? amount : "0.00",
        note,
      }),
    );
  }
  return { result, notices };
}
