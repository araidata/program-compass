import { z } from "zod";

/** Serialized in the existing flat finance exchange envelope; no copied source records. */
export const scenarioAssumptions = z
  .object({
    budgetYears: z
      .record(z.string().min(1).max(150), z.number().int().min(2000).max(2200))
      .default({}),
    perspective: z.enum(["requested", "approved"]).default("requested"),
    budgetIds: z.array(z.string().min(1).max(150)).max(10000).default([]),
    excludedRenewalIds: z
      .array(z.string().min(1).max(150))
      .max(10000)
      .default([]),
  })
  .strict();
export type ScenarioAssumptions = z.infer<typeof scenarioAssumptions>;
export const assumptionsText = z
  .string()
  .max(1000000)
  .refine((value) => {
    try {
      return scenarioAssumptions.safeParse(JSON.parse(value)).success;
    } catch {
      return false;
    }
  }, "Invalid scenario assumptions")
  .optional();
export function readScenarioAssumptions(
  value?: string | number | boolean | null,
): ScenarioAssumptions {
  return scenarioAssumptions.parse(value ? JSON.parse(String(value)) : {});
}
