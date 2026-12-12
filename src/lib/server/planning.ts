import "server-only";
import {
  legacyTechnologyFields,
  type TechnologyLifecycle,
} from "@/lib/domain/technology";
import { laborBasis } from "@/lib/domain/assistant-proposals";
import { laborPositionMatches } from "@/lib/domain/labor";
import { randomUUID } from "node:crypto";
import { db } from "./db";
import { HttpError } from "./errors";
import {
  planningSchemas,
  planningKinds,
  dependencyCycle,
  type PlanningKind,
  type PlanningData,
  type PlanningRow,
  type TeamEffort,
} from "@/lib/domain/planning";
import type { Prisma } from "@/generated/prisma/client";
import type { FieldValue } from "@/lib/domain/planning";
import { positionOptions } from "@/lib/domain/position-options";
type Raw = Record<string, unknown> & { id: string; updatedAt: Date };
type Store = {
  findUnique: (q: unknown) => Promise<Raw | null>;
  findMany: (q?: unknown) => Promise<Raw[]>;
  create: (q: unknown) => Promise<Raw>;
  update: (q: unknown) => Promise<Raw>;
  delete: (q: unknown) => Promise<Raw>;
};
const models = {
  responsibility: "responsibility",
  issue: "planningIssue",
  initiative: "initiative",
  technology: "technology",
} as const;
const relations: Record<
  PlanningKind,
  Record<string, { relation: string; model: string }>
