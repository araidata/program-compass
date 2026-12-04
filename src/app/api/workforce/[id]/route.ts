import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { workforceInput, workforceKinds } from "@/lib/domain/workforce";
import { deleteWorkforce, saveWorkforce } from "@/lib/server/workforce";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "write", async (user) =>
    json(
      await saveWorkforce(
        user.id,
        (await params).id,
        await input(request, workforceInput),
      ),
    ),
  );
}
const deleteEnvelope = z.object({
  kind: z.enum(workforceKinds),
  revision: z.string().optional(),
});
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "write", async (user) => {
    const body = await input(request, deleteEnvelope);
    return json(
      await deleteWorkforce(
        user.id,
        body.kind,
        (await params).id,
        body.revision,
      ),
    );
  });
}
