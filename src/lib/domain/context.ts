import { laborResourceId } from "./labor";
import { improvementStage } from "./improvements";
import { z } from "zod";
import type { CapacityData } from "./capacity";
import type { PlanningData, PlanningRow } from "./planning";
import {
  improvementFromRow,
  improvementLabor,
  improvementOperations,
  parsePeriod,
} from "./improvements";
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
    responsibleTeamId: z.string().min(1).max(100).nullable().optional(),
    completionStatement: optionalText.optional(),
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
/** Current writes exclude relationships retained only for historical exchange. */
export const objectiveWriteInput = z
  .object(objectiveInput.shape)
  .omit({ ownerId: true, capabilityIds: true })
  .strict()
  .refine(
    (v) =>
      v.lifecycleStatus !== "achieved" ||
      (!!v.desiredOutcome.trim() && !!v.outcomeConfirmation.trim()),
    "Confirm the desired outcome before marking an objective achieved",
  );
const linkId = z.string().min(1).max(100);
/**
 * Objectives and Domains relate through Initiatives (and deficiencies), so a
 * link edited from either side adds or removes the Domain on an Initiative.
 */
export const initiativeDomainLinks = z
  .array(
    z
      .object({
        initiativeId: linkId,
        capabilityId: linkId,
        linked: z.boolean(),
      })
      .strict(),
  )
  .max(200);
export const domainLinksInput = z
  .object({
    initiativeDomains: initiativeDomainLinks.default([]),
    objectiveDeficiencies: z
      .array(
        z
          .object({
            objectiveId: linkId,
            deficiencyId: linkId,
            linked: z.boolean(),
          })
          .strict(),
      )
      .max(200)
      .default([]),
  })
  .strict();
export type DomainLinks = z.infer<typeof domainLinksInput>;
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
      values: objectiveWriteInput,
      revision: z.string().optional(),
      initiativeDomains: initiativeDomainLinks.optional(),
      /** Deficiencies added or removed, applied to values.deficiencyIds. */
      objectiveDeficiencies: z
        .array(z.object({ deficiencyId: linkId, linked: z.boolean() }).strict())
        .max(200)
        .optional(),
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
export function objectiveCapabilities(
  objective: Pick<Objective, "id">,
  planning: PlanningData | null = null,
) {
  return [
    ...new Set(
      (planning?.rows ?? [])
        .filter(
          (r) =>
            r.kind === "initiative" &&
            links(r.values.objectiveIds).includes(objective.id),
        )
        .flatMap((r) => links(r.values.capabilityIds)),
    ),
  ];
}

const links = (v: PlanningRow["values"][string]) =>
  Array.isArray(v) ? (v as string[]) : [];

type PlanningOrganization = Pick<PlanningData, "options"> | null | undefined;

/** The picker stores a pillar key; labor pools reference the saved team or pillar ID. */
export function resourceInScope(
  id: unknown,
  planning: PlanningOrganization,
  scope: string | null,
) {
  if (scope === null) return true;
  if (typeof id !== "string" || !planning) return false;
  const { pillars, teams } = planning.options;
  if (id.startsWith("pillar:"))
    return (
      pillars?.some((p) => p.id === id.slice(7) && p.key === scope) ?? false
    );
  const team = teams?.find((t) => t.id === id);
  return team?.pillarId
    ? (pillars?.some((p) => p.id === team.pillarId && p.key === scope) ?? false)
    : team?.pillar === scope;
}

export function positionInScope(
  id: unknown,
  planning: PlanningOrganization,
  scope: string | null,
) {
  if (scope === null) return true;
  const position = planning?.options.positions.find((p) => p.id === id);
  return (
    !!position &&
    resourceInScope(
      position.teamId ??
        (position.pillarId ? `pillar:${position.pillarId}` : null),
      planning,
      scope,
    )
  );
}

