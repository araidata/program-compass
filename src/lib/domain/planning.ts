import { defaultMethodValues, type MethodValues } from "./methods";
import {
  productOptionsInput,
  parsePeriod,
  type ProductOption,
} from "./improvements";
import { z } from "zod";
export type FieldValue =
  string | number | boolean | null | string[] | ProductOption[];
const id = z.string().min(1).max(100);
/** A title can establish accountability before a named person is assigned. */
export function planningAccountability(
  values: Record<string, FieldValue>,
  people: { id: string; label: string }[],
): string | null {
  const person = people.find((p) => p.id === values.ownerId)?.label;
  const title =
    typeof values.accountableTitle === "string"
      ? values.accountableTitle.trim()
      : "";
  return [person, title].filter(Boolean).join(" · ") || null;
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
      source: optionalText,
      functionId: id,
      ownerId: id.nullable(),
      active: z.boolean(),
      capabilityIds: ids,
      positionIds: ids,
      requirementIds: ids,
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
      status: z.enum([
        "open",
        "in-progress",
        "resolved",
        "risk-accepted",
        "deferred",
      ]),
      risk: z
        .enum(["Critical", "High", "Moderate", "Low", "Not Assessed"])
        .default("Not Assessed"),
      capabilityIds: ids,
      requirementIds: ids,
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
      accountableTitle: z
        .string()
        .trim()
        .max(150)
        .nullable()
        .optional()
        .transform((v) => v ?? ""),
      title,
      description: optionalText,
      justification: optionalText,
      outcomes: optionalText,
      deferral: optionalText,
      ownerId: id.nullable(),
      investmentState: z.enum(["proposed", "approved"]),
      status: z
        .enum([
          "proposed",
          "planned",
          "in-progress",
          "blocked",
          "completed",
          "deferred",
          "on-hold",
          "cancelled",
        ])
        .transform((v) => (v === "on-hold" ? "blocked" : v)),
      priority: z.number().int().min(1).max(5),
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
      startDate: date,
      endDate: date,
      effortHours: measure,
      oneTimeCost: money,
      recurringCost: money,
      currency,
      capabilityIds: ids,
      issueIds: ids,
      objectiveIds: ids,
      requirementIds: ids,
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
      "Enhancement capabilities must be linked capabilities",
    ),
  technology: z
    .object({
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
      requirementIds: ids,
      responsibilityIds: ids,
      dependencyIds: ids,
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
    teamId: id,
    role: z.string().trim().max(100).default(""),
    hours: z.number().finite().gt(0).max(1e8),
    startDate: date,
    endDate: date,
    notes: text,
  })
  .strict()
  .refine(
    (v) => !v.startDate || !v.endDate || v.endDate >= v.startDate,
    "Effort end precedes start",
  );
export type TeamEffort = z.infer<typeof teamEffortInput>;
export const teamEffortsInput = z
  .array(teamEffortInput)
  .max(100)
  .refine(
    (v) =>
      new Set(v.map((e) => `${e.teamId}|${e.role.toLowerCase()}`)).size ===
      v.length,
    "Each team and role can appear once per improvement",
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
    people: { id: string; label: string }[];
    functions: { id: string; label: string }[];
    teams?: { id: string; label: string; active: boolean }[];
    positions: { id: string; label: string }[];
    capabilities: {
      id: string;
      label: string;
      current: number | null;
      target: number | null;
      applicable: boolean;
      pillars: string[];
    }[];
    requirements: { id: string; label: string }[];
    objectives: { id: string; label: string }[];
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
  methods: MethodValues = defaultMethodValues,
) {
  if (current === null) return null;
  const uplift = Math.max(
    0,
    ...rows
      .filter(
        (r) =>
          r.kind === "initiative" &&
          (!(methods.projectionRequiresApproval ?? true) ||
            r.values.investmentState === "approved") &&
          (methods.projectionStatuses ?? ["planned", "in-progress"]).some(
            (s) => s === r.values.status,
          ) &&
          typeof r.values.endDate === "string" &&
          r.values.endDate <= asOf,
      )
      .flatMap(
        (r) =>
          r.uplifts
            ?.filter((u) => u.capabilityId === capabilityId)
            .map((u) => u.uplift) ?? [],
      ),
  );
  return Math.max(
    current,
    Math.min(methods.projectionCap ?? 5, 5, current + uplift),
  );
}
