import { z } from "zod";
import {
  proposalKinds,
  type ProposalBatch,
  type ProposalOperation,
  type WorkPackage,
} from "./assistant";
import { teamEffortsInput, type TeamEffort } from "./planning";
import { Prisma } from "../../generated/prisma/browser";

const operationId = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/);
const id = z.string().min(1).max(150);
export const workPackageSchema = z
  .object({
    deliverable: z.string().trim().min(1).max(300),
    quantity: z.number().positive().max(1e8),
    hoursPerUnit: z.number().positive().max(1e8),
    teamId: id.nullable(),
    pillarId: id.nullable().optional(),
    positionId: id.nullable().optional(),
    assumptions: z.string().trim().max(4000),
    uncertainty: z.string().trim().max(4000),
    frequency: z.enum(["implementation", "monthly"]),
  })
  .strict()
  .refine(
    (p) => !!p.teamId !== !!p.pillarId,
    "Choose one team or pillar per package",
  );
export const proposalOperationSchema = z
  .object({
    id: operationId,
    kind: z.enum(proposalKinds),
    recordId: id.nullable(),
    createId: z.uuid().optional(),
    displayTitle: z.string().max(250).optional(),
    revision: id.optional(),
    values: z.record(z.string().max(150), z.unknown()),
    dependsOn: z.array(operationId).max(500).default([]),
    teamEfforts: teamEffortsInput.optional(),
    workBreakdown: z.array(workPackageSchema).min(1).max(250).optional(),
  })
  .strict()
  .refine(
    (o) => o.kind === "initiative" || (!o.teamEfforts && !o.workBreakdown),
    "Only initiatives carry labor estimates",
  );
export const proposalBatchSchema = z
  .object({
    version: z.number().int().nonnegative(),
    operations: z.array(proposalOperationSchema).max(500),
  })
  .strict();

