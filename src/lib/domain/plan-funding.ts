import type { BudgetsData } from "./budgets";
import { Prisma } from "../../generated/prisma/browser";

/**
 * How a plan's new non-personnel spending is covered by Annual Budget, without any
 * selection. Annual Budget is the source for new fiscal-year expenditure only:
 * renewals (Maintenance), personnel (Workforce) and existing technology are never
 * matched, so no expense is counted twice. Each figure uses the best available
 * amount: approved, then submitted request, then source estimate, then draft request.
 * A budget amount never hides a shortfall: when the estimate exceeds what is approved
 * or requested, the requirement stays at the estimate and the difference is a gap
 * (additional funding not yet requested).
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
  /** Part of the requirement this budget line covers (null when unknown). */
  covered: string | null;
  /** Requirement beyond what is covered: additional funding not yet requested. */
  gap: string | null;
  note: string | null;
};

const D = (v: string) => new Prisma.Decimal(v);
const money = (v: ReturnType<typeof D>) => v.toFixed(2);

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
  if (!plan)
    for (const other of budgets?.plans ?? [])
      if (other.periodStart <= periodEnd && other.periodEnd >= periodStart)
        notices.push(
          `${other.label} covers ${other.periodStart} to ${other.periodEnd}, not ${periodStart} to ${periodEnd}. Reconcile the fiscal periods before treating this budget as funding coverage; no approval or amount has been inferred.`,
        );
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
      covered: "0.00",
      gap: s.amount,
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
    let budgetAmount = status === "Approved" ? approvedAmount : line.requested;
    if (
      budgetAmount !== null &&
      matched.some((s) => s.currency !== plan.currency)
    ) {
      notices.push(
        `${line.title}: Annual Budget currency ${plan.currency} differs from the estimate, so the estimate is used.`,
      );
      budgetAmount = null;
    }
    const estimate = matched.some((s) => s.amount === null)
      ? null
      : matched.reduce((sum, s) => sum.plus(s.amount!), D("0"));
    // The requirement is never reduced by a budget figure; a draft request only
    // fills an unknown estimate.
    const requirement =
      estimate === null
        ? budgetAmount === null
          ? null
          : D(budgetAmount)
        : budgetAmount === null || status === "Draft"
          ? estimate
          : Prisma.Decimal.max(estimate, D(budgetAmount));
    const covered =
      budgetAmount === null
        ? D("0")
        : requirement === null
          ? null
          : Prisma.Decimal.min(D(budgetAmount), requirement);
    const gap =
      requirement === null || covered === null
        ? null
        : requirement.minus(covered);
    const replace =
      requirement !== null && (estimate === null || !requirement.eq(estimate));
    const others = matched
      .slice(1)
      .reduce((sum, s) => sum.plus(s.amount ?? 0), D("0"));
    const note = `Annual Budget · ${plan.label} · ${status.toLowerCase()}`;
    // One request covering split estimates replaces their sum once; its coverage and
    // any gap attach to the first estimate.
    matched.forEach((s, n) =>
      result.set(s.identity, {
        status,
        amount: !replace
          ? null
          : n > 0
            ? estimate === null
              ? "0.00"
              : s.amount
            : money(
                estimate === null ? requirement! : requirement!.minus(others),
              ),
        covered: n > 0 ? "0.00" : covered && money(covered),
        gap: n > 0 ? "0.00" : gap && money(gap),
        note,
      }),
    );
  }
  return { result, notices };
}
