import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { SpreadsheetPlan } from "@/lib/domain/spreadsheet-import";
import { readPlanningAuditRows, savePlanningInTransaction } from "./planning";
import {
  planningSchemas,
  teamEffortsInput,
  type PlanningRow,
} from "@/lib/domain/planning";

/** New-record batches avoid thousands of network round trips. The caller holds
 * the business locks and has validated the complete graph against that snapshot.
 * Database foreign keys and the enclosing transaction still enforce integrity. */
async function createSpreadsheetRecords(
  tx: Prisma.TransactionClient,
  plan: SpreadsheetPlan,
) {
  const scalar = (change: SpreadsheetPlan["changes"][number]) => {
    const values = planningSchemas[change.kind].parse(change.after.values);
    return {
      id: change.id,
      ...Object.fromEntries(
        Object.entries(values)
          .filter(
            ([key, value]) => !Array.isArray(value) || key === "productOptions",
          )
          .map(([key, value]) => [
            key,
            key.endsWith("Date") && typeof value === "string"
              ? new Date(`${value}T00:00:00Z`)
              : value,
          ]),
      ),
    };
  };
  const issues = plan.changes.filter((c) => c.kind === "issue");
  const initiatives = plan.changes.filter((c) => c.kind === "initiative");
  const technologies = plan.changes.filter((c) => c.kind === "technology");
  if (issues.length)
    await tx.planningIssue.createMany({
      data: issues.map(scalar) as Prisma.PlanningIssueCreateManyInput[],
    });
  if (initiatives.length)
    await tx.initiative.createMany({
      data: initiatives.map(scalar) as Prisma.InitiativeCreateManyInput[],
    });
  if (technologies.length)
    await tx.technology.createMany({
      data: technologies.map(scalar) as Prisma.TechnologyCreateManyInput[],
    });

  const links = new Map<string, { a: string; b: string }[]>();
  function link(table: string, a: string, b: string) {
    const rows = links.get(table) ?? [];
    rows.push({ a, b });
    links.set(table, rows);
  }
  for (const { id, kind, after } of plan.changes) {
    const ids = (field: string) => (after.values[field] ?? []) as string[];
    if (kind === "issue") {
      ids("capabilityIds").forEach((target) =>
        link("_CapabilityToPlanningIssue", target, id),
      );
      ids("initiativeIds").forEach((target) =>
        link("_InitiativeToPlanningIssue", target, id),
      );
      ids("objectiveIds").forEach((target) =>
        link("_BusinessObjectiveToPlanningIssue", target, id),
      );
    } else if (kind === "initiative") {
      ids("issueIds").forEach((target) =>
        link("_InitiativeToPlanningIssue", id, target),
      );
      ids("objectiveIds").forEach((target) =>
        link("_BusinessObjectiveToInitiative", target, id),
      );
      ids("positionIds").forEach((target) =>
        link("_InitiativeToPosition", id, target),
      );
      ids("technologyIds").forEach((target) =>
        link("_InitiativeToTechnology", id, target),
      );
      ids("dependencyIds").forEach((target) =>
        link("_InitiativeDependencies", id, target),
      );
      ids("maturityPrerequisiteIds").forEach((target) =>
        link("_MaturityPrerequisites", target, id),
      );
    } else {
      ids("capabilityIds").forEach((target) =>
        link("_CapabilityToTechnology", target, id),
      );
      ids("responsibilityIds").forEach((target) =>
        link("_ResponsibilityToTechnology", target, id),
      );
      ids("dependencyIds").forEach((target) =>
        link("_TechnologyDependencies", id, target),
      );
      // Prisma's alternativesFor is the B side of this named self-relation.
      ids("alternativeIds").forEach((target) =>
        link("_TechnologyAlternatives", target, id),
      );
    }
  }
  for (const [table, rows] of links)
    await tx.$executeRawUnsafe(
      `INSERT INTO "${table}" ("A", "B") SELECT a, b FROM jsonb_to_recordset($1::jsonb) AS t(a text, b text) ON CONFLICT ("A", "B") DO NOTHING`,
      JSON.stringify(rows),
    );
  const capabilityLinks = initiatives.flatMap(({ id, after }) =>
    (after.values.capabilityIds as string[]).map((capabilityId) => {
      const uplift = after.uplifts?.find(
        (u) => u.capabilityId === capabilityId,
      );
      return {
        initiativeId: id,
        capabilityId,
        uplift: uplift?.uplift ?? 0,
        rationale: uplift?.rationale ?? String(after.values.justification),
        requiredForTarget: !(
          after.values.enhancementCapabilityIds as string[]
        ).includes(capabilityId),
      };
    }),
  );
  if (capabilityLinks.length)
    await tx.initiativeCapability.createMany({ data: capabilityLinks });
  const positionIds = initiatives.flatMap((c) =>
    (c.after.teamEfforts ?? []).flatMap((e) =>
      e.positionId ? [e.positionId] : [],
    ),
  );
  const positions = positionIds.length
    ? await tx.position.findMany({
        where: { id: { in: positionIds } },
        select: { id: true, title: true },
      })
    : [];
  const efforts = initiatives.flatMap(({ id, after }) =>
    teamEffortsInput.parse(after.teamEfforts ?? []).map((e) => ({
      initiativeId: id,
      teamId: e.teamId,
      pillarId: e.pillarId ?? null,
      positionId: e.positionId ?? null,
      role: positions.find((p) => p.id === e.positionId)?.title ?? "",
      hours: e.hours,
      recurringHoursPerMonth: e.recurringHoursPerMonth,
      contributionRole: e.contributionRole,
      supportOrder: e.supportOrder,
      notes: e.notes,
      startDate: e.startDate ? new Date(`${e.startDate}T00:00:00Z`) : null,
      endDate: e.endDate ? new Date(`${e.endDate}T00:00:00Z`) : null,
    })),
  );
  if (efforts.length)
    await tx.initiativeTeamEffort.createMany({ data: efforts });
}
async function saveSpreadsheetChanges(
  tx: Prisma.TransactionClient,
  plan: SpreadsheetPlan,
  actorId: string | null,
) {
  // Create parents without business relationships, allowing forward/circular cross-links.
  // Dependency cycles have already been rejected against the final graph.
  for (const change of plan.changes.filter((c) => c.action === "create")) {
    const shell = { ...change.after.values };
    for (const [key, value] of Object.entries(shell))
      if (Array.isArray(value) && key !== "productOptions") shell[key] = [];
    await savePlanningInTransaction(
      tx,
      actorId,
      change.kind,
      null,
      shell,
      undefined,
      undefined,
      { createId: change.id, validatedBatch: true, audit: false },
    );
  }
  for (const change of plan.changes) {
    const model =
      change.kind === "issue"
        ? tx.planningIssue
        : change.kind === "initiative"
          ? tx.initiative
          : tx.technology;
    // A new parent exists only inside this transaction; existing parents retain the reviewed revision.
    const current = await (model as typeof tx.planningIssue).findUnique({
      where: { id: change.id },
      select: { updatedAt: true },
    });
    const revision =
      change.before?.revision ?? current?.updatedAt.toISOString();
    await savePlanningInTransaction(
      tx,
      actorId,
      change.kind,
      change.id,
      change.after.values,
      revision,
      change.kind === "initiative" ? change.after.teamEfforts : undefined,
      { validatedBatch: true, uplifts: change.after.uplifts, audit: false },
    );
  }
}

/** Persist the reviewed planning changes, then audit their final state within the same transaction. */
export async function persistSpreadsheetPlan(
  tx: Prisma.TransactionClient,
  plan: SpreadsheetPlan,
  actorId: string | null,
) {
  if (!plan.changes.length) return;
  if (plan.changes.every((c) => c.action === "create"))
    await createSpreadsheetRecords(tx, plan);
  else await saveSpreadsheetChanges(tx, plan, actorId);
  const after = new Map<string, PlanningRow>();
  for (const kind of new Set(plan.changes.map((c) => c.kind))) {
    const ids = plan.changes.filter((c) => c.kind === kind).map((c) => c.id);
    for (const row of await readPlanningAuditRows(tx, kind, ids))
      after.set(`${kind}:${row.id}`, row);
  }
  await tx.changeEvent.createMany({
    data: plan.changes.map((change) => ({
      actorId,
      entityType: change.kind === "issue" ? "planningIssue" : change.kind,
      entityId: change.id,
      action: `${change.kind}.${change.action === "create" ? "created" : "updated"}`,
      details: {
        source: "spreadsheet",
        before: change.before,
        after: after.get(`${change.kind}:${change.id}`)!,
      } as unknown as Prisma.InputJsonObject,
    })),
  });
}