// Traverse relationship fields only. Titles, claims, notes and other free text may
// legitimately contain the literal spelling of a draft reference.
function mapReferences(
  operation: ProposalOperation,
  resolve: (id: string) => string,
  nativeId: (id: string) => string = (id) => id,
): ProposalOperation {
  const mapId = (id: string) =>
    id.startsWith("draft:") ? resolve(id.slice(6)) : nativeId(id);
  const map = (value: unknown, key: string): unknown => {
    if (typeof value === "string") {
      if (
        key === "assumptions" &&
        (operation.kind === "scenario" ||
          operation.kind === "scenarioDecisions")
      ) {
        const data = JSON.parse(value);
        if (Array.isArray(data?.planningBoundary?.sharedPositions))
          data.planningBoundary.sharedPositions =
            data.planningBoundary.sharedPositions.map(
              (p: { positionId: string }) => ({
                ...p,
                positionId: mapId(p.positionId),
              }),
            );
        const improvements = data?.scheduling?.improvements;
        if (improvements && typeof improvements === "object") {
          data.scheduling.improvements = Object.fromEntries(
            Object.entries(improvements).map(([k, v]) => [mapId(k), v]),
          );
          return JSON.stringify(data);
        }
        return JSON.stringify(data);
      }
      return /(?:Id|Ids)$/.test(key) ? mapId(value) : value;
    }
    if (Array.isArray(value)) return value.map((v) => map(v, key));
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value).map(([k, v]) => [k, map(v, k)]),
      );
    return value;
  };
  return {
    ...operation,
    recordId: map(operation.recordId, "recordId") as string | null,
    values: map(operation.values, "values") as ProposalOperation["values"],
    ...(operation.teamEfforts
      ? {
          teamEfforts: map(
            operation.teamEfforts,
            "teamEfforts",
          ) as TeamEffort[],
        }
      : {}),
    ...(operation.workBreakdown
      ? {
          workBreakdown: map(
            operation.workBreakdown,
            "workBreakdown",
          ) as WorkPackage[],
        }
      : {}),
  };
}
export function resolveProposalReferences(
  operation: ProposalOperation,
  mapping: Record<string, string>,
  options: { allowUnresolved?: boolean } = {},
) {
  return mapReferences(operation, (id) => {
    if (!Object.hasOwn(mapping, id)) {
      if (options.allowUnresolved) return "draft:" + id;
      throw new Error("Unresolved draft reference: " + id);
    }
    return mapping[id];
  });
}
export function proposalDependencies(op: ProposalOperation): string[] {
  const dependencies = new Set(op.dependsOn);
  mapReferences(op, (id) => {
    dependencies.add(id);
    return "draft:" + id;
  });
  return [...dependencies];
}
export function orderProposalOperations(
  batch: ProposalBatch,
  operationIds?: string[],
) {
  const inputs = proposalBatchSchema.parse(batch).operations;
  const reserved = new Map<string, string>();
  for (const op of inputs) {
    if (!op.createId) continue;
    if (
      op.recordId !== null ||
      op.kind === "capability" ||
      op.kind === "scenarioDecisions"
    )
      throw new Error("Reserve a createId only for a new native record");
    if (reserved.has(op.createId))
      throw new Error("Duplicate reserved record ID: " + op.createId);
    reserved.set(op.createId, op.id);
  }
  const graph = inputs.map((op) =>
    mapReferences(
      op,
      (ref) => "draft:" + ref,
      (id) => (reserved.has(id) ? "draft:" + reserved.get(id) : id),
    ),
  );
  const byId = new Map(graph.map((o) => [o.id, o]));
  if (byId.size !== graph.length) throw new Error("Duplicate operation IDs");
  const targets = new Set<string>();
  for (const o of graph) {
    if (!o.recordId) continue;
    if (o.recordId.startsWith("draft:") && o.kind !== "scenarioDecisions")
      throw new Error(
        "Refine the original creation operation using the same operation ID.",
      );
    const target = o.kind + ":" + o.recordId;
    if (targets.has(target)) throw new Error("Duplicate edits to " + target);
    targets.add(target);
  }
  const selected = new Set(operationIds ?? byId.keys());
  if (operationIds && operationIds.length !== selected.size)
    throw new Error("Duplicate selection");
  const done = new Set<string>(),
    visiting = new Set<string>(),
    ordered: ProposalOperation[] = [];
  function visit(id: string) {
    if (done.has(id)) return;
    if (visiting.has(id)) throw new Error("Proposal dependency cycle at " + id);
    const op = byId.get(id);
    if (!op) throw new Error("Unknown proposal operation: " + id);
    if (!selected.has(id))
      throw new Error("Select required proposal operation: " + id);
    visiting.add(id);
    const dependencies = new Set(op.dependsOn);
    mapReferences(op, (ref) => {
      if (byId.get(ref)?.recordId)
        throw new Error("Draft reference must identify a new record: " + ref);
      dependencies.add(ref);
      return "draft:" + ref;
    });
    for (const dep of dependencies) visit(dep);
    ordered.push(op);
    done.add(id);
    visiting.delete(id);
  }
  for (const id of selected)
    if (!byId.has(id)) throw new Error("Unknown proposal operation: " + id);
  for (const { id } of graph) if (selected.has(id)) visit(id);
  return ordered;
}
export function laborBasis(
  values: Record<string, unknown>,
  teamEfforts: TeamEffort[] = [],
): string {
  // Role is the current position title, which can change independently of labor.
  const lines = teamEfforts
    .map((e) => [
      e.teamId,
      e.pillarId ?? null,
      e.positionId ?? null,
      e.hours,
      e.startDate,
      e.endDate,
      e.notes,
      ...(e.recurringHoursPerMonth != null ||
      e.contributionRole != null ||
      e.supportOrder != null
        ? [
            e.recurringHoursPerMonth ?? null,
            e.contributionRole ?? null,
            e.supportOrder ?? null,
          ]
        : []),
    ])
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return JSON.stringify([
    values.effortHours ?? null,
    values.teamId ?? null,
    values.recurringHoursPerMonth ?? null,
    lines,
  ]);
}
export function estimatePackages(packages: WorkPackage[]) {
  const byResource = new Map<string, TeamEffort>();
  let monthly = new Prisma.Decimal(0);
  let recurringTeam: string | null = null;
  for (const p of packages) {
    const hours = new Prisma.Decimal(p.quantity).times(p.hoursPerUnit);
    if (p.frequency === "monthly") {
      if (!p.teamId || (recurringTeam && recurringTeam !== p.teamId))
        throw new Error(
          "Ongoing initiative work must belong to one operating team",
        );
      recurringTeam = p.teamId;
      monthly = monthly.plus(hours);
      continue;
    }
    const key = JSON.stringify([
      p.teamId,
      p.pillarId ?? null,
      p.positionId ?? null,
    ]);
    const line = byResource.get(key) ?? {
      teamId: p.teamId,
      pillarId: p.pillarId ?? null,
      positionId: p.positionId ?? null,
      hours: 0,
      role: "",
      notes: "",
      startDate: null,
      endDate: null,
    };
    line.hours = hours.plus(line.hours).toNumber();
    byResource.set(key, line);
  }
  return {
    teamEfforts: teamEffortsInput.parse([...byResource.values()]),
    recurringTeam,
    recurringHoursPerMonth: monthly.toNumber(),
  };
}
