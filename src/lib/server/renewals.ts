import {
  loadFinancialDepartment,
  financialDepartmentForWrite,
} from "./financial-department";
import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";
import { defaultMethodValues, methodValuesSchema } from "@/lib/domain/methods";
import { fiscalYearStartIso } from "@/lib/domain/improvements";
import {
  renewalWrite,
  renewalAmount,
  renewalProductInput,
  validateRenewalCoverage,
  type RenewalsData,
  type RenewalCycle,
} from "@/lib/domain/renewals";

export async function loadRenewals(
  tx: Prisma.TransactionClient = db(),
): Promise<RenewalsData> {
  const [obligations, cycles, comments, history, products] = await Promise.all([
    tx.renewalObligation.findMany({ orderBy: { id: "asc" } }),
    tx.renewalCycle.findMany({
      orderBy: [{ renewalDate: "asc" }, { id: "asc" }],
    }),
    tx.renewalComment.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { actor: { select: { name: true } } },
    }),
    tx.changeEvent.findMany({
      where: {
        entityType: {
          in: [
            "renewalCycle",
            "renewalObligation",
            "renewalComment",
            "renewalProduct",
          ],
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { actor: { select: { name: true } } },
    }),
    tx.renewalProduct.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
  ]);
  const converted = cycles.map((raw) =>
    Object.fromEntries(
      Object.entries(raw).map(([k, v]) => [
        k,
        v instanceof Date
          ? k === "createdAt" || k === "updatedAt"
            ? v.toISOString()
            : v.toISOString().slice(0, 10)
          : v instanceof Prisma.Decimal
            ? v.toFixed(2)
            : v,
      ]),
    ),
  );
  const asOf = new Date().toISOString().slice(0, 10);
  const cycleViews = converted.map(({ updatedAt, ...c }) => ({
    ...c,
    revision: updatedAt,
  })) as RenewalCycle[];
  return {
    financialDepartment: await loadFinancialDepartment(tx),
    products: products.map((p) => ({
      id: p.id,
      cycleId: p.cycleId,
      technologyId: p.technologyId,
      description: p.description,
      currentQuantity: p.currentQuantity?.toFixed(4) ?? null,
      proposedQuantity: p.proposedQuantity?.toFixed(4) ?? null,
      action: p.action,
      revision: p.updatedAt.toISOString(),
    })) as RenewalsData["products"],
    resolved: Object.fromEntries(
      cycleViews.map((c) => [c.id, renewalAmount(c, asOf)]),
    ),
    obligations: obligations.map((o) => ({
      id: o.id,
      technologyId: o.technologyId,
      coverage: o.coverage,
      currency: o.currency,
    })) as RenewalsData["obligations"],
    cycles: converted.map(({ updatedAt, ...c }) => ({
      ...c,
      revision: updatedAt,
    })) as RenewalCycle[],
    comments: comments.map((c) => ({
      id: c.id,
      cycleId: c.cycleId,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
      author:
        c.actor?.name ??
        (() => {
          const event = history.find(
            (h) => (h.details as { commentId?: string }).commentId === c.id,
          );
          const details = event?.details as
            { exportedActorName?: unknown } | undefined;
          return (
            event?.actor?.name ??
            (typeof details?.exportedActorName === "string"
              ? details.exportedActorName
              : "Unauthenticated visitor")
          );
        })(),
    })),
    history: history.map((h) => ({
      id: h.id,
      entityId: h.entityId,
      createdAt: h.createdAt.toISOString(),
      action: h.action,
      details: h.details,
      author:
        h.actor?.name ??
        (typeof (h.details as { exportedActorName?: unknown })
          .exportedActorName === "string"
          ? (h.details as { exportedActorName: string }).exportedActorName
          : "Unauthenticated visitor"),
    })),
    policy: "renewals-v1-monthly",
    asOf: new Date().toISOString().slice(0, 10),
  };
}
export async function saveRenewal(actorId: string | null, input: unknown) {
  const body = renewalWrite.parse(input);
  try {
    return await db().$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
        const current = await loadRenewals(tx);
        const before = body.id
          ? current.cycles.find((c) => c.id === body.id)
          : null;
        if (body.id && !before) throw new HttpError(404, "Renewal not found");
        if (before && before.revision !== body.revision)
          throw new HttpError(
            409,
            "Record changed. Reload before saving; entered work is retained.",
          );
        if (
          before &&
          (body.obligationId !== before.obligationId ||
            body.priorCycleId !== before.priorCycleId)
        )
          throw new HttpError(400, "Cycle identity cannot change");
        const obligationId = body.obligationId ?? randomUUID();
        const obligation = current.obligations.find(
          (o) => o.id === obligationId,
        );
        if (body.obligationId && !obligation)
          throw new HttpError(400, "Obligation not found");
        if (
          obligation &&
          (obligation.technologyId !== body.obligation.technologyId ||
            obligation.coverage !== body.obligation.coverage ||
            obligation.currency !== body.obligation.currency)
        )
          throw new HttpError(
            400,
            "Obligation technology, coverage and currency are immutable; create a distinct obligation instead",
          );
        for (const [key, model] of [
          [body.obligation.technologyId, "technology"],
          [body.values.ownerId, "position"],
        ] as const) {
          if (
            key &&
            !(await (
              tx[model] as unknown as {
                findUnique: (q: { where: { id: string } }) => Promise<unknown>;
              }
            ).findUnique({ where: { id: key } }))
          )
            throw new HttpError(400, "Invalid technology or position");
        }
        if (
          body.obligation.technologyId &&
          body.obligation.coverage !== "additional" &&
          body.obligation.coverage !== "resource-recurring"
        ) {
          const technology = await tx.technology.findUniqueOrThrow({
            where: { id: body.obligation.technologyId },
          });
          const whole = await tx.financialCost.findFirst({
            where: {
              technologyId: technology.id,
              component: "resource-recurring",
              active: true,
            },
          });
          if (
            (technology.state !== "existing" && technology.selectedOption) ||
            whole
          )
            throw new HttpError(
              400,
              "This technology has an aggregate recurring estimate; declare whole recurring coverage or a distinct additional expense",
            );
        }
        if (
          body.values.departmentId !==
          (before?.departmentId ??
            current.cycles.find((c) => c.id === body.priorCycleId)
              ?.departmentId ??
            null)
        )
          throw new HttpError(
            400,
            "Legacy operating-team references are read-only",
          );
        const financialDepartmentId = financialDepartmentForWrite(
          body.values.financialDepartmentId,
          await loadFinancialDepartment(tx),
        );
        const id = before?.id ?? randomUUID();
        const candidate = {
          id,
          obligationId,
          priorCycleId: body.priorCycleId,
          ...body.values,
          financialDepartmentId,
          revision: "",
          createdAt: before?.createdAt ?? new Date().toISOString(),
        };
        try {
          validateRenewalCoverage({
            obligations: [
              ...current.obligations,
              ...(obligation ? [] : [{ id: obligationId, ...body.obligation }]),
            ],
            cycles: [...current.cycles.filter((c) => c.id !== id), candidate],
          });
        } catch (error) {
          throw new HttpError(400, (error as Error).message);
        }
        // Once a successor exists, prior observations are preserved; corrections use native audited history before rollover.
        if (before && current.cycles.some((c) => c.priorCycleId === before.id))
          throw new HttpError(
            409,
            "Historical cycles with a successor are read-only",
          );
        if (!obligation)
          await tx.renewalObligation.create({
            data: { id: obligationId, ...body.obligation },
          });
        const dates = new Set([
          "periodStart",
          "periodEnd",
          "serviceStart",
          "serviceEnd",
          "renewalDate",
          "noticeDate",
          "confirmedOn",
          "quoteValidUntil",
          "coOpAgreementExpirationDate",
        ]);
        const values = Object.fromEntries(
          Object.entries(body.values).map(([k, v]) => [
            k,
            dates.has(k) && typeof v === "string"
              ? new Date(v + "T00:00:00Z")
              : v,
          ]),
        );
        const data = {
          ...values,
          financialDepartmentId,
          obligationId,
          priorCycleId: body.priorCycleId,
        } as Prisma.RenewalCycleUncheckedCreateInput;
        const record = before
          ? await tx.renewalCycle.update({ where: { id }, data })
          : await tx.renewalCycle.create({ data: { ...data, id } });
        if (!before && body.priorCycleId) {
          const products = await tx.renewalProduct.findMany({
            where: { cycleId: body.priorCycleId },
          });
          if (products.length)
            await tx.renewalProduct.createMany({
              data: products.map((p) => ({
                id: randomUUID(),
                cycleId: id,
                technologyId: p.technologyId,
                description: p.description,
                currentQuantity: current.cycles.find(
                  (c) => c.id === body.priorCycleId,
                )?.confirmedOn
                  ? (p.proposedQuantity ?? p.currentQuantity)
                  : p.currentQuantity,
                proposedQuantity: p.proposedQuantity,
                action: "KEEP",
              })),
            });
        }
        await tx.changeEvent.create({
          data: {
            actorId,
            entityType: "renewalCycle",
            entityId: id,
            action: before ? "renewal.updated" : "renewal.created",
            details: {
              before: before ?? null,
              after: candidate,
              obligation: { id: obligationId, ...body.obligation },
            } as Prisma.InputJsonObject,
          },
        });
        return { id: record.id, revision: record.updatedAt.toISOString() };
      },
      { timeout: 30000, maxWait: 10000 },
    );
  } catch (error) {
    if ((error as { code?: string }).code === "P2002")
      throw new HttpError(
        409,
        "A cycle already exists for this obligation and fiscal period or prior cycle",
      );
    throw error;
  }
}
/** Remove a renewal entered by mistake. Its obligation and audit event stay, so it can be restored. */
export async function removeRenewal(
  actorId: string | null,
  id: string,
  revision: string,
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    const before = await tx.renewalCycle.findUnique({
      where: { id },
      include: { products: true },
    });
    if (!before) throw new HttpError(404, "Renewal not found");
    if (before.updatedAt.toISOString() !== revision)
      throw new HttpError(409, "Record changed. Reload before removing.");
    if (await tx.renewalCycle.count({ where: { priorCycleId: id } }))
      throw new HttpError(
        409,
        "Historical cycles with a successor are read-only",
      );
    if (await tx.renewalComment.count({ where: { cycleId: id } }))
      throw new HttpError(
        409,
        "This renewal has saved comments, so it cannot be removed",
      );
    if (
      await tx.annualBudgetLine.count({
        where: { obligationId: before.obligationId },
      })
    )
      throw new HttpError(
        409,
        "An Annual Budget line uses this renewal, so it cannot be removed",
      );
    await tx.renewalProduct.deleteMany({ where: { cycleId: id } });
    await tx.renewalCycle.delete({ where: { id } });
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: "renewalCycle",
        entityId: id,
        action: "renewal.removed",
        details: {
          before: JSON.parse(JSON.stringify(before)),
          after: null,
        },
      },
    });
    return { id };
  });
}
/**
 * Removes every renewal dated in one fiscal year, with its products and comments.
 * A later renewal started from one of them keeps its own record and loses only that
 * history link. Contracts left with no renewal and no budget line are removed too.
 * The full record goes to the change history.
 */
