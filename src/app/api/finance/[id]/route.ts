import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { financeEnvelope, financeKinds } from "@/lib/domain/finance";
import { deleteFinance, saveFinance } from "@/lib/server/finance";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "write", async (user) => {
    const body = await input(request, financeEnvelope);
    return json(
      await saveFinance(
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
  kind: z.enum(financeKinds as [string, ...string[]]),
  revision: z.string().max(100).optional(),
});
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "write", async (user) => {
    const body = await input(request, deleteEnvelope);
    return json(
      await deleteFinance(
        user.id,
        body.kind as (typeof financeKinds)[number],
        (await params).id,
        body.revision,
      ),
    );
  });
}
