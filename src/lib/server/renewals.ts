import {
  loadFinancialDepartment,
  financialDepartmentForWrite,
} from "./financial-department";
import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";
import { isRenewalComplete, nextRenewal } from "@/lib/domain/renewal-tracker";
import {
  drawSavings,
  renewalSavings,
  savingsInput,
} from "@/lib/domain/renewal-savings";
import { toCents } from "@/lib/domain/budget-spending";
import { loadSavings } from "./budget-spending";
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
  const [obligations, cycles, comments, history, products, alerts] =
    await Promise.all([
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
      tx.renewalAlertAck.findMany({
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: { actor: { select: { name: true } } },
      }),
    ]);
  const removedHistory = new Set(
    history
      .filter((h) => h.action === "renewal.historyRemoved")
      .map((h) => (h.details as { eventId?: string }).eventId),
  );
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
  const [savings, plans] = await Promise.all([
    loadSavings(tx),
    tx.annualBudgetPlan.findMany({ select: { periodEnd: true } }),
  ]);
  const cycleViews = converted.map(({ updatedAt, ...c }) => ({
    ...c,
    revision: updatedAt,
  })) as RenewalCycle[];
  return {
    savings,
    budgetYears: plans.map((p) => p.periodEnd.getUTCFullYear()).sort(),
    alerts: alerts.map((a) => ({
      cycleId: a.cycleId,
      milestone: a.milestone,
      action: a.action as "dismissed" | "snoozed",
      until: a.until?.toISOString().slice(0, 10) ?? null,
      author: a.actor?.name ?? "Unauthenticated visitor",
      createdAt: a.createdAt.toISOString(),
    })),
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
      retiredOn: o.retiredOn?.toISOString().slice(0, 10) ?? null,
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
      editedAt: c.editedAt?.toISOString() ?? null,
      author:
        c.actor?.name ??
        (() => {
          const event = history.find(
            (h) =>
              h.action === "renewal.commentAdded" &&
              (h.details as { commentId?: string }).commentId === c.id,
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
    // Entries someone removed from a renewal's history stay in the audit log, marked by
    // a renewal.historyRemoved event; neither is shown.
    history: history
      .filter(
        (h) =>
          h.action !== "renewal.historyRemoved" && !removedHistory.has(h.id),
      )
      .map((h) => ({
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
        let restoration:
          | {
              before: Prisma.RenewalCycleGetPayload<{
                include: { products: true; comments: true };
              }>;
              unlinkedSuccessors?: {
                id: string;
                priorCycleId: string | null;
              }[];
            }
          | undefined;
        if (body.restoreEventId) {
          const event = await tx.changeEvent.findUnique({
            where: { id: body.restoreEventId },
          });
          if (
            body.id ||
            !event ||
            event.action !== "renewal.removed" ||
            event.entityType !== "renewalCycle"
          )
            throw new HttpError(400, "Invalid renewal restoration");
          restoration = event.details as unknown as NonNullable<
            typeof restoration
          >;
          if (
            !restoration?.before?.id ||
            restoration.before.obligationId !== body.obligationId ||
            current.cycles.some((c) => c.id === restoration!.before.id)
          )
            throw new HttpError(
              409,
              "This renewal has already been restored or its agreement differs",
            );
        }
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
            restoration?.before.departmentId ??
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
        const id = before?.id ?? restoration?.before.id ?? randomUUID();
        const priorCycleId =
          restoration && !current.cycles.some((c) => c.id === body.priorCycleId)
            ? null
            : body.priorCycleId;
        const candidate = {
          id,
          obligationId,
          priorCycleId,
          ...body.values,
          financialDepartmentId,
          revision: "",
          createdAt:
            before?.createdAt ??
            (restoration
              ? new Date(String(restoration.before.createdAt)).toISOString()
              : new Date().toISOString()),
        };
        const latest = current.cycles
          .filter((c) => c.obligationId === obligationId)
          .sort(
            (a, b) =>
              b.serviceEnd.localeCompare(a.serviceEnd) ||
              b.periodEnd.localeCompare(a.periodEnd) ||
              b.id.localeCompare(a.id),
          )[0];
        const controlsAgreement = before
          ? latest?.id === before.id
          : !latest || candidate.serviceEnd >= latest.serviceEnd;
        const retiredOn = controlsAgreement
          ? candidate.renewalStatus === "RETIRED"
            ? candidate.serviceStart
            : null
          : (obligation?.retiredOn ?? null);
        // A manually added renewal may not repeat a product already tracked that year.
        if (
          !before &&
          !restoration &&
          current.cycles.some(
            (c) =>
              c.periodEnd === candidate.periodEnd &&
              c.vendor.trim().toLowerCase() ===
                candidate.vendor.trim().toLowerCase() &&
              c.productOrService.trim().toLowerCase() ===
                candidate.productOrService.trim().toLowerCase(),
          )
        )
          throw new HttpError(
            409,
            `${candidate.productOrService} is already tracked in ${candidate.periodLabel}`,
          );
        // Next year's renewal starts only when asked, and never twice.
        let successor:
          | (ReturnType<typeof nextRenewal> & {
              id: string;
              obligationId: string;
              priorCycleId: string;
              revision: string;
              createdAt: string;
            })
          | null = null;
        if (body.createNext) {
          if (!isRenewalComplete(candidate.renewalStatus) || retiredOn)
            throw new HttpError(
              400,
              "Only a renewed renewal can start next year's renewal",
            );
          const next = nextRenewal(candidate, current.asOf);
          if (
            current.cycles.some(
              (c) =>
                c.priorCycleId === id ||
                (c.obligationId === obligationId &&
                  c.periodStart === next.periodStart),
            )
          )
            throw new HttpError(
              409,
              `The ${next.periodLabel} renewal already exists`,
            );
          successor = {
            ...next,
            id: randomUUID(),
            obligationId,
            priorCycleId: id,
            revision: "",
            createdAt: new Date().toISOString(),
          };
        }
        try {
          validateRenewalCoverage(
            {
              obligations: [
                ...current.obligations,
                ...(obligation
                  ? []
                  : [{ id: obligationId, ...body.obligation }]),
              ],
              cycles: [
                ...current.cycles.filter((c) => c.id !== id),
                candidate,
                ...(successor ? [successor] : []),
              ],
            },
            // Only this save: older, unrelated records never block it.
            new Set([candidate.id, ...(successor ? [successor.id] : [])]),
          );
        } catch (error) {
          throw new HttpError(400, (error as Error).message);
        }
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
          "completedOn",
          "contractRenewalDate",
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
          priorCycleId,
          ...(restoration
            ? { createdAt: new Date(String(restoration.before.createdAt)) }
            : {}),
        } as Prisma.RenewalCycleUncheckedCreateInput;
        const record = before
          ? await tx.renewalCycle.update({ where: { id }, data })
          : await tx.renewalCycle.create({ data: { ...data, id } });
        if (!before && body.priorCycleId && !restoration) {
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
        if (controlsAgreement)
          await tx.renewalObligation.update({
            where: { id: obligationId },
            data: {
              retiredOn: retiredOn ? new Date(retiredOn + "T00:00:00Z") : null,
            },
          });
        if (restoration) {
          const products = restoration.before.products ?? [];
          if (products.length)
            await tx.renewalProduct.createMany({
              data: products.map(({ updatedAt, ...p }) => {
                void updatedAt;
                return { ...p, cycleId: id };
              }),
            });
          const comments = restoration.before.comments ?? [];
          if (comments.length)
            await tx.renewalComment.createMany({
              data: comments.map((c) => ({ ...c, cycleId: id })),
            });
          for (const next of restoration.unlinkedSuccessors ?? []) {
            const saved = current.cycles.find(
              (c) =>
                c.id === next.id &&
                c.obligationId === obligationId &&
                !c.priorCycleId,
            );
            if (saved)
              await tx.renewalCycle.update({
                where: { id: saved.id },
                data: { priorCycleId: id },
              });
          }
        }
        if (successor) {
          const {
            id: nextId,
            revision: _revision,
            createdAt: _createdAt,
            ...nextValues
          } = successor;
          void _revision;
          void _createdAt;
          const nextData = Object.fromEntries(
            Object.entries(nextValues).map(([k, v]) => [
              k,
              dates.has(k) && typeof v === "string"
                ? new Date(v + "T00:00:00Z")
                : v,
            ]),
          ) as unknown as Prisma.RenewalCycleUncheckedCreateInput;
          await tx.renewalCycle.create({ data: { ...nextData, id: nextId } });
          const products = await tx.renewalProduct.findMany({
            where: { cycleId: id },
          });
          if (products.length)
            await tx.renewalProduct.createMany({
              data: products.map((p) => ({
                id: randomUUID(),
                cycleId: nextId,
                technologyId: p.technologyId,
                description: p.description,
                currentQuantity: p.proposedQuantity ?? p.currentQuantity,
                proposedQuantity: p.proposedQuantity,
                action: "KEEP",
              })),
            });
          await tx.changeEvent.create({
            data: {
              actorId,
              entityType: "renewalCycle",
              entityId: nextId,
              action: "renewal.generated",
              details: {
                before: null,
                after: successor,
              } as Prisma.InputJsonObject,
            },
          });
        }
        await tx.changeEvent.create({
          data: {
            actorId,
            entityType: "renewalCycle",
            entityId: id,
            action: restoration
              ? "renewal.restored"
              : before
                ? "renewal.updated"
                : "renewal.created",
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
/** Remove any renewal; retain its agreement and full audit snapshot for Undo. */
export async function removeRenewal(
  actorId: string | null,
  id: string,
  revision: string,
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    const before = await tx.renewalCycle.findUnique({
      where: { id },
      include: { products: true, comments: true, obligation: true },
    });
    if (!before) throw new HttpError(404, "Renewal not found");
    if (before.updatedAt.toISOString() !== revision)
      throw new HttpError(409, "Record changed. Reload before removing.");
    const successors = await tx.renewalCycle.findMany({
      where: { priorCycleId: id },
      select: { id: true, priorCycleId: true },
    });
    await tx.renewalCycle.updateMany({
      where: { priorCycleId: id },
      data: { priorCycleId: null },
    });
    await tx.renewalComment.deleteMany({ where: { cycleId: id } });
    await tx.renewalProduct.deleteMany({ where: { cycleId: id } });
    await tx.renewalCycle.delete({ where: { id } });
    await refreshAgreementRetirement(tx, before.obligationId);
    const event = await tx.changeEvent.create({
      data: {
        actorId,
        entityType: "renewalCycle",
        entityId: id,
        action: "renewal.removed",
        details: {
          before: JSON.parse(JSON.stringify(before)),
          unlinkedSuccessors: successors,
          after: null,
        },
      },
    });
    return { id, restoreEventId: event.id };
  });
}
/** Retirement follows the remaining latest observation; empty agreements emit no future cost. */
async function refreshAgreementRetirement(
  tx: Prisma.TransactionClient,
  obligationId: string,
) {
  const latest = await tx.renewalCycle.findFirst({
    where: { obligationId },
    orderBy: [{ serviceEnd: "desc" }, { periodEnd: "desc" }, { id: "desc" }],
  });
  await tx.renewalObligation.update({
    where: { id: obligationId },
    data: {
      retiredOn: !latest
        ? new Date()
        : latest.renewalStatus === "RETIRED"
          ? latest.serviceStart
          : null,
    },
  });
}
/**
 * Removes every renewal assigned to one fiscal year, with its products and comments.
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
    const start = new Date(Date.UTC(fiscalYear, 0, 1));
    const next = new Date(Date.UTC(fiscalYear + 1, 0, 1));
    const cycles = await tx.renewalCycle.findMany({
      where: { periodEnd: { gte: start, lt: next } },
      include: { products: true, comments: true },
    });
    if (!cycles.length)
      throw new HttpError(404, `No renewals in FY${fiscalYear}`);
    const ids = cycles.map((c) => c.id);
    const agreementIds = [...new Set(cycles.map((c) => c.obligationId))];
    const agreements = await tx.renewalObligation.findMany({
      where: { id: { in: agreementIds } },
    });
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
    for (const agreementId of agreementIds.filter(
      (id) => !orphaned.some((o) => o.id === id),
    ))
      await refreshAgreementRetirement(tx, agreementId);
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
              obligations: agreements,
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

export async function editRenewalComment(
  actorId: string | null,
  commentId: string,
  body: string,
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    const comment = await tx.renewalComment.findUnique({
      where: { id: commentId },
    });
    if (!comment) throw new HttpError(404, "Comment not found");
    if (comment.body === body) return { id: comment.id };
    await tx.renewalComment.update({
      where: { id: commentId },
      data: { body, editedAt: new Date() },
    });
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: "renewalComment",
        entityId: comment.cycleId,
        action: "renewal.commentEdited",
        details: { commentId, before: comment.body, after: body },
      },
    });
    return { id: comment.id };
  });
}

const renewalEntityTypes = [
  "renewalCycle",
  "renewalObligation",
  "renewalComment",
  "renewalProduct",
];
/**
 * Removes one entry from a renewal's change history. The audit record itself is kept
 * (project rule: preserve audit history); a renewal.historyRemoved event records who
 * removed it, and the renewal no longer shows either.
 */
export async function removeRenewalHistory(
  actorId: string | null,
  eventId: string,
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    const event = await tx.changeEvent.findUnique({ where: { id: eventId } });
    if (
      !event ||
      !renewalEntityTypes.includes(event.entityType) ||
      event.action === "renewal.historyRemoved"
    )
      throw new HttpError(404, "History entry not found");
    const already = await tx.changeEvent.findFirst({
      where: {
        action: "renewal.historyRemoved",
        details: { path: ["eventId"], equals: eventId },
      },
    });
    if (already) return { id: eventId };
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: event.entityType,
        entityId: event.entityId,
        action: "renewal.historyRemoved",
        details: {
          eventId,
          removed: {
            action: event.action,
            createdAt: event.createdAt.toISOString(),
            actorId: event.actorId,
          },
        },
      },
    });
    return { id: eventId };
  });
}

/**
 * Assigns renewal savings to an Annual Budget spending category, drawing on the
 * year's oldest savings first. Checked against settled totals under the shared lock.
 */
const day = (d: Date) => d.toISOString().slice(0, 10);
export async function assignRenewalSavings(
  actorId: string | null,
  input: unknown,
) {
  const values = savingsInput.parse(input);
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    const plan = (await tx.annualBudgetPlan.findMany()).find(
      (p) => p.periodEnd.getUTCFullYear() === values.fiscalYear,
    );
    if (!plan)
      throw new HttpError(
        422,
        `Create the FY${values.fiscalYear} Annual Budget first, then assign savings to it`,
      );
    const data = await loadRenewals(tx);
    const savings = renewalSavings(
      data.cycles,
      (data.savings ?? []).filter((a) => a.fiscalYear === values.fiscalYear),
      values.fiscalYear,
      data.asOf,
    );
    let sources;
    try {
      sources = drawSavings(savings, toCents(values.amount));
    } catch (error) {
      throw new HttpError(422, (error as Error).message);
    }
    const today = new Date().toISOString().slice(0, 10);
    const created = await tx.renewalSavingsAllocation.create({
      data: {
        planId: plan.id,
        toWorksheet: values.toWorksheet,
        amount: new Prisma.Decimal(values.amount),
        movedOn: new Date(
          `${today > day(plan.periodEnd) ? day(plan.periodEnd) : today < day(plan.periodStart) ? day(plan.periodStart) : today}T00:00:00Z`,
        ),
        reason: values.reason,
        sources,
      },
    });
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: "renewalSavingsAllocation",
        entityId: created.id,
        action: "renewal.savingsAssigned",
        details: { ...values, planId: plan.id, sources },
      },
    });
    return { id: created.id };
  });
}

