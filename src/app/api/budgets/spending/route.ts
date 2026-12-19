import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { spendInput, transferInput } from "@/lib/domain/budget-spending";
import {
  deleteSpend,
  deleteTransfer,
  loadSpending,
  saveSpend,
  saveTransfer,
} from "@/lib/server/budget-spending";

const ref = {
  id: z.string().min(1).max(150).optional(),
  revision: z.iso.datetime().optional(),
};
const remove = {
  id: z.string().min(1).max(150),
  revision: z.iso.datetime(),
};
export async function GET(request: Request) {
  return api(request, "read", async () => json(await loadSpending()));
}
export async function POST(request: Request) {
  return api(request, "write", async (user) => {
    const body = await input(
      request,
      z.discriminatedUnion("operation", [
        z
          .object({ operation: z.literal("spend"), values: spendInput, ...ref })
          .strict(),
        z.object({ operation: z.literal("spend-delete"), ...remove }).strict(),
        z
          .object({
            operation: z.literal("transfer"),
            values: transferInput,
            ...ref,
          })
          .strict(),
        z
          .object({ operation: z.literal("transfer-delete"), ...remove })
          .strict(),
      ]),
    );
    let id: string | undefined;
    if (body.operation === "spend")
      id = await saveSpend(user.id, body.values, body.id, body.revision);
    if (body.operation === "spend-delete")
      await deleteSpend(user.id, body.id, body.revision);
    if (body.operation === "transfer")
      id = await saveTransfer(user.id, body.values, body.id, body.revision);
    if (body.operation === "transfer-delete")
      await deleteTransfer(user.id, body.id, body.revision);
    return json({ id, ...(await loadSpending()) });
  });
}
