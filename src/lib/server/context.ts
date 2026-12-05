import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";
import type { contextInput, ContextData } from "@/lib/domain/context";
import type { z } from "zod";
export async function loadContext(
  client: Prisma.TransactionClient = db(),
): Promise<ContextData | null> {
  try {
    const [profile, objectives, threats, positions] = await Promise.all([
      client.organizationProfile.findUnique({ where: { id: "organization" } }),
      client.businessObjective.findMany({
        include: { capabilities: true, deficiencies: { select: { id: true } } },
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
          }
        : null,
      objectives: objectives.map((o) => ({
        id: o.id,
        revision: o.updatedAt.toISOString(),
        title: o.title,
        rationale: o.rationale,
        priority: o.priority,
        ownerId: o.ownerId,
        active: o.active,
        capabilityIds: o.capabilities.map((c) => c.capabilityId),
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
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 2)`;
    const kind = input.kind;
    const before =
      kind === "profile"
        ? await tx.organizationProfile.findUnique({
            where: { id: "organization" },
          })
        : id
          ? kind === "objective"
            ? await tx.businessObjective.findUnique({ where: { id } })
            : await tx.businessThreat.findUnique({ where: { id } })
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
      const capabilityIds = input.values.capabilityIds;
      if (
        (await tx.capability.count({
          where: { id: { in: capabilityIds } },
        })) !== capabilityIds.length
      )
        throw new HttpError(400, "Capability not found");
      if (input.kind === "objective") {
        const { capabilityIds: links, deficiencyIds, ...fields } = input.values;
        if (
          (await tx.planningIssue.count({
            where: { id: { in: deficiencyIds } },
          })) !== deficiencyIds.length
        )
          throw new HttpError(400, "Deficiency not found");
        if (
          fields.ownerId &&
          !(await tx.position.findFirst({
            where: { id: fields.ownerId, status: { not: "eliminated" } },
          }))
        )
          throw new HttpError(400, "Choose an active owner");
        const deficiencies = deficiencyIds.map((v) => ({ id: v }));
        record = id
          ? await tx.businessObjective.update({
              where: { id },
              data: { ...fields, deficiencies: { set: deficiencies } },
            })
          : await tx.businessObjective.create({
              data: { ...fields, deficiencies: { connect: deficiencies } },
            });
        await tx.objectiveCapability.deleteMany({
          where: { objectiveId: record.id },
        });
        await tx.objectiveCapability.createMany({
          data: links.map((capabilityId) => ({
            objectiveId: record.id,
            capabilityId,
          })),
        });
      } else {
        const { capabilityIds: links, objectiveIds, ...fields } = input.values;
        if (
          (await tx.businessObjective.count({
            where: { id: { in: objectiveIds } },
          })) !== objectiveIds.length
        )
          throw new HttpError(400, "Objective not found");
        record = id
          ? await tx.businessThreat.update({ where: { id }, data: fields })
          : await tx.businessThreat.create({ data: fields });
        await tx.threatObjective.deleteMany({ where: { threatId: record.id } });
        await tx.threatCapability.deleteMany({
          where: { threatId: record.id },
        });
        await tx.threatObjective.createMany({
          data: objectiveIds.map((objectiveId) => ({
            threatId: record.id,
            objectiveId,
          })),
        });
        await tx.threatCapability.createMany({
          data: links.map((capabilityId) => ({
            threatId: record.id,
            capabilityId,
          })),
        });
      }
    }
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType:
          kind === "profile"
            ? "OrganizationProfile"
            : kind === "objective"
              ? "BusinessObjective"
              : "BusinessThreat",
        entityId: record.id,
        action: `context.${kind}.${before ? "updated" : "created"}`,
        details: { fields: Object.keys(input.values) },
      },
    });
    return { id: record.id };
  });
}
/**
 * Delete an objective or threat. Links to capabilities, threats, initiatives
 * and deficiencies are removed with it; the linked records themselves stay.
 */
export async function deleteContext(
  actorId: string | null,
  kind: "objective" | "threat",
  id: string,
  revision?: string,
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 2)`;
    const before =
      kind === "objective"
        ? await tx.businessObjective.findUnique({ where: { id } })
        : await tx.businessThreat.findUnique({ where: { id } });
    if (!before) throw new HttpError(404, "Record not found");
    if (revision && revision !== before.updatedAt.toISOString())
      throw new HttpError(409, "This record changed. Reload before deleting.");
    if (kind === "objective") {
      await tx.threatObjective.deleteMany({ where: { objectiveId: id } });
      await tx.businessObjective.delete({ where: { id } });
    } else {
      await tx.businessThreat.delete({ where: { id } });
    }
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType:
          kind === "objective" ? "BusinessObjective" : "BusinessThreat",
        entityId: id,
        action: `context.${kind}.deleted`,
        details: { title: before.title },
      },
    });
    return { id };
  });
}
