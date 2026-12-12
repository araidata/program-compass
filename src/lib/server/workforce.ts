import "server-only";
import { laborResourceId } from "@/lib/domain/labor";
import type { PlanningBoundary } from "@/lib/domain/planning-boundary";
import { readScenarioAssumptions } from "@/lib/domain/scenario-assumptions";
import {
  leaderEligible,
  placementError,
  positionMoveError,
} from "@/lib/domain/workforce-hierarchy";
import { positionCompensation } from "@/lib/domain/compensation";
import {
  productiveHours,
  workforceConfigurationSchema,
} from "@/lib/domain/workforce-configuration";
import { allocationExceeded } from "@/lib/domain/capacity";
import { effectiveEffortDates } from "@/lib/domain/team-capacity";
import type { Prisma } from "@/generated/prisma/client";
import { improvementLabor, parsePeriod } from "@/lib/domain/improvements";
import { loadMethods } from "./methods";
import { db, nativeTransaction } from "./db";
import { HttpError } from "./errors";
import {
  reportingCycle,
  positionAnnualCost,
  type WorkforceData,
  type WorkforceKind,
  type workforceInput,
} from "@/lib/domain/workforce";
import type { z } from "zod";

export async function loadWorkforce(
  client: Prisma.TransactionClient = db(),
): Promise<WorkforceData | null> {
  try {
    const [
      positions,
      departments,
      jobGrades,
      pillars,
      capabilities,
      settings,
      teams,
      bauWork,
      efforts,
      methods,
    ] = await Promise.all([
      client.position.findMany({
        orderBy: [{ title: "asc" }, { id: "asc" }],
      }),
      client.workforceDepartment.findMany({ orderBy: { name: "asc" } }),
      client.jobGrade.findMany({
        orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
        include: { _count: { select: { positions: true } } },
      }),
      client.pillar.findMany({ orderBy: { sortOrder: "asc" } }),
      client.capability.findMany({
        include: { pillars: { include: { pillar: true } } },
        orderBy: { sortOrder: "asc" },
      }),
      client.applicationSettings.findUnique({ where: { id: "application" } }),
      client.organizationalFunction.findMany({
        include: { _count: { select: { responsibilities: true } } },
        orderBy: [{ name: "asc" }, { id: "asc" }],
      }),
      client.bauWork.findMany({
        orderBy: [{ hoursPerYear: "desc" }, { id: "asc" }],
      }),
      client.initiative.findMany({
        select: {
          id: true,
          title: true,
          status: true,
          startDate: true,
          endDate: true,
          teamId: true,
          effortHours: true,
          targetPeriod: true,
          ownerId: true,
          positions: { select: { id: true } },
          capabilities: { select: { capabilityId: true } },
          teamEfforts: { include: { position: { select: { title: true } } } },
        },
      }),
      loadMethods(client),
    ]);
    const fiscalStartMonth = methods.values.fiscalStartMonth;
    const date = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
    const config = settings?.workforceConfiguration
      ? workforceConfigurationSchema.parse(settings.workforceConfiguration)
      : null;
    const assessed = config ? productiveHours(config.capacity) : null;
    return {
      departments: departments.map((d) => ({
        id: d.id,
        name: d.name,
        description: d.description,
        leadPositionId: d.leadPositionId,
        revision: d.updatedAt.toISOString(),
      })),
      jobGrades: jobGrades.map((g) => ({
        code: g.code,
        annualSalary: Number(g.annualSalary),
        sortOrder: g.sortOrder,
        revision: g.updatedAt.toISOString(),
        positionCount: g._count.positions,
      })),
      configuration: config ?? undefined,
      defaultProductiveHours: assessed,
      teams: teams.map((t) => ({
        id: t.id,
        name: t.name,
        pillarId: t.pillarId,
        leadPositionId: t.leadPositionId,
        description: t.description,
        active: t.active,
        responsibilityCount: t._count.responsibilities,
        revision: t.updatedAt.toISOString(),
      })),
      bauWork: bauWork.map((b) => ({
        id: b.id,
        positionId: b.positionId,
        teamId: b.teamId,
        title: b.title,
        hoursPerYear: Number(b.hoursPerYear),
        startDate: date(b.startDate),
        endDate: date(b.endDate),
        notes: b.notes,
        active: b.active,
        revision: b.updatedAt.toISOString(),
      })),
      // Every improvement's labor, breakdown or simple team estimate, through
      // the shared labor rule. Undated work falls in its desired period.
      teamEfforts: efforts.flatMap((i) => {
        const period = parsePeriod(i.targetPeriod, fiscalStartMonth);
        const fallback = {
          startDate: date(i.startDate) ?? period?.start ?? null,
          endDate: date(i.endDate) ?? period?.end ?? null,
        };
        const labor = improvementLabor({
          teamId: i.teamId,
          effortHours: i.effortHours == null ? null : Number(i.effortHours),
          teamEfforts: i.teamEfforts.map((e) => ({
            teamId: laborResourceId(e),
            role: e.position?.title ?? "",
            hours: Number(e.hours),
          })),
        });
        return labor.lines
          .filter((l): l is typeof l & { teamId: string } => !!l.teamId)
          .map((l, n) => {
            const row = i.teamEfforts[n];
            return {
              initiativeId: i.id,
              initiativeTitle: i.title,
              initiativeStatus: i.status,
              teamId: l.teamId,
              role: l.role,
              hours: l.hours,
              notes: labor.basis === "breakdown" ? (row?.notes ?? "") : "",
              ...effectiveEffortDates(
                labor.basis === "breakdown"
                  ? {
                      startDate: date(row.startDate),
                      endDate: date(row.endDate),
                    }
                  : { startDate: null, endDate: null },
                fallback,
              ),
            };
          });
      }),
      positions: positions.map((p) => ({
        id: p.id,
        title: p.title,
        departmentId: p.departmentId,
        pillarId: p.pillarId,
        status: p.status,
        statusReview: p.statusReview,
        effectiveDate: p.effectiveDate?.toISOString().slice(0, 10) ?? null,
        anticipatedFillDate:
          p.anticipatedFillDate?.toISOString().slice(0, 10) ?? null,
        triggerCondition: p.triggerCondition,
        managerPositionId: p.managerPositionId,
        fte: Number(p.fte),
        annualCost: p.annualCost === null ? null : Number(p.annualCost),
        jobGradeCode: p.jobGradeCode,
        annualSalary: p.annualSalary === null ? null : Number(p.annualSalary),
        benefitsRate: p.benefitsRate === null ? null : Number(p.benefitsRate),
        currency: p.currency,
        startYear: p.startYear,
        justification: p.justification,
        teamId: p.teamId,
        productiveHours:
          p.productiveHours === null ? null : Number(p.productiveHours),
        revision: p.updatedAt.toISOString(),
      })),
      pillars: pillars.map(
        ({ id, key, name, departmentId, leadPositionId, updatedAt }) => ({
          id,
          key,
          name,
          departmentId,
          leadPositionId,
          revision: updatedAt.toISOString(),
        }),
      ),
      ownership: capabilities.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        ownerPositionId: null,
        positionIds: [
          ...new Set(
            efforts
              .filter(
                (i) =>
                  !["cancelled", "deferred"].includes(i.status) &&
                  i.capabilities.some((link) => link.capabilityId === c.id),
              )
              .flatMap((i) => [
                ...(i.ownerId ? [i.ownerId] : []),
                ...i.positions.map((p) => p.id),
                ...i.teamEfforts.flatMap((e) =>
                  e.positionId ? [e.positionId] : [],
                ),
              ]),
          ),
        ],
        pillarKeys: c.pillars.map((p) => p.pillar.key),
        targetDate: c.targetDate?.toISOString().slice(0, 10) ?? null,
        currentLevel: c.currentLevel,
        targetLevel: c.targetLevel,
      })),
    };
  } catch (error) {
    if (["P2021", "P2022"].includes((error as { code?: string }).code ?? ""))
      return null;
    throw error;
  }
}
export async function saveWorkforce(
  actorId: string | null,
  id: string | null,
  input: z.infer<typeof workforceInput>,
  transaction?: Prisma.TransactionClient,
  createId?: string,
) {
  return nativeTransaction(transaction, async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 1)`;
    const before = id ? await findRecord(tx, input.kind, id) : null;
    if (id && !before) throw new HttpError(404, "Record not found");
    if (before && input.revision !== before.updatedAt.toISOString())
      throw new HttpError(409, "This record changed. Reload before saving.");
    let record: { id: string };
    if (input.kind === "department" || input.kind === "pillar") {
      const level = input.kind;
      if (level === "pillar" && !id)
        throw new HttpError(400, "Edit an existing pillar");
      const values = input.values;
      if (
        input.kind === "pillar" &&
        input.values.departmentId &&
        !(await tx.workforceDepartment.findUnique({
          where: { id: input.values.departmentId },
        }))
      )
        throw new HttpError(400, "Department not found");
      if (values.leadPositionId) {
        const lead = await tx.position.findUnique({
          where: { id: values.leadPositionId },
        });
        if (!id || !lead || !leaderEligible(lead, level, id))
          throw new HttpError(
            400,
            level === "pillar"
              ? "The pillar leader must be a non-eliminated position within this pillar"
              : "The department leader must be a non-eliminated position assigned directly to this department",
          );
      }
      if (input.kind === "department") {
        const clash = await tx.workforceDepartment.findFirst({
          where: {
            name: input.values.name,
            ...(id ? { id: { not: id } } : {}),
          },
        });
        if (clash)
          throw new HttpError(
            400,
            "A department with this name already exists",
          );
        record = id
          ? await tx.workforceDepartment.update({
              where: { id },
              data: input.values,
            })
          : await tx.workforceDepartment.create({ data: input.values });
      } else {
        if (
          input.values.name &&
          (await tx.pillar.findFirst({
            where: { name: input.values.name, id: { not: id! } },
          }))
        )
          throw new HttpError(400, "A pillar with this name already exists");
        record = await tx.pillar.update({
          where: { id: id! },
          data: input.values,
        });
      }
    } else if (input.kind === "team") {
      const values = input.values;
      const existing = before;
      if (!(await tx.pillar.findUnique({ where: { id: values.pillarId } })))
        throw new HttpError(400, "Pillar not found");
      const leadId =
        values.leadPositionId === undefined
          ? existing?.leadPositionId
          : values.leadPositionId;
      if (leadId) {
        const lead = await tx.position.findUnique({ where: { id: leadId } });
        if (!id || !lead || !leaderEligible(lead, "team", id))
          throw new HttpError(
            400,
            "Assign a non-eliminated leader position to this team first",
          );
      }
      const clash = await tx.organizationalFunction.findFirst({
        where: {
          pillarId: values.pillarId,
          name: values.name,
          ...(id ? { id: { not: id } } : {}),
        },
      });
      if (clash)
        throw new HttpError(
          400,
          "A team with this name already exists in the pillar",
        );
      if (existing && existing.pillarId !== values.pillarId) {
        // Planning writes share this lock while validating and replacing named labor.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 4)`;
        const members = await tx.position.findMany({
          where: { teamId: existing.id },
          include: {
            ledDepartments: true,
            ledPillars: true,
            ledTeams: true,
            initiativeEfforts: {
              select: {
                initiativeId: true,
                positionId: true,
                teamId: true,
                pillarId: true,
              },
            },
          },
        });
        for (const member of members) {
          if (member.departmentId)
            throw new HttpError(
              409,
              `Correct the conflicting direct department on position ${member.id} before moving this team.`,
            );
          const conflict = positionMoveError(
            member.id,
            { ...member, pillarId: values.pillarId },
            {
              departments: member.ledDepartments,
              pillars: member.ledPillars,
              teams: member.ledTeams.filter(
                (t) => t.id !== existing.id || leadId === member.id,
              ),
            },
            member.initiativeEfforts,
          );
          if (conflict) throw new HttpError(409, conflict);
        }
        await tx.position.updateMany({
          where: { teamId: existing.id },
          data: { pillarId: values.pillarId },
        });
      }
      record = id
        ? await tx.organizationalFunction.update({
            where: { id },
            data: {
              ...values,
            },
          })
        : await tx.organizationalFunction.create({ data: values });
    } else if (input.kind === "bau") {
      const values = {
        ...input.values,
        startDate: input.values.startDate
          ? new Date(`${input.values.startDate}T00:00:00Z`)
          : null,
        endDate: input.values.endDate
          ? new Date(`${input.values.endDate}T00:00:00Z`)
          : null,
      };
      if (
        values.startDate &&
        values.endDate &&
        values.endDate < values.startDate
      )
        throw new HttpError(400, "Operational period end precedes start");
      if (
        values.positionId &&
        !(await tx.position.findUnique({ where: { id: values.positionId } }))
      )
        throw new HttpError(400, "Position not found");
      if (
        values.teamId &&
        !(await tx.organizationalFunction.findUnique({
          where: { id: values.teamId },
        }))
      )
        throw new HttpError(400, "Team not found");
      record = id
        ? await tx.bauWork.update({ where: { id }, data: values })
        : await tx.bauWork.create({ data: { ...values, id: createId } });
    } else {
      const values = input.values;
      const oldPosition = id
        ? await tx.position.findUniqueOrThrow({ where: { id } })
        : null;
      const gradeCode =
        values.jobGradeCode === undefined
          ? oldPosition?.jobGradeCode
          : values.jobGradeCode;
      values.jobGradeCode = gradeCode ?? null;
      if (gradeCode) {
        const grade = await tx.jobGrade.findUnique({
          where: { code: gradeCode },
        });
        if (!grade) throw new HttpError(400, "Job grade not found");
        values.annualSalary = Number(grade.annualSalary);
        values.benefitsRate = null;
        values.currency = "USD";
        values.annualCost = positionCompensation(
          grade.annualSalary.toString(),
          values.fte,
        ).annualCost;
      } else if (oldPosition?.jobGradeCode) {
        values.annualSalary = null;
        values.benefitsRate = null;
        values.annualCost = null;
      } else if (oldPosition) {
        // Ungraded records retain their current compensation; new entry uses grades.
        values.annualSalary =
          oldPosition.annualSalary === null
            ? null
            : Number(oldPosition.annualSalary);
        values.benefitsRate =
          oldPosition.benefitsRate === null
            ? null
            : Number(oldPosition.benefitsRate);
        values.annualCost = positionAnnualCost({
          ...values,
          annualCost:
            oldPosition.annualCost === null
              ? null
              : Number(oldPosition.annualCost),
        });
        values.currency = oldPosition.currency;
      } else {
        values.annualSalary = null;
        values.benefitsRate = null;
        values.annualCost = null;
      }
      const positions = await tx.position.findMany({
        select: { id: true, managerPositionId: true },
      });
      if (
        values.managerPositionId &&
        !positions.some((p) => p.id === values.managerPositionId)
      )
        throw new HttpError(400, "Reporting position not found");
      if (
        reportingCycle(
          positions.map((p) => ({ id: p.id, managerId: p.managerPositionId })),
          id ?? "new",
          values.managerPositionId ?? null,
        )
      )
        throw new HttpError(400, "Position reporting cannot contain a cycle");
      if (
        values.pillarId &&
        !(await tx.pillar.findUnique({ where: { id: values.pillarId } }))
      )
        throw new HttpError(400, "Pillar not found");
      if (values.teamId === undefined)
        values.teamId = oldPosition?.teamId ?? null;
      if (values.teamId) {
        const team = await tx.organizationalFunction.findUnique({
          where: { id: values.teamId },
        });
        if (!team) throw new HttpError(400, "Team not found");
        if (values.pillarId && team.pillarId !== values.pillarId)
          throw new HttpError(
            400,
            "The team must belong to the position's pillar",
          );
        values.pillarId ??= team.pillarId;
      }
      // Department membership is direct; teams retain their pillar ancestry.
      if (values.departmentId === undefined)
        values.departmentId = oldPosition?.departmentId ?? null;
      const [departments, pillars, teams] = await Promise.all([
        tx.workforceDepartment.findMany(),
        tx.pillar.findMany(),
        tx.organizationalFunction.findMany(),
      ]);
      const hierarchy = { departments, pillars, teams };
      const invalidPlacement = placementError(hierarchy, values);
      if (invalidPlacement) throw new HttpError(400, invalidPlacement);
      if (id) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 4)`;
        const namedLabor = await tx.initiativeTeamEffort.findMany({
          where: { positionId: id },
          select: {
            initiativeId: true,
            positionId: true,
            teamId: true,
            pillarId: true,
          },
        });
        const conflict = positionMoveError(id, values, hierarchy, namedLabor);
        if (conflict) throw new HttpError(409, conflict);
        const assignments = await tx.capacityAssignment.findMany({
          where: { positionId: id },
        });
        if (
          allocationExceeded(
            assignments.map((a) => ({
              ...a,
              startDate: a.startDate.toISOString().slice(0, 10),
              endDate: a.endDate?.toISOString().slice(0, 10) ?? null,
              allocatedFte: Number(a.allocatedFte),
            })),
            values.fte,
          )
        )
          throw new HttpError(
            400,
            "Position FTE cannot fall below overlapping responsibility assignments",
          );
      }
      const date = (v: string | null | undefined) =>
        v ? new Date(`${v}T00:00:00Z`) : v;
      const data = {
        ...values,
        effectiveDate: date(values.effectiveDate),
        anticipatedFillDate: date(values.anticipatedFillDate),
        // Saving from the slide-out confirms the status chosen by the planner.
        statusReview: null,
      };
      record = id
        ? await tx.position.update({ where: { id }, data })
        : await tx.position.create({ data: { ...data, id: createId } });
    }
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: entityType[input.kind],
        entityId: record.id,
        action: `${input.kind}.${id ? "updated" : "created"}`,
        details: { fields: Object.keys(input.values) },
      },
    });
    return { id: record.id };
  });
}
const entityType: Record<WorkforceKind, string> = {
  department: "WorkforceDepartment",
  pillar: "Pillar",
  position: "Position",
  team: "OrganizationalFunction",
  bau: "BauWork",
};
async function findRecord(
  tx: Prisma.TransactionClient,
  kind: WorkforceKind,
  id: string,
): Promise<{
  id: string;
  updatedAt: Date;
  name?: string;
  title?: string;
  pillarId?: string | null;
  leadPositionId?: string | null;
} | null> {
  if (kind === "department")
    return tx.workforceDepartment.findUnique({ where: { id } });
  if (kind === "pillar") return tx.pillar.findUnique({ where: { id } });
  if (kind === "position") return tx.position.findUnique({ where: { id } });
  if (kind === "team")
    return tx.organizationalFunction.findUnique({ where: { id } });
  return tx.bauWork.findUnique({ where: { id } });
}
function referencedCounts<K extends string>(
  counts: Record<K, number>,
  labels: Record<K, string>,
) {
  return (Object.keys(labels) as K[])
    .filter((key) => counts[key] > 0)
    .map((key) => `${labels[key]} (${counts[key]})`);
}

function boundaryUses(
  boundary: PlanningBoundary | undefined,
  kind: WorkforceKind,
  id: string,
) {
  return (
    boundary &&
    ((boundary.kind === kind && boundary.id === id) ||
      (kind === "position" &&
        boundary.sharedPositions?.some((p) => p.positionId === id)))
  );
}

async function planningDeleteBlockers(
  tx: Prisma.TransactionClient,
  kind: WorkforceKind,
  id: string,
) {
  const [settings, scenarios] = await Promise.all([
    tx.applicationSettings.findUnique({
      where: { id: "application" },
      select: { workforceConfiguration: true },
    }),
    tx.planningScenario.findMany({
      select: { title: true, id: true, assumptions: true },
    }),
  ]);
  const blockers: string[] = [];
  const config =
    settings?.workforceConfiguration &&
    workforceConfigurationSchema.parse(settings.workforceConfiguration);
  if (config && boundaryUses(config.defaultPlanningBoundary, kind, id))
    blockers.push("default planning boundary");
  for (const scenario of scenarios) {
    const { planningBoundary, scheduling } = readScenarioAssumptions(
      scenario.assumptions,
    );
    if (
      boundaryUses(planningBoundary, kind, id) ||
      (kind === "position" && Object.hasOwn(scheduling.positionHours, id)) ||
      (kind === "team" && Object.hasOwn(scheduling.teamKinds, id))
    )
      blockers.push(
        `planning assumptions for scenario “${scenario.title}” (${scenario.id})`,
      );
  }
  return blockers;
}
export async function deleteWorkforce(
  actorId: string | null,
  kind: WorkforceKind,
  id: string,
  revision?: string,
) {
  return db().$transaction(async (tx) => {
    // Match lock ordering used by Settings, assistant acceptance, planning and finance.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(87341602)`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 1)`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 2)`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 4)`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
    const before = await findRecord(tx, kind, id);
    if (!before) throw new HttpError(404, "Record not found");
    if (revision && revision !== before.updatedAt.toISOString())
      throw new HttpError(409, "This record changed. Reload before deleting.");
    if (kind === "pillar")
      throw new HttpError(
        400,
        "Pillars are reference data and cannot be deleted here",
      );
    const blockers =
      kind === "bau" ? [] : await planningDeleteBlockers(tx, kind, id);
    if (kind === "department") {
      const pillars = await tx.pillar.count({ where: { departmentId: id } });
      const positions = await tx.position.count({
        where: { departmentId: id },
      });
      if (pillars || positions)
        throw new HttpError(
          409,
          "Move this department's pillars and positions before deleting it",
        );
      if (blockers.length)
        throw new HttpError(
          409,
          `Reassign ${blockers.join(", ")} before deleting this department.`,
        );
      await tx.workforceDepartment.delete({ where: { id } });
    } else if (kind === "bau") {
      await tx.bauWork.delete({ where: { id } });
    } else if (kind === "team") {
      const { _count } = await tx.organizationalFunction.findUniqueOrThrow({
        where: { id },
        select: { _count: true },
      });
      blockers.push(
        ...referencedCounts<keyof Prisma.OrganizationalFunctionCountOutputType>(
          _count,
          {
            responsibleObjectives: "responsible objectives",
            annualBudgetLines: "annual budget lines",
            renewalCycles: "renewal cycles",
            accountableFor: "accountable Domains",
            responsibilities: "responsibilities",
            positions: "positions",
            bauWork: "operational work",
            initiativeEfforts: "initiative labor lines",
            improvements: "responsible initiatives",
            ownedTechnologies: "owned technologies",
            fundedTechnologies: "funded technologies",
          },
        ),
      );
      if (blockers.length)
        throw new HttpError(
          409,
          `Cannot delete this team. Reassign ${blockers.join(", ")}, or mark the team inactive.`,
        );
      await tx.organizationalFunction.delete({ where: { id } });
    } else {
      const { _count } = await tx.position.findUniqueOrThrow({
        where: { id },
        select: { _count: true },
      });
      blockers.push(
        ...referencedCounts<keyof Prisma.PositionCountOutputType>(_count, {
          ledDepartments: "department leadership",
          ledPillars: "pillar leadership",
          ledTeams: "team leadership",
          renewalCycles: "renewal cycles",
          initiativeEfforts: "initiative labor lines",
          ownedCapabilities: "owned Domains",
          ownedObjectives: "owned objectives",
          ownedResponsibilities: "owned responsibilities",
          ownedIssues: "owned deficiencies",
          ownedInitiatives: "owned initiatives",
          ownedTechnologies: "owned technologies",
          skillObservations: "skill observations",
          reportingPositions: "reporting positions",
          scenarioItems: "scenario items",
          financialCosts: "financial costs",
          capacityAssignments: "capacity assignments",
          bauWork: "BAU work",
          responsibilities: "assigned responsibilities",
          initiatives: "assigned initiatives",
        }),
      );
      if (blockers.length)
        throw new HttpError(
          409,
          `Cannot delete this position. Reassign ${blockers.join(", ")} before deleting it.`,
        );
      await tx.position.delete({ where: { id } });
    }
    await tx.changeEvent.create({
      data: {
        actorId,
        entityType: entityType[kind],
        entityId: id,
        action: `${kind}.deleted`,
        details: { name: before.name ?? before.title ?? null },
      },
    });
    return { id };
  });
}
