import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { budgetLineInput } from "@/lib/domain/budgets";
import {
  createBudgetPlan,
  saveBudgetLine,
  deleteBudgetLine,
  deleteBudgetPlan,
  loadBudgets,
  saveStaffing,
  deleteStaffing,
  orderStaffing,
} from "@/lib/server/budgets";
const staffingKind = z.enum(["position", "reclass"]);
export async function GET(request: Request) {
  return api(request, "read", async () => json(await loadBudgets()));
}
export async function POST(request: Request) {
  return api(request, "write", async (user) => {
    const body = await input(
      request,
      z.discriminatedUnion("operation", [
        z
          .object({
            operation: z.literal("plan"),
            startYear: z.number().int().min(2000).max(2199),
            copyFrom: z.string().min(1).max(150).optional(),
            percent: z.number().min(-90).max(500).optional(),
          })
          .strict(),
        z
          .object({
            operation: z.literal("save"),
            values: budgetLineInput,
            createId: z.uuid().optional(),
            carriedFrom: z.string().min(1).max(150).optional(),
          })
          .strict(),
        z
          .object({
            operation: z.literal("delete-plan"),
            id: z.string().min(1).max(150),
            revision: z.iso.datetime(),
          })
          .strict(),
        z
          .object({
            operation: z.literal("delete"),
            id: z.string().min(1).max(150),
            revision: z.iso.datetime(),
          })
          .strict(),
        z
          .object({
            operation: z.literal("staffing-save"),
            kind: staffingKind,
            values: z.record(z.string(), z.unknown()),
          })
          .strict(),
        z
          .object({
            operation: z.literal("staffing-delete"),
            kind: staffingKind,
            id: z.string().min(1).max(150),
          })
          .strict(),
        z
          .object({
            operation: z.literal("staffing-order"),
            kind: staffingKind,
            planId: z.string().min(1).max(150),
            ids: z.array(z.string().min(1).max(150)).max(500),
          })
          .strict(),
      ]),
    );
    let id: string | undefined;
    if (body.operation === "plan")
      id = await createBudgetPlan(
        user.id,
        body.startYear,
        body.copyFrom
          ? { planId: body.copyFrom, percent: body.percent ?? 0 }
          : undefined,
      );
    if (body.operation === "save")
      id = await saveBudgetLine(
        user.id,
        body.values,
        undefined,
        body.createId,
        body.carriedFrom,
      );
    if (body.operation === "delete")
      await deleteBudgetLine(user.id, body.id, body.revision);
    if (body.operation === "delete-plan")
      await deleteBudgetPlan(user.id, body.id, body.revision);
    if (body.operation === "staffing-save")
      id = await saveStaffing(user.id, body.kind, body.values);
    if (body.operation === "staffing-delete")
      await deleteStaffing(user.id, body.kind, body.id);
    if (body.operation === "staffing-order")
      await orderStaffing(user.id, body.kind, body.planId, body.ids);
    return json({ id, ...(await loadBudgets()) });
  });
}