export function initiativeInScope(
  row: PlanningRow,
  planning: PlanningOrganization,
  scope: string | null,
) {
  if (scope === null) return true;
  return (
    resourceInScope(row.values.teamId, planning, scope) ||
    (row.teamEfforts ?? []).some(
      (e) =>
        resourceInScope(laborResourceId(e), planning, scope) ||
        positionInScope(e.positionId, planning, scope),
    ) ||
    [row.values.ownerId, ...links(row.values.positionIds)].some((id) =>
      positionInScope(id, planning, scope),
    )
  );
}

export function objectiveInScope(
  objective: Objective,
  planning: PlanningData | null | undefined,
  scope: string | null,
) {
  return (
    scope === null ||
    resourceInScope(objective.responsibleTeamId, planning, scope) ||
    !!planning?.rows.some(
      (r) =>
        r.kind === "initiative" &&
        links(r.values.objectiveIds).includes(objective.id) &&
        initiativeInScope(r, planning, scope),
    )
  );
}

/** A responsibility has a saved owning function; Domains describe the service it supports. */
export function planningRowInScope(
  row: PlanningRow,
  planning: PlanningOrganization,
  scope: string | null,
  domainIds: Set<string>,
) {
  if (scope === null) return true;
  if (row.kind === "initiative") return initiativeInScope(row, planning, scope);
  if (row.kind === "responsibility")
    return resourceInScope(row.values.functionId, planning, scope);
  if (
    row.kind === "technology" &&
    [row.values.owningDepartmentId, row.values.payingDepartmentId].some((id) =>
      resourceInScope(id, planning, scope),
    )
  )
    return true;
  if (positionInScope(row.values.ownerId, planning, scope)) return true;
  return links(row.values.capabilityIds).some((id) => domainIds.has(id));
}

/** Work belongs to its owning service. Capacity and skills belong to the assigned position. */
export function capacityDataInScope(
  data: CapacityData,
  planning: PlanningData | null | undefined,
  scope: string | null,
  responsibilities: PlanningRow[],
) {
  const active = new Set(responsibilities.map((r) => r.id));
  const owned = new Set(
    responsibilities
      .filter((r) => resourceInScope(r.values.functionId, planning, scope))
      .map((r) => r.id),
  );
  return {
    ...data,
    rows: data.rows.filter((r) => {
      if (r.kind === "skill")
        return positionInScope(r.values.positionId, planning, scope);
      const responsibilityId = String(r.values.responsibilityId);
      if (r.kind === "assignment")
        return (
          active.has(responsibilityId) &&
          positionInScope(r.values.positionId, planning, scope)
        );
      return owned.has(responsibilityId);
    }),
  };
}

/** Detailed demand supersedes summary fields; membership alone never supplies hours. */
export function initiativeLaborInScope(
  row: PlanningRow,
  planning: PlanningOrganization,
  scope: string | null,
) {
  const imp = improvementFromRow(row);
  const labor = improvementLabor(imp);
  const lines = labor.lines.filter((l) =>
    resourceInScope(l.teamId, planning, scope),
  );
  const operations = improvementOperations(imp);
  return {
    lines,
    totalHours:
      labor.totalHours === null
        ? null
        : lines.reduce((sum, l) => sum + l.hours, 0),
    monthlyHours: operations.length
      ? operations
          .filter((l) => resourceInScope(l.teamId, planning, scope))
          .reduce((sum, l) => sum + l.hours, 0)
      : null,
  };
}