export async function removeRenewalYear(
  actorId: string | null,
  fiscalYear: number,
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    const method = await tx.planningMethodVersion.findFirst({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const { fiscalStartMonth } = method
      ? methodValuesSchema.parse(method.values)
      : defaultMethodValues;
    const start = new Date(fiscalYearStartIso(fiscalYear, fiscalStartMonth));
    const next = new Date(fiscalYearStartIso(fiscalYear + 1, fiscalStartMonth));
    const cycles = await tx.renewalCycle.findMany({
      where: { renewalDate: { gte: start, lt: next } },
      include: { products: true, comments: true },
    });
    if (!cycles.length)
      throw new HttpError(404, `No renewals in FY${fiscalYear}`);
    const ids = cycles.map((c) => c.id);
    const successors = await tx.renewalCycle.findMany({
      where: { priorCycleId: { in: ids } },
      select: { id: true, priorCycleId: true },
    });
    await tx.renewalCycle.updateMany({
      where: { priorCycleId: { in: ids } },
      data: { priorCycleId: null },
    });
    await tx.renewalComment.deleteMany({ where: { cycleId: { in: ids } } });
    await tx.renewalProduct.deleteMany({ where: { cycleId: { in: ids } } });
    await tx.renewalCycle.deleteMany({ where: { id: { in: ids } } });
    const orphaned = await tx.renewalObligation.findMany({
      where: {
        id: { in: [...new Set(cycles.map((c) => c.obligationId))] },
        cycles: { none: {} },
        annualBudgetLines: { none: {} },
      },
    });
    await tx.renewalObligation.deleteMany({
      where: { id: { in: orphaned.map((o) => o.id) } },
    });
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: "renewalYear",
        entityId: `FY${fiscalYear}`,
        action: "renewal.year-removed",
        details: {
          before: JSON.parse(
            JSON.stringify({
              cycles,
              unlinkedSuccessors: successors.filter((x) => !ids.includes(x.id)),
              obligations: orphaned,
            }),
          ),
          after: null,
        },
      },
    });
    return { removed: ids.length };
  });
}
export async function addRenewalComment(
  actorId: string | null,
  cycleId: string,
  body: string,
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    if (!(await tx.renewalCycle.findUnique({ where: { id: cycleId } })))
      throw new HttpError(404, "Renewal not found");
    const comment = await tx.renewalComment.create({
      data: { cycleId, body, actorId },
    });
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: "renewalComment",
        entityId: cycleId,
        action: "renewal.commentAdded",
        details: { commentId: comment.id, body },
      },
    });
    return { id: comment.id };
  });
}

