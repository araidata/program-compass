import { z } from "zod";
import { maturityLevels, MAX_LEVEL } from "./maturity";
const ordinal = z.number().int().min(1).max(5);
export const methodValuesSchema = z
  .object({
    levels: z
      .array(
        z
          .object({
            level: z.number().int().min(0).max(MAX_LEVEL),
            name: z.string().trim().min(1).max(60),
            definition: z.string().trim().min(1).max(1000),
          })
          .strict(),
      )
      .min(6)
      .max(maturityLevels.length)
      // Terminology changed, but saved approved scales retain their original text.
      // Normalize only the equivalent noun in memory, then enforce the approved definitions.
      .transform((levels) =>
        levels.map((level) => ({
          ...level,
          definition: level.definition.replace(/\bcapability\b/g, "domain"),
        })),
      )
      .refine(
        (v) =>
          v.every(
            (l, i) =>
              l.level === i &&
              l.name === maturityLevels[i].name &&
              l.definition === maturityLevels[i].definition,
          ),
        "Use the approved maturity definitions",
      ),
    reviewDueMonths: z.number().int().min(1).max(120),
    reviewOverdueMonths: z.number().int().min(1).max(240),
    readinessDefended: ordinal,
    readinessPartial: ordinal,
    // Older saved versions omitted this field and implicitly capped projection at 5.
    // New current methods explicitly supply MAX_LEVEL below.
    projectionCap: z.number().int().min(1).max(MAX_LEVEL).default(5),
    projectionRequiresApproval: z.boolean().default(true),
    projectionStatuses: z
      .array(z.enum(["planned", "in-progress", "blocked"]))
      .min(1)
      .max(3)
      .refine((v) => new Set(v).size === v.length)
      .default(["planned", "in-progress"]),
    planStartYear: z.number().int().min(2000).max(2200),
    currency: z.string().regex(/^[A-Z]{3}$/),
    fiscalStartMonth: z.number().int().min(1).max(12),
    salaryEscalation: z.number().finite().min(-100).max(100),
    licensingEscalation: z.number().finite().min(-100).max(100),
  })
  .strict()
  .refine(
    (v) =>
      v.projectionCap < v.levels.length &&
      v.reviewDueMonths < v.reviewOverdueMonths &&
      v.readinessPartial < v.readinessDefended,
    "Overdue must follow due; defended must exceed partial; projection cap must fit the versioned scale",
  );
export type MethodValues = z.infer<typeof methodValuesSchema>;
export type Methods = {
  id: string;
  values: MethodValues;
  basis: string;
  effectiveDate: string;
  provisional: boolean;
  createdAt: string;
};
export const defaultMethodValues: MethodValues = {
  levels: maturityLevels.map((l) => ({ ...l })),
  reviewDueMonths: 6,
  reviewOverdueMonths: 12,
  readinessDefended: 3,
  readinessPartial: 2,
  projectionCap: MAX_LEVEL,
  projectionRequiresApproval: true,
  projectionStatuses: ["planned", "in-progress"],
  planStartYear: 2027,
  currency: "USD",
  fiscalStartMonth: 10,
  salaryEscalation: 0,
  licensingEscalation: 0,
};
export const defaultMethods: Methods = {
  id: "strategic-planning-2026-12-05-pioneering",
  values: defaultMethodValues,
  basis:
    "Owner-approved 0–6 domain maturity scale; editable organizational planning estimates. Zero escalation means no assumed change, not a market forecast.",
  effectiveDate: "2026-12-05",
  provisional: true,
  createdAt: "2026-12-05T00:00:00.000Z",
};
export const methodInput = z
  .object({
    values: methodValuesSchema,
    basis: z.string().trim().min(1).max(4000),
    effectiveDate: z.iso.date(),
    provisional: z.boolean(),
    revision: z.string().min(1).max(100),
  })
  .strict();