/** Display the saved team, direct-pillar and named-position relationships. */
export function initiativeResources(
  rows: PlanningRow[],
  positions: PlanningData["options"]["positions"] = [],
) {
  const work = rows.filter((r) => r.kind === "initiative");
  const positionIds = [
    ...new Set(
      work.flatMap((r) => [
        ...links(r.values.positionIds),
        ...(typeof r.values.ownerId === "string" ? [r.values.ownerId] : []),
        ...(r.teamEfforts ?? []).flatMap((e) =>
          e.positionId ? [e.positionId] : [],
        ),
      ]),
    ),
  ];
  const teamIds = [
    ...new Set([
      ...work.flatMap((r) =>
        r.teamEfforts?.length
          ? r.teamEfforts.flatMap((e) => (e.teamId ? [e.teamId] : []))
          : typeof r.values.teamId === "string"
            ? [r.values.teamId]
            : [],
      ),
      ...positions
        .filter((p) => positionIds.includes(p.id))
        .flatMap((p) => (p.teamId ? [p.teamId] : [])),
    ]),
  ];
  const roles = [
    ...new Set(
      work.flatMap((r) =>
        (r.teamEfforts ?? []).flatMap((e) =>
          e.role.trim() ? [e.role.trim()] : [],
        ),
      ),
    ),
  ];
  const pillarIds = [
    ...new Set(
      work.flatMap((r) =>
        (r.teamEfforts ?? []).flatMap((e) => (e.pillarId ? [e.pillarId] : [])),
      ),
    ),
  ];
  return { positionIds, teamIds, pillarIds, roles };
}

/** The same derivation applies to current records and retained capture inputs. */
export function domainResources(
  capabilityId: string,
  planning: PlanningData | null,
) {
  return initiativeResources(
    (planning?.rows ?? []).filter(
      (r) =>
        r.kind === "initiative" &&
        !["cancelled", "deferred"].includes(String(r.values.status)) &&
        links(r.values.capabilityIds).includes(capabilityId),
    ),
    planning?.options.positions,
  );
}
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
  if (stages.includes("proposed")) return "Initiative proposed";
  if (work.length) return "Initiative deferred";
  return "Unaddressed";
}

/** Direct attribution alone contributes to objective delivery. Related work is context only. */
export function objectiveDelivery(
  objective: Objective,
  planning: PlanningData | null,
  today: string,
  fiscalStartMonth = 1,
  schedule?: {
    id: string;
    start: string | null;
    end: string | null;
    basis?: string;
  }[],
  scope: string | null = null,
) {
  const rows = planning?.rows ?? [];
  const capabilityIds = objectiveCapabilities(objective, planning);
  const deficiencies = rows.filter(
    (r) =>
      r.kind === "issue" &&
      (objective.deficiencyIds?.includes(r.id) ||
        links(r.values.capabilityIds).some((id) => capabilityIds.includes(id))),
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
      (links(r.values.capabilityIds).some((id) => capabilityIds.includes(id)) ||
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
    initiativeLaborInScope(r, planning, scope).totalHours;
  const committed = delivery.filter(
    (r) => r.values.investmentState === "approved",
  );
  const knownHours = committed.reduce((sum, r) => sum + (hours(r) ?? 0), 0);
  const missingHours = committed.filter((r) => hours(r) === null).length;
  const resourceHours = delivery.reduce((sum, r) => sum + (hours(r) ?? 0), 0);
  const missingResourceHours = delivery.filter((r) => hours(r) === null).length;
  const dates = delivery.map((r) => {
    if (schedule) {
      const timing = schedule.find((s) => s.id === r.id);
      return timing &&
        timing.basis !== "Desired" &&
        timing.basis !== "Unscheduled"
        ? timing
        : { start: null, end: null };
    }
    return {
      start: typeof r.values.startDate === "string" ? r.values.startDate : null,
      end: typeof r.values.endDate === "string" ? r.values.endDate : null,
    };
  });
  const starts = dates.flatMap((d) => (d.start ? [d.start] : [])).sort();
  const ends = dates.flatMap((d) => (d.end ? [d.end] : [])).sort();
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
    capabilityIds,
    resources: initiativeResources(delivery, planning?.options?.positions),
    resourceHours,
    missingResourceHours,
    startDate: starts[0] ?? null,
    endDate: ends.length === delivery.length ? (ends.at(-1) ?? null) : null,
    unscheduledCount: dates.filter((d) => !d.start || !d.end).length,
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
