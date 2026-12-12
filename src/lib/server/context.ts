import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db, nativeTransaction } from "./db";
import { HttpError } from "./errors";
import { applyDomainLinks } from "./domain-links";
import type { contextInput, ContextData } from "@/lib/domain/context";
import type { z } from "zod";
export async function loadContext(
  client: Prisma.TransactionClient = db(),
): Promise<ContextData | null> {
  try {
    const [profile, objectives, threats, positions] = await Promise.all([
      client.organizationProfile.findUnique({ where: { id: "organization" } }),
      client.businessObjective.findMany({
        include: {
          deficiencies: { select: { id: true } },
          initiatives: {
            select: {
              id: true,
              capabilities: { select: { capabilityId: true } },
            },
          },
        },
        orderBy: [{ priority: "desc" }, { title: "asc" }, { id: "asc" }],
      }),
      client.businessThreat.findMany({
        include: { capabilities: true, objectives: true },
        orderBy: [{ title: "asc" }, { id: "asc" }],
      }),
      client.position.findMany({
        select: { id: true, title: true },
        orderBy: { title: "asc" },
      }),
    ]);
    return {
      profile: profile
        ? {
            id: profile.id,
            revision: profile.updatedAt.toISOString(),
            mission: profile.mission,
            sector: profile.sector,
            criticalServices: profile.criticalServices,
            dependencies: profile.dependencies,
            publicSafetyImpact: profile.publicSafetyImpact,
            regulatoryDrivers: profile.regulatoryDrivers,
            complexityNotes: profile.complexityNotes,
            assistantContext: profile.assistantContext,
          }
        : null,
      objectives: objectives.map((o) => ({
        id: o.id,
        revision: o.updatedAt.toISOString(),
        title: o.title,
        rationale: o.rationale,
        responsibleTeamId: o.responsibleTeamId,
        completionStatement: o.completionStatement,
        priority: o.priority,
        desiredOutcome: o.desiredOutcome,
        targetPeriod: o.targetPeriod,
        lifecycleStatus:
          o.lifecycleStatus as import("@/lib/domain/context").Objective["lifecycleStatus"],
        outcomeConfirmation: o.outcomeConfirmation,
        initiativeIds: o.initiatives.map((i) => i.id),
        ownerId: null,
        active: o.active,
        capabilityIds: [
          ...new Set(
            o.initiatives.flatMap((i) =>
              i.capabilities.map((c) => c.capabilityId),
            ),
          ),
        ],
        deficiencyIds: o.deficiencies.map((d) => d.id),
      })),
      threats: threats.map((t) => ({
        id: t.id,
        revision: t.updatedAt.toISOString(),
        title: t.title,
        scenario: t.scenario,
        likelihood: t.likelihood,
        impact: t.impact,
        basis: t.basis,
        active: t.active,
        objectiveIds: t.objectives.map((o) => o.objectiveId),
        capabilityIds: t.capabilities.map((c) => c.capabilityId),
      })),
      positions,
    };
  } catch (e) {
    if (["P2021", "P2022"].includes((e as { code?: string }).code ?? ""))
      return null;
    throw e;
  }
}
export async function saveContext(
  actorId: string | null,
  id: string | null,
  input: z.infer<typeof contextInput>,
  transaction?: Prisma.TransactionClient,
  createId?: string,
) {
  return nativeTransaction(transaction, async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 2)`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 4)`;
    const kind = input.kind;
    const before =
      kind === "profile"
        ? await tx.organizationProfile.findUnique({
            where: { id: "organization" },
          })
        : id
          ? await tx.businessObjective.findUnique({ where: { id } })
          : null;
    if (id && !before && kind !== "profile")
      throw new HttpError(404, "Record not found");
    if (before && input.revision !== before.updatedAt.toISOString())
      throw new HttpError(409, "This record changed. Reload before saving.");
    let record: { id: string };
    if (input.kind === "profile") {
      record = await tx.organizationProfile.upsert({
        where: { id: "organization" },
        create: input.values,
        update: input.values,
      });
    } else {
      {
        const {
          initiativeIds,
          deficiencyIds: requested,
          ...fields
        } = input.values;
        const change = input.objectiveDeficiencies ?? [];
        const deficiencyIds = [
          ...new Set([
            ...requested,
            ...change.filter((c) => c.linked).map((c) => c.deficiencyId),
          ]),
        ].filter((v) => !change.some((c) => !c.linked && c.deficiencyId === v));
        if (
          fields.responsibleTeamId &&
          !(await tx.organizationalFunction.findUnique({
            where: { id: fields.responsibleTeamId },
          }))
        )
          throw new HttpError(400, "Responsible team not found");
        if (
          initiativeIds &&
          (await tx.initiative.count({
            where: { id: { in: initiativeIds } },
          })) !== initiativeIds.length
        )
          throw new HttpError(400, "Initiative not found");
        const initiatives = initiativeIds?.map((id) => ({ id }));
        const prior = id
          ? await tx.initiative.findMany({
              where: { objectives: { some: { id } } },
              select: { id: true },
            })
          : [];
        const changedLinks = initiativeIds
          ? [...new Set([...initiativeIds, ...prior.map((r) => r.id)])].filter(
              (key) =>
                initiativeIds.includes(key) !== prior.some((r) => r.id === key),
            )
          : [];
        if (changedLinks.length)
          await tx.initiative.updateMany({
            where: { id: { in: changedLinks } },
            data: { updatedAt: new Date() },
          });
        if (
          (await tx.planningIssue.count({
            where: { id: { in: deficiencyIds } },
          })) !== deficiencyIds.length
        )
          throw new HttpError(400, "Deficiency not found");
        const deficiencies = deficiencyIds.map((v) => ({ id: v }));
        record = id
          ? await tx.businessObjective.update({
              where: { id },
              data: {
                ...fields,
                deficiencies: { set: deficiencies },
                ...(initiatives ? { initiatives: { set: initiatives } } : {}),
              },
            })
          : await tx.businessObjective.create({
              data: {
                ...fields,
                id: createId,
                deficiencies: { connect: deficiencies },
                ...(initiatives
                  ? { initiatives: { connect: initiatives } }
                  : {}),
              },
            });
      }
    }
    if (input.kind === "objective" && input.initiativeDomains?.length)
      await applyDomainLinks(tx, actorId, {
        initiativeDomains: input.initiativeDomains,
        objectiveDeficiencies: [],
      });
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType:
          kind === "profile" ? "OrganizationProfile" : "BusinessObjective",
        entityId: record.id,
        action: `context.${kind}.${before ? "updated" : "created"}`,
        details: { fields: Object.keys(input.values) },
      },
    });
    return { id: record.id };
  });
}
/**
 * Delete an objective. Links to capabilities, retained threats, initiatives
 * and deficiencies are removed with it; the linked records themselves stay.
 */
export async function deleteContext(
  actorId: string | null,
  kind: "objective",
  id: string,
  revision?: string,
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 2)`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 4)`;
    const before = await tx.businessObjective.findUnique({ where: { id } });
    if (!before) throw new HttpError(404, "Record not found");
    if (revision && revision !== before.updatedAt.toISOString())
      throw new HttpError(409, "This record changed. Reload before deleting.");
    await tx.threatObjective.deleteMany({ where: { objectiveId: id } });
    await tx.businessObjective.delete({ where: { id } });
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: "BusinessObjective",
        entityId: id,
        action: `context.${kind}.deleted`,
        details: { title: before.title },
      },
    });
    return { id };
  });
}
