import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { planningEnvelope, planningKinds } from "@/lib/domain/planning";
import { HttpError } from "@/lib/server/errors";
import {
  deletePlanning,
  loadPlanningRow,
  savePlanning,
} from "@/lib/server/planning";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "read", async () => {
    const kind = z
      .enum(planningKinds)
      .safeParse(new URL(request.url).searchParams.get("kind"));
    if (!kind.success) throw new HttpError(400, "Unknown record kind");
    return json(await loadPlanningRow(kind.data, (await params).id));
  });
}
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "write", async (user) => {
    const body = await input(request, planningEnvelope);
    return json(
      await savePlanning(
        user.id,
        body.kind,
        (await params).id,
        body.values,
        body.revision,
        body.teamEfforts,
      ),
    );
  });
}
const deleteEnvelope = z.object({
  kind: z.enum(planningKinds),
  revision: z.string().optional(),
});
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "write", async (user) => {
    const body = await input(request, deleteEnvelope);
    return json(
      await deletePlanning(
        user.id,
        body.kind,
        (await params).id,
        body.revision,
      ),
    );
  });
}
