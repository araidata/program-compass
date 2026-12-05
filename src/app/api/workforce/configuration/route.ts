import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { HttpError } from "@/lib/server/errors";
import { workforceConfigurationSchema } from "@/lib/domain/workforce-configuration";
const envelope = z
  .object({ values: workforceConfigurationSchema, revision: z.string() })
  .strict();
export async function PATCH(request: Request) {
  return api(request, "administer", async (actor) => {
    const { values, revision } = await input(request, envelope);
    return json(
      await db().$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(87341602)`;
        const before = await tx.applicationSettings.findUniqueOrThrow({
          where: { id: "application" },
        });
        if (before.updatedAt.toISOString() !== revision)
          throw new HttpError(
            409,
            "Settings changed. Reload before saving; entered values are retained.",
          );
        const saved = await tx.applicationSettings.update({
          where: { id: "application" },
          data: { workforceConfiguration: JSON.parse(JSON.stringify(values)) },
        });
        await tx.changeEvent.create({
          data: {
            actorId: actor.id,
            entityType: "ApplicationSettings",
            entityId: "application",
            action: "workforce.configuration.updated",
            details: {
              before: before.workforceConfiguration,
              after: JSON.parse(JSON.stringify(values)),
            },
          },
        });
        return { revision: saved.updatedAt.toISOString() };
      }),
    );
  });
}