export async function saveRenewalProduct(
  actorId: string | null,
  id: string | null,
  revision: string | undefined,
  input: unknown,
  remove = false,
) {
  const values = renewalProductInput.parse(input);
  if (remove && !id)
    throw new HttpError(400, "A product line is required for removal");
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245,7)`;
    if (!(await tx.renewalCycle.findUnique({ where: { id: values.cycleId } })))
      throw new HttpError(404, "Renewal not found");
    if (
      await tx.renewalCycle.count({ where: { priorCycleId: values.cycleId } })
    )
      throw new HttpError(
        409,
        "Historical cycles with a successor are read-only",
      );
    if (
      values.technologyId &&
      !(await tx.technology.findUnique({ where: { id: values.technologyId } }))
    )
      throw new HttpError(400, "Technology not found");
    const before = id
      ? await tx.renewalProduct.findUnique({ where: { id } })
      : null;
    if (id && !before) throw new HttpError(404, "Product line not found");
    if (
      before &&
      (before.updatedAt.toISOString() !== revision ||
        before.cycleId !== values.cycleId)
    )
      throw new HttpError(409, "Product line changed; reload before saving");
    const result =
      remove && id
        ? await tx.renewalProduct.delete({ where: { id } })
        : before
          ? await tx.renewalProduct.update({
              where: { id: before.id },
              data: values,
            })
          : await tx.renewalProduct.create({ data: values });
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: "renewalProduct",
        entityId: values.cycleId,
        action: remove ? "renewal.productRemoved" : "renewal.productSaved",
        details: {
          id: result.id,
          before: before ? JSON.parse(JSON.stringify(before)) : null,
          after: remove ? null : values,
        },
      },
    });
    return { id: result.id };
  });
}