> = {
  responsibility: {
    capabilityIds: { relation: "capabilities", model: "capability" },
    positionIds: { relation: "positions", model: "position" },
  },
  issue: {
    capabilityIds: { relation: "capabilities", model: "capability" },
    initiativeIds: { relation: "initiatives", model: "initiative" },
    objectiveIds: { relation: "objectives", model: "businessObjective" },
  },
  initiative: {
    issueIds: { relation: "issues", model: "planningIssue" },
    objectiveIds: { relation: "objectives", model: "businessObjective" },
    positionIds: { relation: "positions", model: "position" },
    technologyIds: { relation: "technologies", model: "technology" },
    dependencyIds: { relation: "dependencies", model: "initiative" },
    maturityPrerequisiteIds: {
      relation: "maturityPrerequisites",
      model: "initiative",
    },
  },
  technology: {
    alternativeIds: { relation: "alternativesFor", model: "technology" },
    capabilityIds: { relation: "capabilities", model: "capability" },
    responsibilityIds: {
      relation: "responsibilities",
      model: "responsibility",
    },
    dependencyIds: { relation: "dependencies", model: "technology" },
    functionIds: { relation: "functions", model: "technologyFunction" },
    initiativeIds: { relation: "initiatives", model: "initiative" },
  },
};
function store(tx: Prisma.TransactionClient, name: string) {
  return (tx as unknown as Record<string, unknown>)[name] as Store;
}
function include(kind: PlanningKind) {
  return Object.fromEntries([
    ...Object.values(relations[kind]).map((r) => [
      r.relation,
      { select: { id: true } },
    ]),
    ...(kind === "initiative"
      ? [
          ["capabilities", true],
          [
            "teamEfforts",
            {
              include: { position: { select: { title: true } } },
              orderBy: [
                { position: { title: "asc" } },
                { positionId: "asc" },
                { teamId: "asc" },
                { pillarId: "asc" },
              ],
            },
          ],
        ]
      : []),
  ]);
}
function view(
  kind: PlanningKind,
  raw: Raw,
  roleSource: "current" | "stored" = "current",
): PlanningRow {
  const values: Record<string, FieldValue> = {};
  const joins = new Set(Object.values(relations[kind]).map((r) => r.relation));
  for (const [key, v] of Object.entries(raw)) {
    if (
      ["id", "createdAt", "updatedAt", "estimationEvidence"].includes(key) ||
      joins.has(key) ||
      (["capabilities", "teamEfforts"].includes(key) && kind === "initiative")
    )
      continue;
    values[key] =
      v instanceof Date
        ? v.toISOString().slice(0, 10)
        : Array.isArray(v)
          ? (v as FieldValue)
          : v !== null && typeof v === "object"
            ? Number(v)
            : (v as FieldValue);
  }
  for (const [key, r] of Object.entries(relations[kind]))
    values[key] = (raw[r.relation] as { id: string }[]).map((v) => v.id);
  const uplifts =
    kind === "initiative"
      ? (raw.capabilities as {
          capabilityId: string;
          uplift: number;
          rationale: string;
          requiredForTarget: boolean;
          expectedMaturity: number | null;
        }[])
      : undefined;
  if (uplifts) {
    values.capabilityOutcomes = uplifts
      .filter((u) => u.expectedMaturity !== null)
      .map((u) => ({
        capabilityId: u.capabilityId,
        expectedMaturity: u.expectedMaturity,
        rationale: u.rationale,
      }));
    values.capabilityIds = uplifts.map((u) => u.capabilityId);
    values.enhancementCapabilityIds = uplifts
      .filter((u) => !u.requiredForTarget)
      .map((u) => u.capabilityId);
  }
  const efforts =
    kind === "initiative"
      ? (raw.teamEfforts as {
          teamId: string | null;
          pillarId: string | null;
          positionId: string | null;
          position: { title: string } | null;
          role: string;
          hours: unknown;
          startDate: Date | null;
          endDate: Date | null;
          notes: string;
          recurringHoursPerMonth: unknown;
          contributionRole: "Responsible" | "Supporting" | null;
          supportOrder: number | null;
        }[])
      : undefined;
  const row: PlanningRow = {
    id: raw.id,
    kind,
    revision: raw.updatedAt.toISOString(),
    values,
    ...(uplifts
      ? {
          uplifts: uplifts.map(({ capabilityId, uplift, rationale }) => ({
            capabilityId,
            uplift,
            rationale,
          })),
        }
      : {}),
    ...(efforts
      ? {
          teamEfforts: efforts.map((e) => ({
            teamId: e.teamId,
            pillarId: e.pillarId,
            positionId: e.positionId,
            role: roleSource === "stored" ? e.role : (e.position?.title ?? ""),
            hours: Number(e.hours),
            recurringHoursPerMonth:
              e.recurringHoursPerMonth == null
                ? null
                : Number(e.recurringHoursPerMonth),
            contributionRole: e.contributionRole,
            supportOrder: e.supportOrder,
            startDate: e.startDate?.toISOString().slice(0, 10) ?? null,
            endDate: e.endDate?.toISOString().slice(0, 10) ?? null,
            notes: e.notes,
          })),
        }
      : {}),
  };
  const evidence = raw.estimationEvidence as {
    basis: string;
    workBreakdown: NonNullable<
      PlanningRow["estimationEvidence"]
    >["workBreakdown"];
  } | null;
  if (evidence)
    row.estimationEvidence = {
      workBreakdown: evidence.workBreakdown,
      stale: evidence.basis !== laborBasis(values, row.teamEfforts),
    };
  return row;
}
/** Audit final values after all relationship and labor writes, including the role saved on each line. */
export async function readPlanningAuditRows(
  tx: Prisma.TransactionClient,
  kind: PlanningKind,
  ids: string[],
) {
  const records = await store(tx, models[kind]).findMany({
    where: { id: { in: ids } },
    include: include(kind),
  });
  if (records.length !== ids.length)
    throw new HttpError(409, "Saved planning record unavailable");
  return records.map((record) => view(kind, record, "stored"));
}

