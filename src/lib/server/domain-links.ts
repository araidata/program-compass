import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { HttpError } from "./errors";
import type { DomainLinks } from "@/lib/domain/context";

/**
 * Adds or removes Domains on Initiatives and deficiencies on Objectives. These
 * are the only stored Objective–Domain relationships; both pages derive from them.
 */
export async function applyDomainLinks(
  tx: Prisma.TransactionClient,
  actorId: string | null,
  { initiativeDomains, objectiveDeficiencies }: DomainLinks,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 4)`;
  const initiativeIds = [
    ...new Set(initiativeDomains.map((l) => l.initiativeId)),
  ];
  const capabilityIds = [
    ...new Set(
      initiativeDomains.filter((l) => l.linked).map((l) => l.capabilityId),
    ),
  ];
  const initiatives = await tx.initiative.findMany({
    where: { id: { in: initiativeIds } },
    select: { id: true, justification: true, capabilities: true },
  });
  if (initiatives.length !== initiativeIds.length)
    throw new HttpError(400, "Initiative not found");
  if (
    (await tx.capability.count({ where: { id: { in: capabilityIds } } })) !==
    capabilityIds.length
  )
    throw new HttpError(400, "Domain not found");
  for (const initiative of initiatives) {
    const has = new Set(initiative.capabilities.map((c) => c.capabilityId));
    const mine = initiativeDomains.filter(
      (l) => l.initiativeId === initiative.id,
    );
    const added = [
      ...new Set(
        mine
          .filter((l) => l.linked && !has.has(l.capabilityId))
          .map((l) => l.capabilityId),
      ),
    ];
    const removed = [
      ...new Set(
        mine
          .filter((l) => !l.linked && has.has(l.capabilityId))
          .map((l) => l.capabilityId),
      ),
    ];
    if (!added.length && !removed.length) continue;
    // Same defaults as a Domain added in the Initiative editor.
    await tx.initiativeCapability.createMany({
      data: added.map((capabilityId) => ({
        initiativeId: initiative.id,
        capabilityId,
        uplift: 0,
        rationale: initiative.justification,
        requiredForTarget: true,
      })),
    });
    await tx.initiativeCapability.deleteMany({
      where: { initiativeId: initiative.id, capabilityId: { in: removed } },
    });
    // A new revision makes open editors reload before overwriting the links.
    await tx.initiative.update({
      where: { id: initiative.id },
      data: { updatedAt: new Date() },
    });
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: "Initiative",
        entityId: initiative.id,
        action: "initiative.domains.updated",
        details: { added, removed },
      },
    });
  }
  const objectiveIds = [
    ...new Set(objectiveDeficiencies.map((l) => l.objectiveId)),
  ];
  const deficiencyIds = [
    ...new Set(objectiveDeficiencies.map((l) => l.deficiencyId)),
  ];
  if (
    (await tx.businessObjective.count({
      where: { id: { in: objectiveIds } },
    })) !== objectiveIds.length ||
    (await tx.planningIssue.count({ where: { id: { in: deficiencyIds } } })) !==
      deficiencyIds.length
  )
    throw new HttpError(400, "Objective or deficiency not found");
  for (const objectiveId of objectiveIds) {
    const mine = objectiveDeficiencies.filter(
      (l) => l.objectiveId === objectiveId,
    );
    await tx.businessObjective.update({
      where: { id: objectiveId },
      data: {
        deficiencies: {
          connect: mine
            .filter((l) => l.linked)
            .map((l) => ({ id: l.deficiencyId })),
          disconnect: mine
            .filter((l) => !l.linked)
            .map((l) => ({ id: l.deficiencyId })),
        },
      },
    });
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: "BusinessObjective",
        entityId: objectiveId,
        action: "context.objective.updated",
        details: { fields: ["deficiencyIds"] },
      },
    });
  }
}
