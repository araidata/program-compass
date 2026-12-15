import { readCycle } from "@/lib/server/snapshots";
import { api } from "@/lib/server/api";
import { loadBudgets, loadBudgetRelease } from "@/lib/server/budgets";
import { budgetWorkbook } from "@/lib/domain/budget-export";
import { loadSpending } from "@/lib/server/budget-spending";
import { HttpError } from "@/lib/server/errors";
export async function GET(request: Request) {
  return api(request, "read", async () => {
    const release = new URL(request.url).searchParams.get("release");
    const cycleId = new URL(request.url).searchParams.get("cycle");
    const captured = cycleId
      ? (await readCycle(cycleId)).dataset?.finance?.annualBudgets
      : null;
    if (cycleId && !captured)
      throw new HttpError(409, "Budget data unavailable in this capture");
    const data =
        captured ??
        (release ? await loadBudgetRelease(release) : await loadBudgets()),
      id = new URL(request.url).searchParams.get("plan"),
      plan = data.plans.find((p) => p.id === id);
    if (!plan) throw new HttpError(404, "Annual budget not found");
    const live = !captured && !release;
    const book = await budgetWorkbook(
      data,
      plan.id,
      live ? await loadSpending() : undefined,
    );
    return new Response(new Uint8Array(book), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Annual-Budget-${plan.label}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
