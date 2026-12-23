import { MAX_LEVEL } from "./maturity";
import { plannedMaturity } from "./maturity-projection";
import { defaultMethodValues, type MethodValues } from "./methods";
import {
  productOptionsInput,
  improvementStatuses,
  parsePeriod,
  type ProductOption,
} from "./improvements";
import { z } from "zod";
import { lifecycleKeys } from "./technology";
import { normalizeWebsite } from "./website";
export type FieldValue =
  | string
  | number
  | boolean
  | null
  | string[]
  | ProductOption[]
  | CapabilityOutcome[];
export type CapabilityOutcome = {
  capabilityId: string;
  expectedMaturity: number | null;
  rationale: string;
};
export const capabilityOutcomesInput = z
  .array(
    z
      .object({
        capabilityId: z.string().min(1).max(100),
        expectedMaturity: z.number().int().min(1).max(MAX_LEVEL).nullable(),
        rationale: z.string().trim().max(4000),
      })
      .strict()
      .refine(
        (v) => v.expectedMaturity === null || v.rationale.length > 0,
        "Explain the domain outcome evidence",
      ),
  )
  .max(500)
  .refine(
    (v) => new Set(v.map((x) => x.capabilityId)).size === v.length,
    "Duplicate domain outcomes",
  );
const id = z.string().min(1).max(100);
/** Accountable work resolves through the authoritative position identity. */
export function planningAccountability(
  values: Record<string, FieldValue>,
  positions: { id: string; label: string }[],
): string | null {
  const position = positions.find((p) => p.id === values.ownerId)?.label;
  return position ?? null;
}
const text = z.string().trim().max(4000);
const title = z.string().trim().min(1).max(150);
/** Narrative fields are optional: blank or null is stored as an empty string. */
const optionalText = text.nullable().transform((v) => v ?? "");
const today = () => new Date().toISOString().slice(0, 10);
const ids = z
  .array(id)
  .max(500)
  .refine((v) => new Set(v).size === v.length, "Duplicate relationships");
const date = z.iso.date().nullable();
const measure = z.number().finite().min(0).max(1e10).nullable();
const money = measure;
const currency = z.string().regex(/^[A-Z]{3}$/);
/** A desired period such as "Q1 2027" or "FY2028"; stored in canonical form. */
const period = z
  .string()
  .trim()
  .max(20)
  .nullable()
  .default(null)
  .transform((v) => (v ? v : null))
  .refine(
    (v) => v == null || parsePeriod(v) != null,
    "Use a period like Q1 2027 or FY2028",
  )
  .transform((v) => (v && !/^\d{4}-/.test(v) ? parsePeriod(v)!.label : v));
