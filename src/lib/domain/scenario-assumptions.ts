import { z } from "zod";
import { planningBoundarySchema } from "./planning-boundary";

export const schedulingAssumptions = z
  .object({
    productiveHours: z
      .number()
      .finite()
      .positive()
      .max(8784)
      .nullable()
      .default(null),
    operationalMultiplier: z.number().finite().min(0).max(10).default(1),
    positionHours: z
      .record(
        z.string().min(1).max(150),
        z.number().finite().positive().max(8784),
      )
      .default({}),
    teamKinds: z
      .record(
        z.string().min(1).max(150),
        z.enum(["managed", "external", "vendor"]),
      )
      .default({}),
    improvements: z
      .record(
        z.string().min(1).max(150),
        z
          .object({
            earliestStart: z.iso.date().nullable().default(null),
            priority: z.number().int().min(1).max(5).nullable().default(null),
            fixed: z.boolean().default(false),
            deferred: z.boolean().default(false),
            effortMultiplier: z.number().finite().positive().max(10).default(1),
          })
          .strict(),
      )
      .default({}),
  })
  .strict();

/** Serialized in the existing flat finance exchange envelope; no copied source records. */
export const scenarioAssumptions = z
  .object({
    planningBoundary: planningBoundarySchema.optional(),
    horizonYears: z.number().int().min(1).max(5).optional(),
    /** Existing commitments remain tracked; new requests can have a separate limit. */
    fundingLimitBasis: z.enum(["total-plan", "new-investment"]).optional(),
    scheduling: schedulingAssumptions.default(() =>
      schedulingAssumptions.parse({}),
    ),
    /** People added to an existing title, in this scenario only. */
    addedPeople: z
      .array(
        z
          .object({
            id: z.string().min(1).max(100),
            positionId: z.string().min(1).max(150),
            count: z.number().int().min(1).max(20),
            startDate: z.iso.date(),
          })
          .strict(),
      )
      .max(100)
      .optional(),
    /** Objectives this scenario does before any other work. */
    firstObjectives: z.array(z.string().min(1).max(150)).max(1000).optional(),
    // Legacy budget selection (before automatic Annual Budget coverage). Kept only so
    // older scenarios and captures still parse; calculations no longer read it.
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

export function scenarioHorizon(scenario: {
  assumptions?: string | number | boolean | null;
}) {
  return readScenarioAssumptions(scenario.assumptions).horizonYears ?? 5;
}

/**
 * Scenarios inherit capacity and effort from Settings, Workforce and the Roadmap.
 * Scenario decisions are "not in this plan period" (deferred) and priority, so
 * alternative plans can order work differently. Other stored overrides from older
 * scenarios stay readable but are no longer applied.
 */
export function planScheduling(
  value: ScenarioAssumptions["scheduling"],
): ScenarioAssumptions["scheduling"] {
  return schedulingAssumptions.parse({
    improvements: Object.fromEntries(
      Object.entries(value.improvements)
        .filter(([, v]) => v.deferred || v.priority != null)
        .map(([id, v]) => [
          id,
          { deferred: v.deferred, priority: v.priority ?? null },
        ]),
    ),
  });
}
