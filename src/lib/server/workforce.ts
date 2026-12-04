import "server-only";
import { assessmentValues } from "@/lib/domain/workforce-assessment";
import { allocationExceeded } from "@/lib/domain/capacity";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";
import {
  reportingCycle,
  positionAnnualCost,
  type WorkforceData,
  type workforceInput,
} from "@/lib/domain/workforce";
import type { z } from "zod";

export async function loadWorkforce(
  client: Prisma.TransactionClient = db(),
): Promise<WorkforceData | null> {
  try {
    const [people, positions, pillars, capabilities, assessments] =
      await Promise.all([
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
      ]);
    return {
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
      assessments: assessments.map((a) => ({
        ...a,
        values: assessmentValues.parse(a.values),
        revision: a.updatedAt.toISOString(),
        createdAt: undefined,
        updatedAt: undefined,
      })),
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
    const before = id
      ? input.kind === "person"
        ? await tx.person.findUnique({ where: { id } })
        : await tx.position.findUnique({ where: { id } })
      : null;
    if (id && !before) throw new HttpError(404, "Record not found");
    if (before && input.revision !== before.updatedAt.toISOString())
      throw new HttpError(409, "This record changed. Reload before saving.");
    let record;
    if (input.kind === "person") {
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
      if (
        ["proposed", "conditional"].includes(values.state) &&
        !values.justification?.trim()
      )
        throw new HttpError(
          400,
          "Additional positions require workload, capability, risk or leadership justification, including evidence still needed",
        );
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
        entityType: input.kind === "person" ? "Person" : "Position",
        entityId: record.id,
        action: `${input.kind}.${id ? "updated" : "created"}`,
        details: { fields: Object.keys(input.values) },
      },
    });
    return { id: record.id };
  });
}
function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
export async function deleteWorkforce(
  actorId: string | null,
  kind: "person" | "position",
  id: string,
  revision?: string,
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 1)`;
    const before =
      kind === "person"
        ? await tx.person.findUnique({ where: { id } })
        : await tx.position.findUnique({ where: { id } });
    if (!before) throw new HttpError(404, "Record not found");
    if (revision && revision !== before.updatedAt.toISOString())
      throw new HttpError(409, "This record changed. Reload before deleting.");
    const blockers: string[] = [];
    if (kind === "person") {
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
        entityType: kind === "person" ? "Person" : "Position",
        entityId: id,
        action: `${kind}.deleted`,
        details: {
          name: "name" in before ? before.name : before.title,
        },
      },
    });
    return { id };
  });
}
