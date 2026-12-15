import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";
import { audit, loadBudgets } from "./budgets";
import {
  inPlanYear,
  movable,
  toCents,
  type BudgetSpend,
  type BudgetTransfer,
  type Category,
  type SpendInput,
  type SpendingData,
  type SpendStatus,
  type TransferInput,
} from "@/lib/domain/budget-spending";
import type { SavingsAllocation } from "@/lib/domain/renewal-savings";

const day = (d: Date) => d.toISOString().slice(0, 10);
const date = (s: string) => new Date(`${s}T00:00:00Z`);

/** Renewal savings assigned to Annual Budget categories, with each plan's fiscal year. */
export async function loadSavings(
  tx: Prisma.TransactionClient = db(),
): Promise<(SavingsAllocation & { fiscalYear: number })[]> {
  const rows = await tx.renewalSavingsAllocation.findMany({
    orderBy: [{ movedOn: "desc" }, { createdAt: "desc" }],
    include: { plan: { select: { periodEnd: true } } },
  });
  return rows.map(
    ({ createdAt, updatedAt, movedOn, amount, plan, sources, ...a }) => {
      void createdAt;
      return {
        ...a,
        toWorksheet: a.toWorksheet as Category,
        amount: amount.toFixed(2),
        movedOn: day(movedOn),
        sources: sources as SavingsAllocation["sources"],
        revision: updatedAt.toISOString(),
        fiscalYear: plan.periodEnd.getUTCFullYear(),
      };
    },
  );
}

export async function loadSpending(
  tx: Prisma.TransactionClient = db(),
): Promise<SpendingData> {
  const [spends, transfers, savings] = await Promise.all([
    tx.annualBudgetSpend.findMany({
      orderBy: [{ spentOn: "desc" }, { createdAt: "desc" }],
    }),
    tx.annualBudgetTransfer.findMany({
      orderBy: [{ movedOn: "desc" }, { createdAt: "desc" }],
    }),
    loadSavings(tx),
  ]);
  return {
    savings,
    spends: spends.map(
      ({ createdAt, updatedAt, spentOn, amount, ...s }): BudgetSpend => {
        void createdAt;
        return {
          ...s,
          worksheet: s.worksheet as Category,
          status: s.status as SpendStatus,
          spentOn: day(spentOn),
          amount: amount.toFixed(2),
          revision: updatedAt.toISOString(),
        };
      },
    ),
    transfers: transfers.map(
      ({ createdAt, updatedAt, movedOn, amount, ...t }): BudgetTransfer => {
        void createdAt;
        return {
          ...t,
          fromWorksheet: t.fromWorksheet as Category,
          toWorksheet: t.toWorksheet as Category,
          movedOn: day(movedOn),
          amount: amount.toFixed(2),
          revision: updatedAt.toISOString(),
        };
      },
    ),
  };
}

/** Budget writes share one lock, so a move is checked against settled totals. */
async function locked<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    return work(tx);
  });
}
async function planFor(
  tx: Prisma.TransactionClient,
  planId: string,
  on: string,
) {
  const plan = await tx.annualBudgetPlan.findUnique({ where: { id: planId } });
  if (!plan) throw new HttpError(404, "Budget year not found");
  const period = {
    periodStart: day(plan.periodStart),
    periodEnd: day(plan.periodEnd),
  };
  if (!inPlanYear(period, on))
    throw new HttpError(
      422,
      `The date must fall in ${plan.label} (${period.periodStart} to ${period.periodEnd})`,
    );
  return plan;
}
function current<T extends { updatedAt: Date }>(
  row: T | null,
  revision: string | undefined,
  what: string,
) {
  if (!row) throw new HttpError(404, `${what} not found`);
  if (revision && row.updatedAt.toISOString() !== revision)
    throw new HttpError(409, `${what} changed; reload before saving`);
  return row;
}

export async function saveSpend(
  actorId: string | null,
  values: SpendInput,
  id?: string,
  revision?: string,
) {
  return locked(async (tx) => {
    await planFor(tx, values.planId, values.spentOn);
    if (values.lineId) {
      const line = await tx.annualBudgetLine.findUnique({
        where: { id: values.lineId },
        select: { planId: true, worksheet: true },
      });
      if (
        !line ||
        line.planId !== values.planId ||
        line.worksheet !== values.worksheet
      )
        throw new HttpError(
          422,
          "The planned item must belong to this year and category",
        );
    }
    const data = {
      ...values,
      spentOn: date(values.spentOn),
      amount: new Prisma.Decimal(values.amount),
    };
    if (id) {
      const before = current(
        await tx.annualBudgetSpend.findUnique({ where: { id } }),
        revision,
        "Expenditure",
      );
      const after = await tx.annualBudgetSpend.update({ where: { id }, data });
      await audit(
        tx,
        actorId,
        "annualBudgetSpend",
        id,
        "update",
        before,
        after,
      );
      return id;
    }
    const after = await tx.annualBudgetSpend.create({ data });
    await audit(
      tx,
      actorId,
      "annualBudgetSpend",
      after.id,
      "create",
      null,
      after,
    );
    return after.id;
  });
}

export async function deleteSpend(
  actorId: string | null,
  id: string,
  revision: string,
) {
  return locked(async (tx) => {
    const before = current(
      await tx.annualBudgetSpend.findUnique({ where: { id } }),
      revision,
      "Expenditure",
    );
    await tx.annualBudgetSpend.delete({ where: { id } });
    await audit(tx, actorId, "annualBudgetSpend", id, "delete", before, null);
  });
}

export async function saveTransfer(
  actorId: string | null,
  values: TransferInput,
  id?: string,
  revision?: string,
) {
  return locked(async (tx) => {
    const plan = await planFor(tx, values.planId, values.movedOn);
    const before = id
      ? current(
          await tx.annualBudgetTransfer.findUnique({ where: { id } }),
          revision,
          "Fund move",
        )
      : null;
    const [budgets, spending] = await Promise.all([
      loadBudgets(tx),
      loadSpending(tx),
    ]);
    const free = movable(
      values.planId,
      budgets.lines,
      spending,
      values.fromWorksheet,
      id,
    );
    if (toCents(values.amount) > free)
      throw new HttpError(
        422,
        `Only ${(free / 100).toLocaleString("en-US", { style: "currency", currency: plan.currency })} is available to move from ${values.fromWorksheet}`,
      );
    const data = {
      ...values,
      movedOn: date(values.movedOn),
      amount: new Prisma.Decimal(values.amount),
    };
    if (id) {
      const after = await tx.annualBudgetTransfer.update({
        where: { id },
        data,
      });
      await audit(
        tx,
        actorId,
        "annualBudgetTransfer",
        id,
        "update",
        before,
        after,
      );
      return id;
    }
    const after = await tx.annualBudgetTransfer.create({ data });
    await audit(
      tx,
      actorId,
      "annualBudgetTransfer",
      after.id,
      "create",
      null,
      after,
    );
    return after.id;
  });
}

/** Removing a move returns its funding; the receiving category may then show as over. */
export async function deleteTransfer(
  actorId: string | null,
  id: string,
  revision: string,
) {
  return locked(async (tx) => {
    const before = current(
      await tx.annualBudgetTransfer.findUnique({ where: { id } }),
      revision,
      "Fund move",
    );
    await tx.annualBudgetTransfer.delete({ where: { id } });
    await audit(
      tx,
      actorId,
      "annualBudgetTransfer",
      id,
      "delete",
      before,
      null,
    );
  });
}
