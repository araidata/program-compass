import "server-only";
import {
  assessmentValues,
  productiveHours,
} from "@/lib/domain/workforce-assessment";
import { allocationExceeded } from "@/lib/domain/capacity";
import {
  effectiveEffortDates,
  FALLBACK_PRODUCTIVE_HOURS,
} from "@/lib/domain/team-capacity";
import type { Prisma } from "@/generated/prisma/client";
import { improvementLabor, parsePeriod } from "@/lib/domain/improvements";
import { loadMethods } from "./methods";
import { db } from "./db";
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
      people,
      positions,
      pillars,
      capabilities,
      assessments,
      teams,
      bauWork,
      efforts,
    ] = await Promise.all([
      client.person.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }] }),
      client.position.findMany({
        orderBy: [{ title: "asc" }, { id: "asc" }],
      }),
      client.pillar.findMany({ orderBy: { sortOrder: "asc" } }),
      client.capability.findMany({
        include: { pillars: { include: { pillar: true } } },
        orderBy: { sortOrder: "asc" },
      }),
      client.workforceAssessment.findMany({
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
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
          teamEfforts: true,
        },
      }),
    ]);
    const fiscalStartMonth = (await loadMethods()).values.fiscalStartMonth;
    const date = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
    const parsedAssessments = assessments.map((a) => ({
      ...a,
      values: assessmentValues.parse(a.values),
      revision: a.updatedAt.toISOString(),
      createdAt: undefined,
      updatedAt: undefined,
    }));
    // Gross hours minus deductions, so editing the assumptions changes team capacity.
    const activeCapacity = parsedAssessments.find((a) => a.active)?.values
      .capacity;
    const assessed = activeCapacity ? productiveHours(activeCapacity) : null;
    return {
      defaultProductiveHours:
        assessed && assessed > 0 ? assessed : FALLBACK_PRODUCTIVE_HOURS,
      teams: teams.map((t) => ({
        id: t.id,
        name: t.name,
        pillarId: t.pillarId,
        leadPersonId: t.leadPersonId,
        description: t.description,
        active: t.active,
        responsibilityCount: t._count.responsibilities,
        revision: t.updatedAt.toISOString(),
      })),
      bauWork: bauWork.map((b) => ({
        id: b.id,
        positionId: b.positionId,
        title: b.title,
        hoursPerYear: Number(b.hoursPerYear),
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
            teamId: e.teamId,
            role: e.role,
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
      connectedPlan: await (async () => {
        const receipt = await client.changeEvent.findFirst({
          where: { action: "acme.plan.linked" },
          orderBy: { createdAt: "desc" },
        });
        const details = receipt?.details as
          | {
              name?: string;
              positionIds?: string[];
              preferredScenarioId?: string;
            }
          | undefined;
        return details?.name &&
          details.positionIds &&
          details.preferredScenarioId
          ? {
              name: details.name,
              positionIds: details.positionIds,
              preferredScenarioId: details.preferredScenarioId,
            }
          : undefined;
      })(),
      assessments: parsedAssessments,
      people: people.map((p) => ({
        id: p.id,
        name: p.name,
        title: p.title,
        managerId: p.managerId,
        active: p.active,
        revision: p.updatedAt.toISOString(),
      })),
      positions: positions.map((p) => ({
        id: p.id,
        title: p.title,
        pillarId: p.pillarId,
        personId: p.personId,
        state: p.state,
        managerPositionId: p.managerPositionId,
        fte: Number(p.fte),
        annualCost: p.annualCost === null ? null : Number(p.annualCost),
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
      pillars: pillars.map(({ id, key, name }) => ({ id, key, name })),
      ownership: capabilities.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        ownerPersonId: c.ownerPersonId,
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
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 1)`;
    const before = id ? await findRecord(tx, input.kind, id) : null;
    if (id && !before) throw new HttpError(404, "Record not found");
    if (before && input.revision !== before.updatedAt.toISOString())
      throw new HttpError(409, "This record changed. Reload before saving.");
    let record: { id: string };
    if (input.kind === "team") {
      const values = input.values;
      if (!(await tx.pillar.findUnique({ where: { id: values.pillarId } })))
        throw new HttpError(400, "Pillar not found");
      if (
        values.leadPersonId &&
        !(await tx.person.findUnique({ where: { id: values.leadPersonId } }))
      )
        throw new HttpError(400, "Team lead not found");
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
      if (id) {
        const mismatched = await tx.position.count({
          where: {
            teamId: id,
            pillarId: { not: values.pillarId },
            NOT: { pillarId: null },
          },
        });
        if (mismatched)
          throw new HttpError(
            400,
            "Positions in this team belong to another pillar. Move them first.",
          );
      }
      record = id
        ? await tx.organizationalFunction.update({
            where: { id },
            data: values,
          })
        : await tx.organizationalFunction.create({ data: values });
    } else if (input.kind === "bau") {
      const values = input.values;
      if (!(await tx.position.findUnique({ where: { id: values.positionId } })))
        throw new HttpError(400, "Position not found");
      record = id
        ? await tx.bauWork.update({ where: { id }, data: values })
        : await tx.bauWork.create({ data: values });
    } else if (input.kind === "person") {
      const values = input.values;
      const people = await tx.person.findMany({
        select: { id: true, managerId: true },
      });
      if (values.managerId && !people.some((p) => p.id === values.managerId))
        throw new HttpError(400, "Manager not found");
      if (reportingCycle(people, id ?? "new", values.managerId))
        throw new HttpError(400, "Reporting lines cannot contain a cycle");
      record = id
        ? await tx.person.update({ where: { id }, data: values })
        : await tx.person.create({ data: values });
    } else {
      const values = input.values;
      values.annualCost = positionAnnualCost(values);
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
      if (
        values.personId &&
        !(await tx.person.findFirst({
          where: { id: values.personId, active: true },
        }))
      )
        throw new HttpError(400, "Choose an active person");
      if (values.state !== "authorized" && values.personId)
        throw new HttpError(
          400,
          "Only authorized positions can have an incumbent",
        );
      if (values.personId) {
        const others = await tx.position.findMany({
          where: {
            personId: values.personId,
            state: "authorized",
            ...(id ? { id: { not: id } } : {}),
          },
        });
        if (others.reduce((s, p) => s + Number(p.fte), values.fte) > 1.00001)
          throw new HttpError(
            400,
            "A person's total authorized allocation cannot exceed 1 FTE",
          );
      }
      if (id) {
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
      record = id
        ? await tx.position.update({ where: { id }, data: values })
        : await tx.position.create({ data: values });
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
  person: "Person",
  position: "Position",
  team: "OrganizationalFunction",
  bau: "BauWork",
};
async function findRecord(
  tx: Prisma.TransactionClient,
  kind: WorkforceKind,
  id: string,
): Promise<{ updatedAt: Date; name?: string; title?: string } | null> {
  if (kind === "person") return tx.person.findUnique({ where: { id } });
  if (kind === "position") return tx.position.findUnique({ where: { id } });
  if (kind === "team")
    return tx.organizationalFunction.findUnique({ where: { id } });
  return tx.bauWork.findUnique({ where: { id } });
}
function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
export async function deleteWorkforce(
  actorId: string | null,
  kind: WorkforceKind,
  id: string,
  revision?: string,
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 1)`;
    const before = await findRecord(tx, kind, id);
    if (!before) throw new HttpError(404, "Record not found");
    if (revision && revision !== before.updatedAt.toISOString())
      throw new HttpError(409, "This record changed. Reload before deleting.");
    const blockers: string[] = [];
    if (kind === "bau") {
      await tx.bauWork.delete({ where: { id } });
    } else if (kind === "team") {
      const [positions, responsibilities, capabilities, efforts] =
        await Promise.all([
          tx.position.count({ where: { teamId: id } }),
          tx.responsibility.count({ where: { functionId: id } }),
          tx.capability.count({ where: { accountableFunctionId: id } }),
          tx.initiativeTeamEffort.count({ where: { teamId: id } }),
        ]);
      if (positions) blockers.push(plural(positions, "position"));
      if (responsibilities)
        blockers.push(plural(responsibilities, "responsibility"));
      if (capabilities)
        blockers.push(`accountable for ${plural(capabilities, "capability")}`);
      if (efforts) blockers.push(`effort on ${plural(efforts, "initiative")}`);
      if (blockers.length)
        throw new HttpError(
          409,
          `Cannot delete: ${blockers.join(", ")}. Move those first, or mark the team inactive.`,
        );
      await tx.organizationalFunction.delete({ where: { id } });
    } else if (kind === "person") {
      const [positions, reports, assignments, skills] = await Promise.all([
        tx.position.count({ where: { personId: id } }),
        tx.person.count({ where: { managerId: id } }),
        tx.capacityAssignment.count({ where: { personId: id } }),
        tx.skillObservation.count({ where: { personId: id } }),
      ]);
      if (positions)
        blockers.push(`incumbent in ${plural(positions, "position")}`);
      if (reports)
        blockers.push(
          `manager of ${reports} ${reports === 1 ? "person" : "people"}`,
        );
      if (assignments)
        blockers.push(plural(assignments, "capacity assignment"));
      if (skills) blockers.push(plural(skills, "skill observation"));
      if (blockers.length)
        throw new HttpError(
          409,
          `Cannot delete: ${blockers.join(", ")}. Reassign or delete those first, or mark the person inactive.`,
        );
      // Ownership of capabilities, objectives and planning records is cleared (on delete set null).
      await tx.person.delete({ where: { id } });
    } else {
      const [reporting, items, costs, assignments] = await Promise.all([
        tx.position.count({ where: { managerPositionId: id } }),
        tx.scenarioItem.count({ where: { positionId: id } }),
        tx.financialCost.count({ where: { positionId: id } }),
        tx.capacityAssignment.count({ where: { positionId: id } }),
      ]);
      if (reporting)
        blockers.push(`${plural(reporting, "position")} report to it`);
      if (items) blockers.push(`used by ${plural(items, "scenario item")}`);
      if (costs) blockers.push(`has ${plural(costs, "financial cost")}`);
      if (assignments)
        blockers.push(plural(assignments, "capacity assignment"));
      if (blockers.length)
        throw new HttpError(
          409,
          `Cannot delete: ${blockers.join(", ")}. Reassign or delete those first, or mark the position retired.`,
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
