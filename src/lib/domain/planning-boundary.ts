import { z } from "zod";
import { Prisma } from "../../generated/prisma/browser";
import type { WorkforceData } from "./workforce";
import { organizationPositions } from "./workforce-hierarchy";

export const planningBoundarySchema = z
  .object({
    kind: z.enum(["enterprise", "department", "pillar", "team"]),
    id: z.string().min(1).max(150).optional(),
    sharedPositions: z
      .array(
        z
          .object({
            positionId: z.string().min(1).max(150),
            allocation: z.number().finite().gt(0).max(1),
          })
          .strict(),
      )
      .max(10000)
      .optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.kind !== "enterprise" && !value.id)
      ctx.addIssue({
        code: "custom",
        path: ["id"],
        message: "Select the planning boundary",
      });
    if (value.kind === "enterprise" && value.id)
      ctx.addIssue({
        code: "custom",
        path: ["id"],
        message: "Enterprise boundary has no unit ID",
      });
    const seen = new Set<string>();
    for (const p of value.sharedPositions ?? []) {
      if (seen.has(p.positionId))
        ctx.addIssue({
          code: "custom",
          path: ["sharedPositions"],
          message: "Shared positions must be unique",
        });
      seen.add(p.positionId);
    }
  });
export type PlanningBoundary = z.infer<typeof planningBoundarySchema>;
export function defaultPlanningBoundary(
  workforce: WorkforceData,
): PlanningBoundary {
  return (
    workforce.configuration?.defaultPlanningBoundary ?? { kind: "enterprise" }
  );
}
export function validatePlanningBoundary(
  workforce: WorkforceData,
  boundary: PlanningBoundary,
): string | null {
  const parsed = planningBoundarySchema.safeParse(boundary);
  if (!parsed.success) return parsed.error.issues[0].message;
  const units =
    boundary.kind === "department"
      ? workforce.departments
      : boundary.kind === "pillar"
        ? workforce.pillars
        : workforce.teams;
  if (
    boundary.kind !== "enterprise" &&
    !units?.some((x) => x.id === boundary.id)
  )
    return "Planning boundary unit not found";
  if (
    boundary.sharedPositions?.some(
      (p) => !workforce.positions.some((x) => x.id === p.positionId),
    )
  )
    return "Shared position not found";
  return null;
}
/** Exact requested fractions; internal membership always wins over shared allocation. */
export function planningPositionAllocations(
  workforce: WorkforceData,
  boundary: PlanningBoundary = { kind: "enterprise" },
): Map<string, number> {
  const error = validatePlanningBoundary(workforce, boundary);
  if (error) throw new Error(error);
  const internal = new Set(
    (boundary.kind === "enterprise"
      ? workforce.positions
      : organizationPositions(workforce, boundary.kind, boundary.id!)
    ).map((p) => p.id),
  );
  const shares = new Map(
    (boundary.sharedPositions ?? []).map((p) => [p.positionId, p.allocation]),
  );
  return new Map(
    workforce.positions
      .filter((p) => internal.has(p.id) || shares.has(p.id))
      .map((p) => [p.id, internal.has(p.id) ? 1 : shares.get(p.id)!]),
  );
}
/** Calculation-only projection. Missing saved assumptions retain enterprise semantics. */
export function planningWorkforce(
  workforce: WorkforceData,
  boundary: PlanningBoundary = { kind: "enterprise" },
): WorkforceData {
  const allocations = planningPositionAllocations(workforce, boundary);
  const internalTeam = (teamId: string) => {
    const team = workforce.teams?.find((t) => t.id === teamId);
    const pillar = workforce.pillars.find((p) => p.id === team?.pillarId);
    return (
      boundary.kind === "enterprise" ||
      (boundary.kind === "team" && boundary.id === teamId) ||
      (boundary.kind === "pillar" && boundary.id === team?.pillarId) ||
      (boundary.kind === "department" && boundary.id === pillar?.departmentId)
    );
  };
  return {
    ...workforce,
    positions: workforce.positions
      .filter((p) => allocations.has(p.id))
      .map((p) => {
        const allocation = allocations.get(p.id)!;
        return {
          ...p,
          fte: new Prisma.Decimal(p.fte).times(allocation).toNumber(),
          annualCost:
            p.annualCost == null
              ? null
              : new Prisma.Decimal(p.annualCost)
                  .times(allocation)
                  .toDecimalPlaces(2)
                  .toNumber(),
        };
      }),
    bauWork: workforce.bauWork
      ?.filter((b) =>
        b.positionId
          ? allocations.has(b.positionId)
          : !!b.teamId && internalTeam(b.teamId),
      )
      .map((b) => ({
        ...b,
        hoursPerYear: new Prisma.Decimal(b.hoursPerYear)
          .times(b.positionId ? allocations.get(b.positionId)! : 1)
          .toNumber(),
      })),
  };
}

/** Organizational resource pools use the same saved boundary in every scheduler. */
export function boundaryResourceKinds(
  source: WorkforceData,
  projected: WorkforceData,
  boundary: PlanningBoundary,
): Record<string, "managed" | "external"> {
  const internalPillar = (id: string) =>
    boundary.kind === "enterprise" ||
    (boundary.kind === "pillar" && boundary.id === id) ||
    (boundary.kind === "department" &&
      source.pillars.some(
        (p) => p.id === id && p.departmentId === boundary.id,
      ));
  const resourceKinds: Record<string, "managed" | "external"> =
    Object.fromEntries([
      ...source.pillars.map((p) => [
        `pillar:${p.id}`,
        internalPillar(p.id) ? "managed" : "external",
      ]),
      ...(source.teams ?? []).map((t) => [
        t.id,
        boundary.kind === "team"
          ? boundary.id === t.id
            ? "managed"
            : "external"
          : internalPillar(t.pillarId)
            ? "managed"
            : "external",
      ]),
    ]);
  for (const position of projected.positions) {
    const id =
      position.teamId ||
      (position.pillarId ? `pillar:${position.pillarId}` : null);
    if (id) resourceKinds[id] = "managed";
  }
  return resourceKinds;
}
