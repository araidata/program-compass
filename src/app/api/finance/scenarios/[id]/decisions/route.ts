import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { itemInput, budgetInput } from "@/lib/domain/finance";
import { assumptionsText } from "@/lib/domain/scenario-assumptions";
import { saveScenarioDecisions } from "@/lib/server/finance";
const schema = z
  .object({
    revision: z.string(),
    assumptions: assumptionsText,
    items: z.array(itemInput).max(10000),
    budgets: z.array(budgetInput).max(5),
  })
  .strict();
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return api(request, "write", async (user) =>
    json(
      await saveScenarioDecisions(
        user.id,
        (await context.params).id,
        // One item per improvement: a real programme exceeds the default 16 KB body.
        await input(request, schema, 2_000_000),
      ),
    ),
  );
}