/** Returns assigned savings to the renewals they came from. */
export async function removeRenewalSavings(actorId: string | null, id: string) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    const before = await tx.renewalSavingsAllocation.findUnique({
      where: { id },
    });
    if (!before) throw new HttpError(404, "Savings assignment not found");
    await tx.renewalSavingsAllocation.delete({ where: { id } });
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: "renewalSavingsAllocation",
        entityId: id,
        action: "renewal.savingsReturned",
        details: {
          before: { ...before, amount: before.amount.toFixed(2) },
        } as unknown as Prisma.InputJsonValue,
      },
    });
    return { id };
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
    const cycle = await tx.renewalCycle.findUnique({
      where: { id: values.cycleId },
      include: { obligation: true },
    });
    if (!cycle) throw new HttpError(404, "Renewal not found");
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

/** Dismiss or snooze one renewal alert, or put it back. Never changes the renewal itself. */
export async function acknowledgeRenewalAlert(
  actorId: string | null,
  cycleId: string,
  milestone: number,
  action: "dismissed" | "snoozed" | "cleared",
  until: string | null,
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    if (!(await tx.renewalCycle.findUnique({ where: { id: cycleId } })))
      throw new HttpError(404, "Renewal not found");
    const where = { cycleId_milestone: { cycleId, milestone } };
    const before = await tx.renewalAlertAck.findUnique({ where });
    if (action === "cleared") {
      if (before) await tx.renewalAlertAck.delete({ where });
    } else {
      const data = {
        action,
        until: until ? new Date(until + "T00:00:00Z") : null,
        actorId,
      };
      await tx.renewalAlertAck.upsert({
        where,
        create: { cycleId, milestone, ...data },
        update: data,
      });
    }
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: "renewalCycle",
        entityId: cycleId,
        action: "renewal.alert",
        details: {
          milestone,
          before: before
            ? { action: before.action, until: before.until }
            : null,
          after: action === "cleared" ? null : { action, until },
        } as Prisma.InputJsonObject,
      },
    });
    return { id: cycleId };
  });
}