export const planningKinds = [
  "responsibility",
  "issue",
  "initiative",
  "technology",
] as const;
export type PlanningKind = (typeof planningKinds)[number];
export const planningSchemas = {
  responsibility: z
    .object({
      title,
      description: z
        .string()
        .trim()
        .max(16000)
        .nullable()
        .transform((v) => v ?? ""),
      source: optionalText.default(""),
      functionId: id,
      ownerId: id.nullable(),
      active: z.boolean(),
      capabilityIds: ids,
      positionIds: ids,
    })
    .strict(),
  issue: z
    .object({
      title,
      description: optionalText,
      source: optionalText,
      consequence: optionalText,
      ownerId: id.nullable(),
      openedDate: z.iso
        .date()
        .nullable()
        .transform((v) => v ?? today()),
      dueDate: date,
      status: z.enum(["open", "in-progress", "resolved", "deferred"]),
      risk: z
        .enum(["Critical", "High", "Moderate", "Low", "Not Assessed"])
        .default("Not Assessed"),
      capabilityIds: ids,
      initiativeIds: ids,
      objectiveIds: ids.default([]),
    })
    .strict()
    .refine(
      (v) => !v.dueDate || v.dueDate >= v.openedDate,
      "Due date precedes opened date",
    ),
  initiative: z
    .object({
      title,
      description: optionalText,
      justification: optionalText,
      outcomes: optionalText,
      deferral: optionalText,
      ownerId: id.nullable(),
      investmentState: z.enum(["proposed", "approved"]),
      status: z.enum(improvementStatuses),
      priority: z.number().int().min(1).max(5).nullable().default(null),
      teamId: id.nullable().default(null),
      targetPeriod: period,
      recurringHoursPerMonth: z
        .number()
        .finite()
        .min(-100000)
        .max(100000)
        .nullable()
        .default(null),
      enhancementCapabilityIds: ids.default([]),
      expectedMaturity: z
        .number()
        .int()
        .min(1)
        .max(MAX_LEVEL)
        .nullable()
        .optional(),
      maturityRationale: optionalText.optional(),
      capabilityOutcomes: capabilityOutcomesInput.optional(),
      maturityPrerequisiteIds: ids.optional(),
      startDate: date,
      endDate: date,
      effortHours: measure,
      oneTimeCost: money,
      recurringCost: money,
      currency,
      capabilityIds: ids,
      issueIds: ids,
      objectiveIds: ids,
      positionIds: ids,
      technologyIds: ids,
      dependencyIds: ids,
    })
    .strict()
    .refine(
      (v) => !v.startDate || !v.endDate || v.endDate >= v.startDate,
      "Completion precedes start",
    )
    .refine(
      (v) =>
        v.enhancementCapabilityIds.every((c) => v.capabilityIds.includes(c)),
      "Enhancement domains must be linked domains",
    )
    .refine(
      (v) =>
        (v.capabilityOutcomes ?? []).every((o) =>
          v.capabilityIds.includes(o.capabilityId),
        ),
      "Maturity outcomes must refer to linked domains",
    )
    .transform((v) =>
      v.capabilityIds.length === 1 &&
      v.capabilityOutcomes?.some(
        (o) =>
          o.capabilityId === v.capabilityIds[0] && o.expectedMaturity === null,
      )
        ? { ...v, expectedMaturity: null }
        : v,
    ),
  technology: z
    .object({
      recordType: z
        .enum(["unspecified", "need", "product"])
        .default("unspecified"),
      procurementStatus: z
        .enum(["unknown", "considering", "evaluating", "selected", "purchased"])
        .default("unknown"),
      maintenanceHoursPerMonth: z
        .number()
        .finite()
        .min(0)
        .max(100000)
        .nullable()
        .default(null),
      owningDepartmentId: id.nullable().default(null),
      payingDepartmentId: id.nullable().default(null),
      title,
      vendor: z.string().trim().max(150),
      category: z
        .string()
        .trim()
        .max(150)
        .nullable()
        .transform((v) => v ?? ""),
      description: optionalText,
      source: optionalText,
      alternatives: optionalText,
      decision: z
        .enum([
          "inventory",
          "optimization",
          "expansion",
          "consolidation",
          "replacement",
          "retirement",
          "acquisition",
          "managed-service",
        ])
        .default("inventory"),
      deploymentState: z
        .enum(["unknown", "planned", "pilot", "partial", "deployed", "offline"])
        .default("unknown"),
      retirementDate: date.default(null),
      alternativeIds: ids.default([]),
      deficiencyType: z.enum([
        "technology",
        "underutilization",
        "staffing",
        "process",
        "none",
      ]),
      state: z.enum(["existing", "proposed", "retired"]),
      ownerId: id.nullable(),
      coveragePercent: z.number().finite().min(0).max(100).nullable(),
      utilizationPercent: z.number().finite().min(0).max(100).nullable(),
      startDate: date,
      renewalDate: date,
      annualLicenseCost: money,
      annualOperatingCost: money,
      implementationCost: money,
      productOptions: productOptionsInput.default([]),
      selectedOption: z.string().trim().max(150).nullable().default(null),
      currency,
      capabilityIds: ids,
      responsibilityIds: ids,
      dependencyIds: ids,
      // Optional so older writers (spreadsheets, assistant) leave them unchanged.
      lifecycle: z.enum(lifecycleKeys).optional(),
      adoptionScope: z.string().trim().max(300).optional(),
      costBasis: z.enum(["estimate", "actual"]).optional(),
      websiteUrl: z
        .string()
        .trim()
        .max(500)
        .refine((v) => normalizeWebsite(v) !== null, "Enter a web address")
        .transform((v) => normalizeWebsite(v) ?? "")
        .optional(),
      adoptionUpdatedAt: date.optional(),
      functionIds: ids.optional(),
      initiativeIds: ids.optional(),
    })
    .strict()
    .refine(
      (v) =>
        !v.selectedOption ||
        v.productOptions.some((o) => o.name === v.selectedOption),
      "Selected product must be one of the product options",
    ),
};
/** Hours one team must contribute to an initiative; blank dates inherit the initiative's. */
export const teamEffortInput = z
  .object({
    recurringHoursPerMonth: z
      .number()
      .finite()
      .min(-100000)
      .max(100000)
      .nullable()
      .optional(),
    contributionRole: z
      .enum(["Responsible", "Supporting"])
      .nullable()
      .optional(),
    supportOrder: z.number().int().min(0).nullable().optional(),
    teamId: id.nullable(),
    pillarId: id.nullable().optional(),
    positionId: id.nullable().optional(),
    role: z.string().trim().max(200).default(""),
    hours: z.number().finite().min(0).max(1e8),
    startDate: date,
    endDate: date,
    notes: text,
  })
  .strict()
  .refine(
    (v) => !v.startDate || !v.endDate || v.endDate >= v.startDate,
    "Effort end precedes start",
  )
  .refine(
    (v) => !!v.teamId !== !!v.pillarId,
    "Choose exactly one labor team or pillar",
  );
