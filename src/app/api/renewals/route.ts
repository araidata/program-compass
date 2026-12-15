import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { renewalWrite } from "@/lib/domain/renewals";
import {
  loadRenewals,
  saveRenewal,
  addRenewalComment,
  editRenewalComment,
  acknowledgeRenewalAlert,
  removeRenewal,
  removeRenewalYear,
  removeRenewalHistory,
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
      z.union([
        z
          .object({
            cycleId: z.string().min(1).max(150),
            body: z.string().trim().min(1).max(4000),
          })
          .strict(),
        z
          .object({
            commentId: z.string().min(1).max(150),
            body: z.string().trim().min(1).max(4000),
          })
          .strict(),
        // Dismiss, snooze or restore one alert (months before renewal; 0 = overdue).
        z
          .object({
            cycleId: z.string().min(1).max(150),
            alert: z.number().int().min(0).max(3),
            action: z.enum(["dismissed", "snoozed", "cleared"]),
            until: z.iso.date().nullable(),
          })
          .strict(),
      ]),
    );
    return json(
      "alert" in body
        ? await acknowledgeRenewalAlert(
            user.id,
            body.cycleId,
            body.alert,
            body.action,
            body.until,
          )
        : "commentId" in body
          ? await editRenewalComment(user.id, body.commentId, body.body)
          : await addRenewalComment(user.id, body.cycleId, body.body),
      "commentId" in body ? 200 : 201,
    );
  });
}
export async function DELETE(request: Request) {
  return api(request, "write", async (user) => {
    const body = await input(
      request,
      z.union([
        z
          .object({
            id: z.string().min(1).max(150),
            revision: z.string().max(100),
          })
          .strict(),
        // A whole fiscal year, named by the year it ends.
        z.object({ fiscalYear: z.number().int().min(2000).max(2199) }).strict(),
        // One entry from a renewal's change history (kept in the audit log).
        z.object({ historyId: z.string().min(1).max(150) }).strict(),
      ]),
    );
    return json(
      "historyId" in body
        ? await removeRenewalHistory(user.id, body.historyId)
        : "fiscalYear" in body
          ? await removeRenewalYear(user.id, body.fiscalYear)
          : await removeRenewal(user.id, body.id, body.revision),
    );
  });
}
