import "server-only";
import type { z } from "zod";
import { assessmentInput } from "@/lib/domain/workforce-assessment";
import { db } from "./db";
import { HttpError } from "./errors";
import type { Prisma } from "@/generated/prisma/client";

export async function saveAssessment(
  actorId: string | null,
  id: string | null,
  input: z.infer<typeof assessmentInput>,
  templateId?: string,
) {
  return db().$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 1)`;
      const before = id
        ? await tx.workforceAssessment.findUnique({ where: { id } })
        : null;
      if (id && !before) throw new HttpError(404, "Assessment not found");
      if (before && input.revision !== before.updatedAt.toISOString())
        throw new HttpError(
          409,
          "This assessment changed. Reload before saving.",
        );
      const template =
        before ??
        (templateId
          ? await tx.workforceAssessment.findUnique({
              where: { id: templateId },
            })
          : null);
      if (!template) throw new HttpError(400, "Choose a source assessment");
      const capabilities = new Set(
        (await tx.capability.findMany({ select: { id: true } })).map(
          (c) => c.id,
        ),
      );
      const people = new Set(
        (await tx.person.findMany({ select: { id: true } })).map((p) => p.id),
      );
      for (const work of input.values.demand)
        if (work.owner_id && !people.has(work.owner_id))
          throw new HttpError(400, "Workload owner not found");
      for (const r of [...input.values.roles, ...input.values.demand])
        for (const id of r.capability_ids)
          if (!capabilities.has(id))
            throw new HttpError(400, "Capability not found");
      const data = {
        title: input.title,
        active: input.active,
        values: input.values as unknown as Prisma.InputJsonValue,
      };
      const record = before
        ? await tx.workforceAssessment.update({
            where: { id: before.id },
            data,
          })
        : await tx.workforceAssessment.create({
            data: {
              ...data,
              sourceSpec: template.sourceSpec,
              sourceHash: template.sourceHash,
            },
          });
      await tx.changeEvent.create({
        data: {
          actorId,
          entityType: "WorkforceAssessment",
          entityId: record.id,
          action: before ? "assessment.updated" : "assessment.created",
          details: {
            before: before?.values ?? null,
            after: record.values,
            sourceHash: record.sourceHash,
          },
        },
      });
      return { id: record.id, revision: record.updatedAt.toISOString() };
    },
    { timeout: 30000 },
  );
}
