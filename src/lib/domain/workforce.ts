import { z } from "zod";
import { Prisma } from "../../generated/prisma/browser";
import { positionStatuses } from "./position-status";

import type { JobGradeView } from "./compensation";
import { positionCompensation } from "./compensation";
const id = z.string().min(1).max(100);
export const positionInput = z
  .object({
    title: z.string().trim().min(1).max(150),
    jobGradeCode: z.string().min(1).max(20).nullable().optional(),
    departmentId: id.nullable().optional(),
    pillarId: id.nullable(),
    status: z.enum(positionStatuses),
    // Status planning fields; none is required to save a position.
    effectiveDate: z.iso.date().nullable().optional(),
    anticipatedFillDate: z.iso.date().nullable().optional(),
    triggerCondition: z.string().trim().max(4000).nullable().optional(),
    managerPositionId: id.nullable().optional(),
    fte: z.number().finite().min(0.01).max(1).multipleOf(0.0001),
    annualCost: z.number().finite().min(0).max(1e10).nullable(),
    annualSalary: z.number().finite().min(0).max(1e10).nullable().optional(),
    benefitsRate: z.number().finite().min(0).max(3).nullable().optional(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    startYear: z.number().int().min(2000).max(2200).nullable(),
    justification: z.string().trim().max(4000).nullable(),
    teamId: id.nullable().optional(),
    productiveHours: z.number().finite().min(0).max(8784).nullable().optional(),
  })
  .strict();
/** A team is an organizational function under a pillar; positions roll up to it. */
export const teamInput = z
  .object({
    name: z.string().trim().min(1).max(150),
    pillarId: id,
    leadPositionId: id.nullable().optional(),
    description: z.string().trim().max(4000),
    active: z.boolean(),
  })
  .strict();
/** Recurring work belongs to one position or a pooled team, never both. */
export const bauInput = z
  .object({
    positionId: id.nullable(),
    teamId: id.nullable().optional(),
    title: z.string().trim().min(1).max(200),
    hoursPerYear: z.number().finite().gt(0).max(99999999.99),
    startDate: z.iso.date().nullable().optional(),
    endDate: z.iso.date().nullable().optional(),
    notes: z.string().trim().max(4000),
    active: z.boolean(),
  })
  .strict()
  .refine(
    (v) => !v.positionId || v.hoursPerYear <= 8784,
    "Position operational work cannot exceed 8784 annual hours",
  )
  .refine(
    (v) => Boolean(v.positionId) !== Boolean(v.teamId),
    "Choose one position or team for operational work",
  )
  .refine(
    (v) => !v.startDate || !v.endDate || v.endDate >= v.startDate,
    "Operational period end precedes start",
  );
export const departmentInput = z
  .object({
    name: z.string().trim().min(1).max(150),
    description: z.string().trim().max(4000),
    leadPositionId: id.nullable().optional(),
  })
  .strict();
export const pillarOrganizationInput = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    departmentId: id.nullable(),
    leadPositionId: id.nullable(),
  })
  .strict();
export const workforceInput = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("department"),
      values: departmentInput,
      revision: z.string().optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("pillar"),
      values: pillarOrganizationInput,
      revision: z.string(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("position"),
      values: positionInput,
      revision: z.string().optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("team"),
      values: teamInput,
      revision: z.string().optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("bau"),
      values: bauInput,
      revision: z.string().optional(),
    })
    .strict(),
]);
export const workforceKinds = [
  "position",
  "team",
  "bau",
  "department",
  "pillar",
] as const;
export type WorkforceKind = (typeof workforceKinds)[number];
export const cycleInput = z
  .object({
    name: z.string().trim().min(1).max(150),
    notes: z.string().trim().max(4000).nullable(),
  })
  .strict();
export type PositionView = z.infer<typeof positionInput> & {
  id: string;
  revision: string;
  /** Set when a migrated status still needs a planner's confirmation. */
  statusReview?: string | null;
};
export type DepartmentView = z.infer<typeof departmentInput> & {
  id: string;
  revision: string;
};
export type TeamView = z.infer<typeof teamInput> & {
  id: string;
  revision: string;
  responsibilityCount: number;
};
export type BauView = z.infer<typeof bauInput> & {
  id: string;
  revision: string;
};
/** Team share of an initiative, as loaded for capacity roll-up. */
export type TeamEffortView = {
  initiativeId: string;
  initiativeTitle: string;
  initiativeStatus: string;
  teamId: string;
  role?: string;
  hours: number;
  startDate: string | null;
  endDate: string | null;
  notes: string;
};
export function positionAnnualCost(v: z.infer<typeof positionInput>) {
  if (v.jobGradeCode)
    return v.annualSalary == null
      ? null
      : positionCompensation(v.annualSalary, v.fte).annualCost;
  if (v.annualSalary == null && v.benefitsRate == null) return v.annualCost;
  if (v.annualSalary == null || v.benefitsRate == null) return null;
  return new Prisma.Decimal(v.annualSalary)
    .times(v.fte)
    .times(new Prisma.Decimal(1).plus(v.benefitsRate))
    .toDecimalPlaces(2)
    .toNumber();
}
export type WorkforceData = {
  jobGrades?: JobGradeView[];
  positions: PositionView[];
  teams?: TeamView[];
  bauWork?: BauView[];
  teamEfforts?: TeamEffortView[];
  defaultProductiveHours?: number | null;
  configuration?: import("./workforce-configuration").WorkforceConfiguration;
  departments?: DepartmentView[];
  pillars: {
    id: string;
    key: string;
    name: string;
    departmentId?: string | null;
    leadPositionId?: string | null;
    revision?: string;
  }[];
  ownership: {
    id: string;
    code: string;
    name: string;
    ownerPositionId: string | null;
    positionIds?: string[];
    pillarKeys: string[];
    targetDate: string | null;
    currentLevel: number | null;
    targetLevel: number | null;
  }[];
};
/** A reporting line must be a forest, including when the proposed manager is a descendant. */
export function reportingCycle(
  people: { id: string; managerId: string | null }[],
  id: string,
  managerId: string | null,
) {
  const managers = new Map(people.map((p) => [p.id, p.managerId]));
  managers.set(id, managerId);
  const seen = new Set<string>([id]);
  let next = managerId;
  while (next) {
    if (seen.has(next)) return true;
    seen.add(next);
    next = managers.get(next) ?? null;
  }
  return false;
}
export function descendants(
  people: { id: string; managerId: string | null }[],
  id: string,
) {
  const result = new Set<string>([id]);
  let size = 0;
  while (size !== result.size) {
    size = result.size;
    for (const p of people)
      if (p.managerId && result.has(p.managerId)) result.add(p.id);
  }
  return result;
}
