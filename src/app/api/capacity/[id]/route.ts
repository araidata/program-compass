import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import {
  capacityEnvelope,
  capacityKinds,
  type CapacityKind,
} from "@/lib/domain/capacity";
import { deleteCapacity, saveCapacity } from "@/lib/server/capacity";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "write", async (user) => {
    const body = await input(request, capacityEnvelope);
    return json(
      await saveCapacity(
        user.id,
        body.kind,
        (await params).id,
        body.values,
        body.revision,
      ),
    );
  });
}
const deleteEnvelope = z.object({
  kind: z.enum(capacityKinds as [CapacityKind, ...CapacityKind[]]),
  revision: z.string().optional(),
});
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "write", async (user) => {
    const body = await input(request, deleteEnvelope);
    return json(
      await deleteCapacity(
        user.id,
        body.kind,
        (await params).id,
        body.revision,
      ),
    );
  });
}
