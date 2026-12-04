import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { contextInput } from "@/lib/domain/context";
import { deleteContext, saveContext } from "@/lib/server/context";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "write", async (user) =>
    json(
      await saveContext(
        user.id,
        (await params).id,
        await input(request, contextInput),
      ),
    ),
  );
}
const deleteEnvelope = z.object({
  kind: z.enum(["objective", "threat"]),
  revision: z.string().max(100).optional(),
});
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "write", async (user) => {
    const body = await input(request, deleteEnvelope);
    return json(
      await deleteContext(user.id, body.kind, (await params).id, body.revision),
    );
  });
}
