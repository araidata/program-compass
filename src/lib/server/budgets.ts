import {
  loadFinancialDepartment,
  financialDepartmentForWrite,
} from "./financial-department";
import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { db, nativeTransaction } from "./db";
import { HttpError } from "./errors";
import {
  budgetLineInput,
  validateBudgetDataset,
  requestedAmount,
  type BudgetsData,
} from "@/lib/domain/budgets";
import { defaultMethodValues, methodValuesSchema } from "@/lib/domain/methods";

export async function loadBudgets(
  tx: Prisma.TransactionClient = db(),
): Promise<BudgetsData> {
  const [plans, accounts, lines, releases, financialDepartment] =
    await Promise.all([
      tx.annualBudgetPlan.findMany({ orderBy: { periodStart: "desc" } }),
      tx.annualBudgetAccount.findMany({ orderBy: { sortOrder: "asc" } }),
      tx.annualBudgetLine.findMany({
        include: { improvements: { select: { id: true } } },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      }),
      tx.annualBudgetRelease.findMany({
        select: { id: true, planId: true, status: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      }),
      loadFinancialDepartment(tx),
    ]);
  return {
    financialDepartment,
    releases: releases.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    })),
    policy: "annual-budget-v1-fixed-fiscal",
    plans: plans.map(
      ({ updatedAt, periodStart, periodEnd, createdAt, ...p }) => {
        void createdAt;
        return {
          ...p,
          revision: updatedAt.toISOString(),
          periodStart: periodStart.toISOString().slice(0, 10),
          periodEnd: periodEnd.toISOString().slice(0, 10),
        };
      },
    ),
    accounts,
    lines: lines.map(
      ({
        updatedAt,
        createdAt,
        improvements,
        requested,
        approved,
        revisedApproved,
        details,
        attribution,
        ...l
      }) => {
        void createdAt;
        return {
          ...l,
          worksheet: l.worksheet as BudgetsData["lines"][number]["worksheet"],
          component: l.component as BudgetsData["lines"][number]["component"],
          recurrence: l.recurrence as "One-Time" | "Recurring",
          revision: updatedAt.toISOString(),
          improvementIds: improvements.map((i) => i.id),
          requested: requested?.toFixed(2) ?? null,
          approved: approved?.toFixed(2) ?? null,
          revisedApproved: revisedApproved?.toFixed(2) ?? null,
          details: details as Record<string, unknown>,
          attribution: attribution as Record<string, unknown>,
        };
      },
    ),
  };
}
async function audit(
  tx: Prisma.TransactionClient,
  actorId: string | null,
  entityType: string,
  entityId: string,
  action: string,
  before: unknown,
  after: unknown,
) {
  await tx.changeEvent.create({
    data: {
      actorId,
      entityType,
      entityId,
      action,
      details: JSON.parse(JSON.stringify({ before, after })),
    },
  });
}
export async function createBudgetPlan(
  actorId: string | null,
  startYear: number,
) {
  if (!Number.isInteger(startYear) || startYear < 2000 || startYear > 2199)
    throw new HttpError(400, "Invalid fiscal start year");
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    const method = await tx.planningMethodVersion.findFirst({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const values = method
      ? methodValuesSchema.parse(method.values)
      : defaultMethodValues;
    const start = new Date(Date.UTC(startYear, values.fiscalStartMonth - 1, 1));
    const end = new Date(
      Date.UTC(startYear + 1, values.fiscalStartMonth - 1, 0),
    );
    if (await tx.annualBudgetPlan.findUnique({ where: { periodStart: start } }))
      throw new HttpError(
        409,
        "A budget already exists for this fiscal period",
      );
    const plan = await tx.annualBudgetPlan.create({
      data: {
        label: `FY${values.fiscalStartMonth === 1 ? startYear : startYear + 1}`,
        periodStart: start,
        periodEnd: end,
        currency: values.currency,
      },
    });
    await audit(tx, actorId, "annualBudgetPlan", plan.id, "create", null, plan);
    return plan.id;
  });
}
export async function saveBudgetLine(
  actorId: string | null,
  input: unknown,
  transaction?: Prisma.TransactionClient,
  createId?: string,
) {
  const body = budgetLineInput.parse(input);
  return nativeTransaction(
    transaction,
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
      const plan = await tx.annualBudgetPlan.findUnique({
        where: { id: body.planId },
      });
      if (!plan) throw new HttpError(404, "Annual budget not found");
      if (plan.status !== "Draft")
        throw new HttpError(
          409,
          "Submitted budgets are frozen. Reopen a draft revision first.",
        );
      const before = body.id
        ? await tx.annualBudgetLine.findUnique({
            where: { id: body.id },
            include: { improvements: true },
          })
        : null;
      if (body.id && !before) throw new HttpError(404, "Budget line not found");
      if (
        before &&
        (before.updatedAt.toISOString() !== body.revision ||
          before.planId !== body.planId)
      )
        throw new HttpError(
          409,
          "Record changed. Reload before saving; entered work is retained.",
        );
      const accounts = await tx.annualBudgetAccount.findMany({
        where: {
          id: {
            in: [
              body.accountId,
              ...(body.accountOverrideId ? [body.accountOverrideId] : []),
            ],
          },
          active: true,
        },
      });
      if (
        !accounts.some((a) => a.id === body.accountId) ||
        (body.accountOverrideId &&
          !accounts.some((a) => a.id === body.accountOverrideId))
      )
        throw new HttpError(400, "Invalid account");
      const technology = body.technologyId
        ? await tx.technology.findUnique({ where: { id: body.technologyId } })
        : null;
      if (
        body.technologyId &&
        (!technology ||
          (technology.state !== "proposed" &&
            before?.technologyId !== technology.id))
      )
        throw new HttpError(400, "Select a proposed Technology investment");
      if (technology && technology.currency !== plan.currency)
        throw new HttpError(
          400,
          "Technology currency must match the fiscal budget; no currency conversion is inferred",
        );
      if (
        body.technologyId &&
        body.component === "additional" &&
        !body.additionalExpense
      )
        throw new HttpError(
          400,
          "Mark a distinct incremental expense for additional Technology costs",
        );
      const initiative = body.initiativeId
        ? await tx.initiative.findUnique({ where: { id: body.initiativeId } })
        : null;
      if (
        body.initiativeId &&
        (!initiative ||
          !["resource-once", "resource-recurring"].includes(body.component))
      )
        throw new HttpError(
          400,
          "Select an Improvement and its one-time or recurring estimate",
        );
      if (initiative && initiative.currency !== plan.currency)
        throw new HttpError(
          400,
          "Improvement currency must match the fiscal budget; no currency conversion is inferred",
        );
      const obligation = body.obligationId
        ? await tx.renewalObligation.findUnique({
            where: { id: body.obligationId },
          })
        : null;
      if (
        body.obligationId &&
        (!obligation ||
          obligation.currency !== plan.currency ||
          obligation.coverage !== body.component)
      )
        throw new HttpError(
          400,
          "Obligation currency and component must match the request",
        );
      if (
        body.improvementIds.length !==
        (await tx.initiative.count({
          where: { id: { in: body.improvementIds } },
        }))
      )
        throw new HttpError(400, "Invalid improvement reference");
      if (body.departmentId !== (before?.departmentId ?? null))
        throw new HttpError(
          400,
          "Legacy operating-team references are read-only",
        );
      const financialDepartmentId = financialDepartmentForWrite(
        body.financialDepartmentId,
        await loadFinancialDepartment(tx),
      );
      const id = before?.id ?? createId ?? randomUUID();
      const expenditureId = body.additionalExpense
        ? `budget:${id}`
        : body.technologyId
          ? `technology:${body.technologyId}`
          : body.obligationId
            ? `obligation:${body.obligationId}`
            : body.initiativeId
              ? `initiative:${body.initiativeId}`
              : before &&
                  !before.technologyId &&
                  !before.obligationId &&
                  !before.initiativeId
                ? before.expenditureId
                : `budget:${id}`;
      const competing = await tx.annualBudgetLine.findMany({
        where: { planId: body.planId, expenditureId, id: { not: id } },
      });
      const technologyId = body.technologyId ?? obligation?.technologyId;
      if (
        !body.additionalExpense &&
        technologyId &&
        body.component !== "resource-once" &&
        body.component !== "additional"
      ) {
        const related = await tx.annualBudgetLine.findMany({
          where: {
            planId: body.planId,
            additionalExpense: false,
            id: { not: id },
            OR: [{ technologyId }, { obligation: { technologyId } }],
          },
          include: { obligation: true },
        });
        if (
          related.some(
            (line) =>
              Boolean(line.technologyId) !== Boolean(body.technologyId) &&
              line.component !== "resource-once" &&
              line.component !== "additional" &&
              (line.component === body.component ||
                line.component === "resource-recurring" ||
                body.component === "resource-recurring"),
          )
        )
          throw new HttpError(
            409,
            "This Technology expense is already represented by a renewal request. Reference one cost authority for the covered expense.",
          );
      }
      if (
        competing.some(
          (l) =>
            l.component === body.component ||
            (l.component === "resource-recurring" &&
              body.component !== "resource-once") ||
            (body.component === "resource-recurring" &&
              l.component !== "resource-once"),
        )
      )
        throw new HttpError(
          409,
          "This expenditure component is already requested in this fiscal year. Use a distinct expense for incremental costs.",
        );
      const { improvementIds } = body;
      const values = Object.fromEntries(
        Object.entries(body).filter(
          ([key]) => !["id", "revision", "improvementIds"].includes(key),
        ),
      ) as Omit<typeof body, "id" | "revision" | "improvementIds">;
      const overrides =
        body.technologyId || body.initiativeId
          ? await tx.financialCost.findMany({
              where: {
                active: true,
                technologyId: body.technologyId,
                initiativeId: body.initiativeId,
                component: {
                  in:
                    body.component === "resource-recurring"
                      ? [
                          "resource-license",
                          "resource-operating",
                          "resource-recurring",
                        ]
                      : [body.component],
                },
              },
            })
          : [];
      const data = {
        ...values,
        financialDepartmentId,
        requested: requestedAmount(
          body.worksheet,
          body.details,
          body.requested,
        ),
        expenditureId,
        details: body.details as Prisma.InputJsonObject,
        attribution: {
          source: technology
            ? "technology"
            : obligation
              ? "renewal-obligation"
              : initiative
                ? "initiative"
                : "standalone",
          sourceId: body.technologyId ?? body.obligationId ?? body.initiativeId,
          sourceRevision:
            technology?.updatedAt.toISOString() ??
            initiative?.updatedAt.toISOString() ??
            null,
          selectedProduct: technology?.selectedOption ?? null,
          estimateOverrides: overrides.map((c) => ({
            id: c.id,
            revision: c.updatedAt.toISOString(),
            component: c.component,
            amount: c.amount?.toFixed(2) ?? null,
            currency: c.currency,
          })),
          seededRevision:
            (before?.attribution as Record<string, unknown> | undefined)
              ?.seededRevision ??
            technology?.updatedAt.toISOString() ??
            null,
        } as Prisma.InputJsonObject,
        improvements: { set: improvementIds.map((id) => ({ id })) },
      };
      const after = before
        ? await tx.annualBudgetLine.update({
            where: { id },
            data: {
              ...data,
              updatedAt: new Date(
                Math.max(Date.now(), before.updatedAt.getTime() + 1),
              ),
            },
          })
        : await tx.annualBudgetLine.create({
            data: {
              ...data,
              id,
              improvements: { connect: improvementIds.map((id) => ({ id })) },
            },
          });
      await tx.annualBudgetPlan.update({
        where: { id: plan.id },
        data: {
          updatedAt: new Date(
            Math.max(Date.now(), plan.updatedAt.getTime() + 1),
          ),
        },
      });
      await audit(
        tx,
        actorId,
        "annualBudgetLine",
        id,
        before ? "update" : "create",
        before,
        after,
      );
      return id;
    },
    { timeout: 30000 },
  );
}
export async function deleteBudgetLine(
  actorId: string | null,
  id: string,
  revision: string,
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    const before = await tx.annualBudgetLine.findUnique({
      where: { id },
      include: { plan: true, improvements: true },
    });
    if (!before) throw new HttpError(404, "Budget line not found");
    if (
      before.updatedAt.toISOString() !== revision ||
      before.plan.status !== "Draft"
    )
      throw new HttpError(
        409,
        "Budget changed or frozen; reload before deleting",
      );
    await tx.annualBudgetLine.delete({ where: { id } });
    await tx.annualBudgetPlan.update({
      where: { id: before.planId },
      data: {
        updatedAt: new Date(
          Math.max(Date.now(), before.plan.updatedAt.getTime() + 1),
        ),
      },
    });
    await audit(tx, actorId, "annualBudgetLine", id, "delete", before, null);
  });
}
export async function releaseBudget(
  actorId: string | null,
  id: string,
  revision: string,
  status: "Submitted" | "Approved" | "Draft",
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    const plan = await tx.annualBudgetPlan.findUnique({ where: { id } });
    if (!plan) throw new HttpError(404, "Budget not found");
    if (plan.updatedAt.toISOString() !== revision)
      throw new HttpError(409, "Budget changed; reload");
    const snapshot = await loadBudgets(tx);
    const lines = snapshot.lines.filter((l) => l.planId === id);
    if (
      status !== "Draft" &&
      lines.some(
        (l) =>
          l.requested === null ||
          (status === "Approved" && (l.revisedApproved ?? l.approved) === null),
      )
    )
      throw new HttpError(
        400,
        "Complete requested amounts and applicable approvals before release",
      );
    await tx.annualBudgetRelease.create({
      data: {
        planId: id,
        status,
        payload: JSON.parse(
          JSON.stringify({ ...snapshot, releases: undefined }),
        ),
      },
    });
    await tx.annualBudgetPlan.update({
      where: { id },
      data: {
        status,
        updatedAt: new Date(Math.max(Date.now(), plan.updatedAt.getTime() + 1)),
      },
    });
    await audit(tx, actorId, "annualBudgetPlan", id, "release", plan, {
      status,
    });
  });
}

export async function loadBudgetRelease(id: string) {
  const release = await db().annualBudgetRelease.findUnique({ where: { id } });
  if (!release) throw new HttpError(404, "Budget release not found");
  const data = validateBudgetDataset(release.payload);
  if (data.policy !== "annual-budget-v1-fixed-fiscal")
    throw new HttpError(409, "Unsupported budget release");
  return {
    ...data,
    plans: data.plans.map((p) =>
      p.id === release.planId ? { ...p, status: release.status } : p,
    ),
  };
}
