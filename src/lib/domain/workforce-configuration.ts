import { z } from "zod";
import { planningBoundarySchema } from "./planning-boundary";

const hours = z.number().finite().min(0).max(8784).nullable();
export const capacityConfiguration = z
  .object({
    gross_hours: hours,
    holidays: hours,
    vacation: hours,
    sick: hours,
    training: hours,
    administration: hours,
  })
  .strict()
  .refine(
    (v) => productiveHours(v) === null || productiveHours(v)! >= 0,
    "Deductions cannot exceed gross hours",
  );

export function productiveHours(
  c: Record<
    | "gross_hours"
    | "holidays"
    | "vacation"
    | "sick"
    | "training"
    | "administration",
    number | null
  >,
) {
  if (Object.values(c).some((v) => v === null)) return null;
  return (
    c.gross_hours! -
    c.holidays! -
    c.vacation! -
    c.sick! -
    c.training! -
    c.administration!
  );
}

export const workforceConfigurationSchema = z
  .object({
    capacity: capacityConfiguration,
    defaultPlanningBoundary: planningBoundarySchema.optional(),
    budget: z.record(
      z.string(),
      z.union([z.string(), z.number().finite(), z.boolean(), z.null()]),
    ),
    // Existing organizational configuration retained during retirement of the
    // duplicate source planning model. It creates no positions or forecasts.
    context: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();
export type WorkforceConfiguration = z.infer<
  typeof workforceConfigurationSchema
>;
export const emptyWorkforceConfiguration: WorkforceConfiguration = {
  capacity: {
    gross_hours: null,
    holidays: null,
    vacation: null,
    sick: null,
    training: null,
    administration: null,
  },
  budget: {},
  context: {},
};
