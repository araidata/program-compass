import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { budgetLineInput } from "@/lib/domain/budgets";
import {
  createBudgetPlan,
  saveBudgetLine,
  deleteBudgetLine,
  loadBudgets,
  releaseBudget,
} from "@/lib/server/budgets";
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
          })
          .strict(),
        z
          .object({ operation: z.literal("save"), values: budgetLineInput })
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
            operation: z.literal("release"),
            id: z.string().min(1).max(150),
            revision: z.iso.datetime(),
            status: z.enum(["Draft", "Submitted", "Approved"]),
          })
          .strict(),
      ]),
    );
    let id: string | undefined;
    if (body.operation === "plan")
      id = await createBudgetPlan(user.id, body.startYear);
    if (body.operation === "save")
      id = await saveBudgetLine(user.id, body.values);
    if (body.operation === "delete")
      await deleteBudgetLine(user.id, body.id, body.revision);
    if (body.operation === "release")
      await releaseBudget(user.id, body.id, body.revision, body.status);
    return json({ id, ...(await loadBudgets()) });
  });
}
