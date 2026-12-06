import type {
  BudgetAccount,
  BudgetAnnualFinancial,
  SavingsRecord,
} from "@/types/budget";

import { Prisma } from "../../generated/prisma/browser";

export type AccountRollup = {
  accountId: string;
  accountCode: string;
  accountName: string;
  priorApprovedCents: number;
  currentApprovedCents: number;
  proposedCents: number;
  approvedCents: number;
  dollarChangeCents: number;
  percentChange: number | null;
  comments: string;
};

export type BudgetTotals = {
  totalPriorApprovedCents: number;
  totalCurrentApprovedCents: number;
  totalProposedCents: number;
  totalApprovedCents: number;
  totalForecastCents: number;
  totalActualCents: number;
  totalIncreaseCents: number;
  totalDecreaseCents: number;
  grossNewInvestmentCents: number;
  grossSavingsCents: number;
  totalCostAvoidanceCents: number;
  netChangeCents: number;
};

export function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "n/a";
  }

  return `${value.toFixed(1)}%`;
}

export function effectiveAccountId(
  line: Pick<BudgetAnnualFinancial, "accountId" | "accountOverrideId">,
): string {
  return line.accountOverrideId ?? line.accountId;
}

export function dollarChange(fromCents: number, toCents: number): number {
  return toCents - fromCents;
}

export function percentageChange(
  fromCents: number,
  toCents: number,
): number | null {
  if (fromCents === 0) {
    return toCents === 0 ? 0 : null;
  }

  return ((toCents - fromCents) / Math.abs(fromCents)) * 100;
}

export function calculateAccountRollups(
  accounts: readonly BudgetAccount[],
  annuals: readonly BudgetAnnualFinancial[],
): AccountRollup[] {
  return accounts
    .map((account) => {
      const accountLines = annuals.filter(
        (line) => effectiveAccountId(line) === account.id && !line.isRetired,
      );
      const priorApprovedCents = sumBy(
        accountLines,
        (line) => line.priorApprovedAmountCents,
      );
      const currentApprovedCents = sumBy(
        accountLines,
        (line) => line.currentApprovedAmountCents,
      );
      const proposedCents = sumBy(
        accountLines,
        (line) => line.proposedAmountCents,
      );
      const approvedCents = sumBy(
        accountLines,
        (line) => line.approvedAmountCents,
      );

      return {
        accountId: account.id,
        accountCode: account.code,
        accountName: account.name,
        priorApprovedCents,
        currentApprovedCents,
        proposedCents,
        approvedCents,
        dollarChangeCents: dollarChange(currentApprovedCents, proposedCents),
        percentChange: percentageChange(currentApprovedCents, proposedCents),
        comments:
          accountLines.find((line) => line.comments.trim().length > 0)
            ?.comments ?? "",
      };
    })
    .filter(
      (rollup) =>
        (rollup.accountCode === "62093" &&
          accounts.some(
            (account) => account.id === rollup.accountId && account.active,
          )) ||
        rollup.priorApprovedCents !== 0 ||
        rollup.currentApprovedCents !== 0 ||
        rollup.proposedCents !== 0,
    )
    .sort((a, b) => a.accountCode.localeCompare(b.accountCode));
}

export function calculateBudgetTotals(
  annuals: readonly BudgetAnnualFinancial[],
  savingsRecords: readonly SavingsRecord[] = [],
): BudgetTotals {
  const activeLines = annuals.filter((line) => !line.isRetired);
  const totalCurrentApprovedCents = sumBy(
    activeLines,
    (line) => line.currentApprovedAmountCents,
  );
  const totalProposedCents = sumBy(
    activeLines,
    (line) => line.proposedAmountCents,
  );

  return {
    totalPriorApprovedCents: sumBy(
      activeLines,
      (line) => line.priorApprovedAmountCents,
    ),
    totalCurrentApprovedCents,
    totalProposedCents,
    totalApprovedCents: sumBy(activeLines, (line) => line.approvedAmountCents),
    totalForecastCents: sumBy(activeLines, (line) => line.forecastAmountCents),
    totalActualCents: sumBy(activeLines, (line) => line.actualAmountCents),
    totalIncreaseCents: sumBy(activeLines, (line) =>
      Math.max(0, line.proposedAmountCents - line.currentApprovedAmountCents),
    ),
    totalDecreaseCents: sumBy(activeLines, (line) =>
      Math.max(0, line.currentApprovedAmountCents - line.proposedAmountCents),
    ),
    grossNewInvestmentCents: sumBy(activeLines, (line) =>
      line.isNewRequest ? line.proposedAmountCents : 0,
    ),
    grossSavingsCents:
      sumBy(activeLines, (line) => line.savingsAmountCents) +
      sumBy(savingsRecords, (record) =>
        record.isBudgetReduction ? record.amountCents : 0,
      ),
    totalCostAvoidanceCents:
      sumBy(activeLines, (line) => line.costAvoidanceAmountCents) +
      sumBy(savingsRecords, (record) => record.costAvoidanceCents),
    netChangeCents: totalProposedCents - totalCurrentApprovedCents,
  };
}

function sumBy<T>(items: readonly T[], value: (item: T) => number): number {
  return items
    .reduce(
      (total, item) =>
        total.plus(Number.isFinite(value(item)) ? value(item) : 0),
      new Prisma.Decimal(0),
    )
    .toNumber();
}