export type TeamEffort = z.infer<typeof teamEffortInput>;
export const teamEffortsInput = z
  .array(teamEffortInput)
  .max(100)
  .refine(
    (v) =>
      new Set(
        v.map(
          (e) =>
            e.positionId ??
            (e.pillarId ? `pillar:${e.pillarId}` : `team:${e.teamId}`),
        ),
      ).size === v.length,
    "Each position or whole-team estimate can appear once per initiative",
  );
export const planningEnvelope = z
  .object({
    kind: z.enum(planningKinds),
    values: z.unknown(),
    revision: z.string().max(100).optional(),
    teamEfforts: teamEffortsInput.optional(),
  })
  .strict();
export type PlanningRow = {
  estimationEvidence?: {
    workBreakdown: import("./assistant").WorkPackage[];
    stale: boolean;
  };
  id: string;
  kind: PlanningKind;
  revision: string;
  values: Record<string, FieldValue>;
  uplifts?: { capabilityId: string; uplift: number; rationale: string }[];
  teamEfforts?: TeamEffort[];
};
export type PlanningData = {
  rows: PlanningRow[];
  options: {
    functions: { id: string; label: string }[];
    pillars?: {
      id: string;
      label: string;
      key?: string;
      departmentId?: string | null;
    }[];
    teams?: {
      id: string;
      label: string;
      active: boolean;
      name?: string;
      pillar?: string;
      pillarId?: string;
      departmentId?: string | null;
    }[];
    positions: {
      id: string;
      label: string;
      hint?: string;
      status?: string | null;
      pillarId?: string | null;
      teamId?: string | null;
    }[];
    capabilities: {
      id: string;
      label: string;
      current: number | null;
      target: number | null;
      applicable: boolean;
      pillars: string[];
    }[];
    /** Configurable technology functions; absent in older captures. */
    technologyFunctions?: { id: string; label: string }[];
    objectives: {
      id: string;
      label: string;
      /** Optional for older captures, which stored only id and label. */
      targetPeriod?: string | null;
      active?: boolean;
      /** 1–5, 5 highest; optional for older captures. */
      priority?: number | null;
    }[];
  };
};
export function dependencyCycle(
  rows: { id: string; dependencies: string[] }[],
  id: string,
  dependencies: string[],
) {
  const graph = new Map(rows.map((r) => [r.id, r.dependencies]));
  graph.set(id, dependencies);
  const path = new Set<string>();
  const done = new Set<string>();
  function visit(next: string): boolean {
    if (path.has(next)) return true;
    if (done.has(next)) return false;
    path.add(next);
    if ((graph.get(next) ?? []).some(visit)) return true;
    path.delete(next);
    done.add(next);
    return false;
  }
  return visit(id);
}
export function projectedLevel(
  current: number | null,
  rows: PlanningRow[],
  capabilityId: string,
  asOf: string,
  _methods: MethodValues = defaultMethodValues,
) {
  return plannedMaturity(
    [
      {
        id: capabilityId,
        code: "",
        name: "",
        applicable: true,
        currentLevel: current,
        targetLevel: null,
      },
    ],
    rows,
    [{ year: Number(asOf.slice(0, 4)), end: asOf }],
  ).capabilities[0].years[0].projected;
}

/**
 * Improvements without a recorded priority inherit the highest priority of their
 * linked active objectives. Objectives are optional; with none, priority stays unset.
 * Used for ordering only; nothing is written back.
 */
export function withInheritedPriority(planning: PlanningData): PlanningRow[] {
  const objective = new Map(
    (planning.options?.objectives ?? [])
      .filter((o) => o.active !== false && o.priority != null)
      .map((o) => [o.id, o.priority!]),
  );
  if (!objective.size) return planning.rows;
  return planning.rows.map((r) => {
    if (r.kind !== "initiative" || r.values.priority != null) return r;
    const ids = Array.isArray(r.values.objectiveIds)
      ? (r.values.objectiveIds as string[])
      : [];
    const inherited = Math.max(0, ...ids.map((id) => objective.get(id) ?? 0));
    return inherited
      ? { ...r, values: { ...r.values, priority: inherited } }
      : r;
  });
}
