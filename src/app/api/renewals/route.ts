import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { renewalWrite } from "@/lib/domain/renewals";
import {
  loadRenewals,
  saveRenewal,
  addRenewalComment,
  removeRenewal,
} from "@/lib/server/renewals";
export async function GET(request: Request) {
  return api(request, "read", async () => json(await loadRenewals()));
}
export async function POST(request: Request) {
  return api(request, "write", async (user) =>
    json(await saveRenewal(user.id, await input(request, renewalWrite)), 201),
  );
}
export async function PATCH(request: Request) {
  return api(request, "write", async (user) => {
    const body = await input(
      request,
      z
        .object({
          cycleId: z.string().min(1).max(150),
          body: z.string().trim().min(1).max(4000),
        })
        .strict(),
    );
    return json(await addRenewalComment(user.id, body.cycleId, body.body), 201);
  });
}
export async function DELETE(request: Request) {
  return api(request, "write", async (user) => {
    const body = await input(
      request,
      z
        .object({
          id: z.string().min(1).max(150),
          revision: z.string().max(100),
        })
        .strict(),
    );
    return json(await removeRenewal(user.id, body.id, body.revision));
  });
}
