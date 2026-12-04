import { z } from "zod";
import { Prisma } from "../../generated/prisma/browser";
import type { WorkforceAssessment } from "./workforce-assessment";
import { positionStatuses } from "./position-status";

const id = z.string().min(1).max(100);
export const personInput = z
  .object({
    name: z.string().trim().min(1).max(150),
    title: z.string().trim().min(1).max(150),
    managerId: id.nullable(),
    active: z.boolean(),
  })
  .strict();
export const positionInput = z
  .object({
    title: z.string().trim().min(1).max(150),
    pillarId: id.nullable(),
    status: z.enum(positionStatuses),
    // Status planning fields; none is required to save a position.
    effectiveDate: z.iso.date().nullable().optional(),
    anticipatedFillDate: z.iso.date().nullable().optional(),
    triggerCondition: z.string().trim().max(4000).nullable().optional(),
    managerPositionId: id.nullable().optional(),
    fte: z.number().finite().min(0.01).max(1),
    annualCost: z.number().finite().min(0).max(1e10).nullable(),
    annualSalary: z.number().finite().min(0).max(1e10).nullable().optional(),
    benefitsRate: z.number().finite().min(0).max(3).nullable().optional(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    startYear: z.number().int().min(2000).max(2200).nullable(),
    justification: z.string().trim().max(4000).nullable(),
    teamId: id.nullable().optional(),
    productiveHours: z.number().finite().gt(0).max(8784).nullable().optional(),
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
/** Recurring business-as-usual work held by one position. */
export const bauInput = z
  .object({
    positionId: id,
    title: z.string().trim().min(1).max(200),
    hoursPerYear: z.number().finite().gt(0).max(8784),
    notes: z.string().trim().max(4000),
    active: z.boolean(),
  })
  .strict();
export const workforceInput = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("person"),
      values: personInput,
      revision: z.string().optional(),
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
export const workforceKinds = ["person", "position", "team", "bau"] as const;
export type WorkforceKind = (typeof workforceKinds)[number];
export const cycleInput = z
  .object({
    name: z.string().trim().min(1).max(150),
    notes: z.string().trim().max(4000).nullable(),
  })
  .strict();
export type PersonView = z.infer<typeof personInput> & {
  id: string;
  revision: string;
};
export type PositionView = z.infer<typeof positionInput> & {
  id: string;
  revision: string;
  /** Set when a migrated status still needs a planner's confirmation. */
  statusReview?: string | null;
};
export type TeamView = z.infer<typeof teamInput> & {
  /** Historical person lead, retained until explicitly replaced or cleared. */
  leadPersonId?: string | null;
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
  if (v.annualSalary == null && v.benefitsRate == null) return v.annualCost;
  if (v.annualSalary == null || v.benefitsRate == null) return null;
  return new Prisma.Decimal(v.annualSalary)
    .times(v.fte)
    .times(new Prisma.Decimal(1).plus(v.benefitsRate))
    .toDecimalPlaces(2)
    .toNumber();
}
export type WorkforceData = {
  connectedPlan?: {
    name: string;
    positionIds: string[];
    preferredScenarioId: string;
  };
  assessments?: WorkforceAssessment[];
  people: PersonView[];
  positions: PositionView[];
  teams?: TeamView[];
  bauWork?: BauView[];
  teamEfforts?: TeamEffortView[];
  defaultProductiveHours?: number;
  pillars: { id: string; key: string; name: string }[];
  ownership: {
    id: string;
    code: string;
    name: string;
    ownerPersonId: string | null;
    pillarKeys: string[];
    targetDate: string | null;
    currentLevel: number | null;
    targetLevel: number | null;
  }[];
};
/** A reporting line must be a forest, including when the proposed manager is a descendant. */
export function reportingCycle(
  people: Pick<PersonView, "id" | "managerId">[],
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
  people: Pick<PersonView, "id" | "managerId">[],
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