/** One current record, for refreshing a single edited row. */
export async function loadPlanningRow(
  kind: PlanningKind,
  id: string,
): Promise<PlanningRow> {
  const [record] = await store(db(), models[kind]).findMany({
    where: { id: { in: [id] } },
    include: include(kind),
  });
  if (!record) throw new HttpError(404, "Record not found");
  return view(kind, record);
}
export async function loadPlanning(
  tx: Prisma.TransactionClient = db(),
): Promise<PlanningData> {
  const [
    rowsByKind,
    functions,
    positions,
    capabilities,
    objectives,
    pillars,
    technologyFunctions,
  ] = await Promise.all([
    Promise.all(
      planningKinds.map(async (kind) =>
        (
          await store(tx, models[kind]).findMany({
            include: include(kind),
            orderBy: [{ title: "asc" }, { id: "asc" }],
          })
        ).map((r) => view(kind, r)),
      ),
    ),
    tx.organizationalFunction.findMany({ include: { pillar: true } }),
    tx.position.findMany({
      select: {
        id: true,
        title: true,
        pillarId: true,
        teamId: true,
        status: true,
        team: { select: { name: true } },
      },
    }),
    tx.capability.findMany({
      include: { pillars: { include: { pillar: true } } },
      orderBy: { sortOrder: "asc" },
    }),
    tx.businessObjective.findMany({
      select: {
        id: true,
        title: true,
        targetPeriod: true,
        active: true,
        priority: true,
      },
    }),
    tx.pillar.findMany({ orderBy: { sortOrder: "asc" } }),
    tx.technologyFunction.findMany({ orderBy: { name: "asc" } }),
  ]);
  return {
    rows: rowsByKind.flat(),
    options: {
      pillars: pillars.map((p) => ({
        id: p.id,
        label: p.name,
        key: p.key,
        departmentId: p.departmentId,
      })),
      functions: functions.map((f) => ({
        id: f.id,
        label:
          f.name === f.pillar.name ? f.name : `${f.pillar.name} · ${f.name}`,
      })),
      teams: functions
        .map((f) => ({
          id: f.id,
          label:
            f.name === f.pillar.name ? f.name : `${f.pillar.name} · ${f.name}`,
          active: f.active,
          name: f.name,
          pillar: f.pillar.key,
          pillarId: f.pillarId,
          departmentId: f.pillar.departmentId,
        }))
        .sort((a, b) => a.label.localeCompare(b.label)),
      positions: positionOptions(
        positions.map((p) => ({ ...p, teamName: p.team?.name ?? null })),
      ),
      capabilities: capabilities.map((c) => ({
        id: c.id,
        label: c.name,
        current: c.currentLevel,
        target: c.targetLevel,
        applicable: c.applicable,
        pillars: c.pillars.map((p) => p.pillar.key),
      })),
      technologyFunctions: technologyFunctions.map((f) => ({
        id: f.id,
        label: f.name,
      })),
      objectives: objectives.map((o) => ({
        id: o.id,
        label: o.title,
        targetPeriod: o.targetPeriod,
        active: o.active,
        priority: o.priority,
      })),
    },
  };
}
export async function savePlanning(
  actorId: string | null,
  kind: PlanningKind,
  id: string | null,
  input: unknown,
  revision?: string,
  teamEfforts?: TeamEffort[],
) {
  return db().$transaction(
    (tx) =>
      savePlanningInTransaction(
        tx,
        actorId,
        kind,
        id,
        input,
        revision,
        teamEfforts,
      ),
    { timeout: 30_000, maxWait: 10_000 },
  );
}

