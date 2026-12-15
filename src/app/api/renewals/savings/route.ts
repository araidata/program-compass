import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import {
  assignRenewalSavings,
  removeRenewalSavings,
} from "@/lib/server/renewals";
import { savingsInput } from "@/lib/domain/renewal-savings";

/** Assign renewal savings to an Annual Budget spending category. */
export async function POST(request: Request) {
  return api(request, "write", async (user) =>
    json(
      await assignRenewalSavings(user.id, await input(request, savingsInput)),
      201,
    ),
  );
}
/** Return an assignment's savings to the renewals they came from. */
export async function DELETE(request: Request) {
  return api(request, "write", async (user) => {
    const body = await input(
      request,
      z.object({ id: z.string().min(1).max(150) }).strict(),
    );
    return json(await removeRenewalSavings(user.id, body.id));
  });
}
