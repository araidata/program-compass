import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { createScenario } from "@/lib/server/finance";
import { planningBoundarySchema } from "@/lib/domain/planning-boundary";
import { startingPoints } from "@/lib/domain/scenario-workspace";
const schema = z
  .object({
    title: z.string().trim().min(1).max(150),
    startingPoint: z.enum(startingPoints),
    startYear: z.number().int().min(2000).max(2196),
    sourceId: z.string().nullable(),
    horizonYears: z.number().int().min(1).max(5).default(5),
    planningBoundary: planningBoundarySchema.optional(),
  })
  .strict();
export async function POST(request: Request) {
  return api(request, "write", async (user) =>
    json(await createScenario(user.id, await input(request, schema)), 201),
  );
}