/** Shared by inline edits and atomic spreadsheet batches. Caller owns the transaction. */
export async function savePlanningInTransaction(
  tx: Prisma.TransactionClient,
  actorId: string | null,
  kind: PlanningKind,
  id: string | null,
  input: unknown,
  revision?: string,
  teamEfforts?: TeamEffort[],
  options: {
    createId?: string;
    validatedBatch?: boolean;
    audit?: boolean;
    uplifts?: PlanningRow["uplifts"];
  } = {},
) {
  const values = planningSchemas[kind].parse(input) as Record<
    string,
    FieldValue
  >;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 4)`;
  const target = store(tx, models[kind]);
  const before = id
    ? await target.findUnique({ where: { id }, include: include(kind) })
    : null;
  if (id && !before) throw new HttpError(404, "Planning record not found");
  if (before && revision !== before.updatedAt.toISOString())
    throw new HttpError(409, "Record changed. Reload before saving.");
  const recordId = id ?? options.createId ?? randomUUID();
  if (kind === "technology" && values.lifecycle)
    Object.assign(
      values,
      legacyTechnologyFields(values.lifecycle as TechnologyLifecycle, values),
    );
  if (kind === "technology") {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    if (
      values.state !== "existing" &&
      values.selectedOption &&
      (await tx.renewalObligation.count({
        where: {
          technologyId: recordId,
          coverage: { in: ["resource-license", "resource-operating"] },
          cycles: { some: {} },
        },
      }))
    )
      throw new HttpError(
        400,
        "This technology has split renewal coverage; preserve a split estimate or use a distinct technology for the proposed product",
      );
    if ((values.alternativeIds as string[] | undefined)?.includes(recordId))
      throw new HttpError(400, "A technology cannot be its own alternative");
    if (
      typeof values.startDate === "string" &&
      typeof values.retirementDate === "string" &&
      values.retirementDate < values.startDate
    )
      throw new HttpError(400, "Retirement cannot precede deployment");
  }
  const data: Record<string, unknown> = {};
  if (kind === "technology") {
    for (const key of ["owningDepartmentId", "payingDepartmentId"]) {
      if (
        values[key] &&
        !(await tx.organizationalFunction.findUnique({
          where: { id: String(values[key]) },
        }))
      )
        throw new HttpError(400, "Operating team not found");
    }
  }
  if (
    values.ownerId &&
    !(await tx.position.findUnique({
      where: { id: String(values.ownerId) },
    }))
  )
    throw new HttpError(400, "Owner not found");
  if (
    values.functionId &&
    !(await tx.organizationalFunction.findUnique({
      where: { id: String(values.functionId) },
    }))
  )
    throw new HttpError(400, "Team not found");
  if (
    kind === "initiative" &&
    values.teamId &&
    !(await tx.organizationalFunction.findUnique({
      where: { id: String(values.teamId) },
    }))
  )
    throw new HttpError(400, "Responsible team not found");
  for (const [key, value] of Object.entries(values)) {
    const r = relations[kind][key];
    if (r) {
      const keys = value as string[];
      const found = await store(tx, r.model).findMany({
        where: { id: { in: keys } },
        select: { id: true },
      });
      if (found.length !== keys.length)
        throw new HttpError(400, `Invalid relationship: ${key}`);
      data[r.relation] = {
        [id ? "set" : "connect"]: keys.map((id) => ({ id })),
      };
    } else if (
      (key === "capabilityIds" ||
        key === "enhancementCapabilityIds" ||
        key === "capabilityOutcomes") &&
      kind === "initiative"
    )
      continue;
    else
      data[key] =
        (key.endsWith("Date") || key === "adoptionUpdatedAt") &&
        typeof value === "string"
          ? new Date(`${value}T00:00:00Z`)
          : value;
  }
  if (values.dependencyIds && !options.validatedBatch) {
    const existing = await target.findMany({
      include: { dependencies: { select: { id: true } } },
    });
    if (
      dependencyCycle(
        existing.map((r) => ({
          id: r.id,
          dependencies: (r.dependencies as { id: string }[]).map((v) => v.id),
        })),
        recordId,
        values.dependencyIds as string[],
      )
    )
      throw new HttpError(400, "Dependencies cannot contain a cycle");
  }
  if (kind === "initiative" && values.maturityPrerequisiteIds) {
    const existing = await tx.initiative.findMany({
      include: { maturityPrerequisites: { select: { id: true } } },
    });
    if (
      dependencyCycle(
        existing.map((r) => ({
          id: r.id,
          dependencies: r.maturityPrerequisites.map((p) => p.id),
        })),
        recordId,
        values.maturityPrerequisiteIds as string[],
      )
    )
      throw new HttpError(
        400,
        "Maturity advancement prerequisites cannot contain a self-reference or cycle",
      );
  }
  const record = id
    ? await target.update({ where: { id }, data })
    : await target.create({ data: { ...data, id: recordId } });
  if (kind === "initiative") {
    const ids = values.capabilityIds as string[];
    const enhancements = new Set(
      (values.enhancementCapabilityIds as string[] | undefined) ?? [],
    );
    if (
      (await tx.capability.count({ where: { id: { in: ids } } })) !== ids.length
    )
      throw new HttpError(400, "Domain not found");
    const old = await tx.initiativeCapability.findMany({
      where: { initiativeId: recordId },
    });
    await tx.initiativeCapability.deleteMany({
      where: { initiativeId: recordId },
    });
    await tx.initiativeCapability.createMany({
      data: ids.map((capabilityId) => {
        const prior = old.find((v) => v.capabilityId === capabilityId);
        const outcome = (
          values.capabilityOutcomes as
            import("@/lib/domain/planning").CapabilityOutcome[] | undefined
        )?.find((o) => o.capabilityId === capabilityId);
        return {
          initiativeId: recordId,
          capabilityId,
          expectedMaturity:
            values.capabilityOutcomes !== undefined
              ? (outcome?.expectedMaturity ?? null)
              : (prior?.expectedMaturity ?? null),
          uplift:
            options.uplifts?.find((u) => u.capabilityId === capabilityId)
              ?.uplift ??
            prior?.uplift ??
            0,
          rationale:
            outcome?.rationale ??
            options.uplifts?.find((u) => u.capabilityId === capabilityId)
              ?.rationale ??
            prior?.rationale ??
            String(values.justification),
          requiredForTarget: !enhancements.has(capabilityId),
        };
      }),
    });
    if (teamEfforts) {
      const teamIds = [
        ...new Set(teamEfforts.flatMap((e) => (e.teamId ? [e.teamId] : []))),
      ];
      const pillarIds = [
        ...new Set(
          teamEfforts.flatMap((e) => (e.pillarId ? [e.pillarId] : [])),
        ),
      ];
      if (
        (await tx.pillar.count({ where: { id: { in: pillarIds } } })) !==
        pillarIds.length
      )
        throw new HttpError(400, "Labor pillar not found");
      if (
        (await tx.organizationalFunction.count({
          where: { id: { in: teamIds } },
        })) !== teamIds.length
      )
        throw new HttpError(400, "Team not found");
      const positions = await tx.position.findMany({
        where: {
          id: {
            in: teamEfforts.flatMap((e) =>
              e.positionId ? [e.positionId] : [],
            ),
          },
        },
      });
      for (const e of teamEfforts)
        if (
          e.positionId &&
          !positions.some(
            (p) =>
              p.id === e.positionId &&
              laborPositionMatches(e, p) &&
              p.status !== "eliminated",
          )
        )
          throw new HttpError(
            400,
            "Labor position must belong directly to its selected team or pillar",
          );
      await tx.initiativeTeamEffort.deleteMany({
        where: { initiativeId: recordId },
      });
      await tx.initiativeTeamEffort.createMany({
        data: teamEfforts.map((e) => ({
          initiativeId: recordId,
          teamId: e.teamId,
          pillarId: e.pillarId ?? null,
          positionId: e.positionId,
          role: positions.find((p) => p.id === e.positionId)?.title ?? "",
          hours: e.hours,
          recurringHoursPerMonth: e.recurringHoursPerMonth,
          contributionRole: e.contributionRole,
          supportOrder: e.supportOrder,
          notes: e.notes,
          startDate: e.startDate ? new Date(`${e.startDate}T00:00:00Z`) : null,
          endDate: e.endDate ? new Date(`${e.endDate}T00:00:00Z`) : null,
        })),
      });
      if (
        teamEfforts.length === 0 &&
        ((before?.teamEfforts as unknown[] | undefined)?.length ?? 0) > 0
      )
        await tx.initiative.update({
          where: { id: recordId },
          data: {
            effortHours: null,
            ...((before?.teamEfforts as TeamEffort[] | undefined)?.some(
              (e) => e.recurringHoursPerMonth != null,
            )
              ? { recurringHoursPerMonth: null }
              : {}),
          },
        });
      // The initiative's total stays in step with its team estimates.
      if (teamEfforts.length)
        await tx.initiative.update({
          where: { id: recordId },
          data: {
            effortHours: teamEfforts.reduce((s, e) => s + e.hours, 0),
            ...(teamEfforts.some((e) => e.recurringHoursPerMonth != null)
              ? {
                  recurringHoursPerMonth: teamEfforts.reduce(
                    (s, e) => s + (e.recurringHoursPerMonth ?? 0),
                    0,
                  ),
                }
              : {}),
          },
        });
    }
  }
  if (kind === "initiative") {
    const effectiveEfforts =
      teamEfforts ?? (before?.teamEfforts as TeamEffort[] | undefined) ?? [];
    if (effectiveEfforts.some((e) => e.recurringHoursPerMonth != null))
      await tx.initiative.update({
        where: { id: recordId },
        data: {
          recurringHoursPerMonth: effectiveEfforts.reduce(
            (sum, e) => sum + Number(e.recurringHoursPerMonth ?? 0),
            0,
          ),
        },
      });
    else if (
      teamEfforts &&
      (before?.teamEfforts as TeamEffort[] | undefined)?.some(
        (e) => e.recurringHoursPerMonth != null,
      )
    )
      await tx.initiative.update({
        where: { id: recordId },
        data: { recurringHoursPerMonth: null },
      });
    const prior = ((before?.objectives ?? []) as { id: string }[]).map(
      (o) => o.id,
    );
    const next = values.objectiveIds as string[];
    const changed = [...new Set([...prior, ...next])].filter(
      (id) => prior.includes(id) !== next.includes(id),
    );
    if (changed.length)
      await tx.businessObjective.updateMany({
        where: { id: { in: changed } },
        data: { updatedAt: new Date() },
      });
  }
  if (options.audit !== false) {
    const [after] = await readPlanningAuditRows(tx, kind, [recordId]);
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: models[kind],
        entityId: recordId,
        action: `${kind}.${id ? "updated" : "created"}`,
        details: {
          before: before ? view(kind, before).values : null,
          after: after.values,
          ...(after.teamEfforts ? { teamEfforts: after.teamEfforts } : {}),
        } as Prisma.InputJsonObject,
      },
    });
  }
  return { id: record.id };
}
export async function deletePlanning(
  actorId: string | null,
  kind: PlanningKind,
  id: string,
  revision?: string,
) {
  return db().$transaction(
    async (tx) => {
      // Locks in ascending order: capacity (references responsibilities),
      // planning, then finance (scenario items and costs reference initiatives
      // and technology).
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 1)`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 4)`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
      const target = store(tx, models[kind]);
      const before = await target.findUnique({
        where: { id },
        include: include(kind),
      });
      if (!before) throw new HttpError(404, "Planning record not found");
      if (revision && revision !== before.updatedAt.toISOString())
        throw new HttpError(409, "Record changed. Reload before deleting.");
      if (kind === "responsibility") {
        const [activities, assignments, constraints] = await Promise.all([
          tx.workActivity.count({ where: { responsibilityId: id } }),
          tx.capacityAssignment.count({ where: { responsibilityId: id } }),
          tx.workforceConstraint.count({
            where: {
              OR: [
                { responsibilityId: id },
                { conflictingResponsibilityId: id },
              ],
            },
          }),
        ]);
        const blockers = [
          [activities, "work activit", "y", "ies"],
          [assignments, "capacity assignment", "", "s"],
          [constraints, "workforce constraint", "", "s"],
        ]
          .filter(([n]) => (n as number) > 0)
          .map(([n, w, one, many]) => `${n} ${w}${n === 1 ? one : many}`);
        if (blockers.length)
          throw new HttpError(
            409,
            `Delete or reassign its ${blockers.join(", ")} in Capacity planning first.`,
          );
      }
      if (
        kind === "technology" &&
        ((await tx.renewalObligation.count({ where: { technologyId: id } })) ||
          (await tx.renewalProduct.count({ where: { technologyId: id } })))
      )
        throw new HttpError(
          409,
          "Technology is referenced by renewal history; retire it instead of deleting it",
        );
      let removedFinance = 0;
      if (kind === "initiative" || kind === "technology") {
        // Scenario inclusions and cost lines exist only for this record.
        const where =
          kind === "initiative" ? { initiativeId: id } : { technologyId: id };
        removedFinance =
          (await tx.scenarioItem.deleteMany({ where })).count +
          (await tx.financialCost.deleteMany({ where })).count;
      }
      // Implicit many-to-many links and team effort are removed with the record.
      await target.delete({ where: { id } });
      await tx.changeEvent.create({
        data: {
          actorId,
          entityType: models[kind],
          entityId: id,
          action: `${kind}.deleted`,
          details: {
            before: view(kind, before).values,
            after: null,
            removedFinanceRecords: removedFinance,
          } as Prisma.InputJsonObject,
        },
      });
      return { id };
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}
