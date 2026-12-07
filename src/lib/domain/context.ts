import { improvementStage } from "./improvements";
import { z } from "zod";
import type { PlanningData, PlanningRow } from "./planning";
import { improvementLabor, parsePeriod } from "./improvements";
const text = z.string().trim().max(4000);
/** Narrative fields are optional: blank or null is stored as an empty string. */
const optionalText = text.nullable().transform((v) => v ?? "");
const ids = z
  .array(z.string().min(1).max(100))
  .max(200)
  .refine((v) => new Set(v).size === v.length, "Duplicate links");
export const profileInput = z
  .object({
    mission: text.nullable(),
    sector: text.nullable(),
    criticalServices: text.nullable(),
    dependencies: text.nullable(),
    publicSafetyImpact: text.nullable(),
    regulatoryDrivers: text.nullable(),
    complexityNotes: text.nullable(),
    assistantContext: text.nullable().optional(),
  })
  .strict();
export const objectiveStatuses = {
  "not-started": "Not Started",
  planning: "Planning",
  "in-progress": "In Progress",
  achieved: "Achieved",
  deferred: "Deferred",
} as const;
export const objectiveInput = z
  .object({
    title: z.string().trim().min(1).max(150),
    rationale: optionalText,
    priority: z.number().int().min(1).max(5).nullable().default(null),
    desiredOutcome: optionalText.default(""),
    targetPeriod: text
      .nullable()
      .default(null)
      .refine(
        (v) => !v || parsePeriod(v) !== null,
        "Use a period like Q1 2027 or FY2028",
      ),
    lifecycleStatus: z
      .enum(
        Object.keys(objectiveStatuses) as [
          keyof typeof objectiveStatuses,
          ...(keyof typeof objectiveStatuses)[],
        ],
      )
      .default("not-started"),
    outcomeConfirmation: optionalText.default(""),
    ownerId: z.string().min(1).max(100).nullable(),
    active: z.boolean(),
    capabilityIds: ids,
    deficiencyIds: ids.default([]),
    initiativeIds: ids.optional(),
  })
  .strict()
  .refine(
    (v) =>
      v.lifecycleStatus !== "achieved" ||
      (!!v.desiredOutcome.trim() && !!v.outcomeConfirmation.trim()),
    "Confirm the desired outcome before marking an objective achieved",
  );
export const threatInput = z
  .object({
    title: z.string().trim().min(1).max(150),
    scenario: optionalText,
    likelihood: z.number().int().min(1).max(5).nullable(),
    impact: z.number().int().min(1).max(5).nullable(),
    basis: optionalText,
    active: z.boolean(),
    objectiveIds: ids,
    capabilityIds: ids,
  })
  .strict();
export const contextInput = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("profile"),
      values: profileInput,
      revision: z.string().optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("objective"),
      values: objectiveInput,
      revision: z.string().optional(),
    })
    .strict(),
]);
export type Profile = z.infer<typeof profileInput> & {
  id: string;
  revision: string;
};
export type Objective = z.infer<typeof objectiveInput> & {
  id: string;
  revision: string;
};
export type Threat = z.infer<typeof threatInput> & {
  id: string;
  revision: string;
};
export type ContextData = {
  profile: Profile | null;
  objectives: Objective[];
  threats: Threat[];
  positions: { id: string; title: string }[];
};
export function objectiveCapabilities(objective: Objective) {
  return [...new Set(objective.capabilityIds)];
}

const links = (v: PlanningRow["values"][string]) =>
  Array.isArray(v) ? (v as string[]) : [];
/** Confirmed resolution is independent of delivery; cancelled work provides no coverage. */
/**
 * Remediation state from linked improvements. Linking proposed work does not mean
 * remediation is under way; only in-progress, blocked or completed work does.
 */
export function deficiencyCoverage(issue: PlanningRow, rows: PlanningRow[]) {
  if (issue.values.status === "resolved") return "Resolved";
  if (issue.values.status === "deferred") return "Risk accepted";
  const work = rows.filter(
    (r) =>
      r.kind === "initiative" &&
      (links(issue.values.initiativeIds).includes(r.id) ||
        links(r.values.issueIds).includes(issue.id)) &&
      r.values.status !== "cancelled",
  );
  const stages = work.map((r) => improvementStage(r.values));
  if (stages.some((s) => ["in-progress", "blocked", "completed"].includes(s)))
    return "Remediation under way";
  if (stages.includes("approved")) return "Remediation approved";
  if (stages.includes("planned")) return "Remediation planned";
  if (stages.includes("proposed")) return "Improvement proposed";
  if (work.length) return "Improvement deferred";
  return "Unaddressed";
}

/** Direct attribution alone contributes to objective delivery. Related work is context only. */
export function objectiveDelivery(
  objective: Objective,
  planning: PlanningData | null,
  today: string,
  fiscalStartMonth = 1,
) {
  const rows = planning?.rows ?? [];
  const deficiencies = rows.filter(
    (r) =>
      r.kind === "issue" &&
      (objective.deficiencyIds?.includes(r.id) ||
        links(r.values.capabilityIds).some((id) =>
          objective.capabilityIds.includes(id),
        )),
  );
  const direct = rows.filter(
    (r) =>
      r.kind === "initiative" &&
      links(r.values.objectiveIds).includes(objective.id),
  );
  const indirect = rows.filter(
    (r) =>
      r.kind === "initiative" &&
      !direct.includes(r) &&
      (links(r.values.capabilityIds).some((id) =>
        objective.capabilityIds.includes(id),
      ) ||
        links(r.values.issueIds).some((id) =>
          deficiencies.some((d) => d.id === id),
        )),
  );
  const delivery = direct.filter(
    (r) => !["cancelled", "deferred"].includes(String(r.values.status)),
  );
  const completed = delivery.filter(
    (r) => r.values.status === "completed",
  ).length;
  const hours = (r: PlanningRow) =>
    improvementLabor({
      teamEfforts: r.teamEfforts,
      effortHours:
        typeof r.values.effortHours === "number" ? r.values.effortHours : null,
    }).totalHours;
  const committed = delivery.filter(
    (r) => r.values.investmentState === "approved",
  );
  const knownHours = committed.reduce((sum, r) => sum + (hours(r) ?? 0), 0);
  const missingHours = committed.filter((r) => hours(r) === null).length;
  const remaining = delivery.filter((r) => r.values.status !== "completed");
  const target = parsePeriod(objective.targetPeriod, fiscalStartMonth);
  const health =
    objective.lifecycleStatus === "achieved"
      ? "Outcome confirmed"
      : objective.lifecycleStatus === "deferred"
        ? "Deferred"
        : remaining.some((r) => r.values.status === "blocked")
          ? "Blocked"
          : (target && target.end < today) ||
              remaining.some(
                (r) =>
                  typeof r.values.endDate === "string" &&
                  r.values.endDate < today,
              )
            ? "Overdue"
            : remaining.some(
                  (r) =>
                    target &&
                    typeof r.values.endDate === "string" &&
                    r.values.endDate > target.end,
                )
              ? "Schedule conflict"
              : delivery.length > 0 && completed === delivery.length
                ? "Awaiting outcome confirmation"
                : "Not assessed";
  return {
    direct,
    indirect,
    deficiencies,
    completed,
    total: delivery.length,
    percent: delivery.length
      ? Math.round((completed / delivery.length) * 100)
      : null,
    knownHours,
    missingHours,
    committedCount: committed.length,
    health,
  };
}
