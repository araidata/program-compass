import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { saveRenewalProduct } from "@/lib/server/renewals";
import { renewalProductInput } from "@/lib/domain/renewals";
export async function POST(request: Request) {
  return api(request, "write", async (user) => {
    const b = await input(
      request,
      z
        .object({
          id: z.string().nullable(),
          revision: z.string().optional(),
          values: renewalProductInput,
          remove: z.boolean().optional(),
        })
        .strict(),
    );
    return json(
      await saveRenewalProduct(user.id, b.id, b.revision, b.values, b.remove),
      201,
    );
  });
}
