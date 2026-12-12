import "server-only";
import { loadBudgets } from "./budgets";
import { loadRenewals } from "./renewals";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db, nativeTransaction } from "./db";
import { HttpError } from "./errors";
import {
  financeKinds,
  financeSchemas,
  costIdentity,
  type Cost,
  type FinanceKind,
  type FinanceRow,
  type FinanceData,
  type ScenarioItem,
  scenarioReport,
} from "@/lib/domain/finance";
import { methodValuesSchema } from "@/lib/domain/methods";
import {
  startingSelections,
  type startingPoints,
} from "@/lib/domain/scenario-workspace";
import { loadPlanning } from "./planning";
import {
  readScenarioAssumptions,
  scenarioHorizon,
} from "@/lib/domain/scenario-assumptions";
import {
  defaultPlanningBoundary,
  validatePlanningBoundary,
  type PlanningBoundary,
} from "@/lib/domain/planning-boundary";
import { loadWorkforce } from "./workforce";
type Raw = Record<string, unknown> & { id: string; updatedAt: Date };
type Store = {
  findUnique: (q: unknown) => Promise<Raw | null>;
  findMany: (q?: unknown) => Promise<Raw[]>;
  create: (q: unknown) => Promise<Raw>;
  update: (q: unknown) => Promise<Raw>;
};
const models = {
  scenario: "planningScenario",
  item: "scenarioItem",
  target: "annualCapabilityTarget",
  budget: "scenarioBudget",
  cost: "financialCost",
} as const;
function store(tx: Prisma.TransactionClient, name: string) {
  return (tx as unknown as Record<string, unknown>)[name] as Store;
}
function view(kind: FinanceKind, raw: Raw): FinanceRow {
  const values: FinanceRow["values"] = {};
  for (const [k, v] of Object.entries(raw)) {
    if (["id", "createdAt", "updatedAt"].includes(k)) continue;
    values[k] =
      v instanceof Date
        ? v.toISOString().slice(0, 10)
        : v !== null && typeof v === "object"
          ? k === "amount" || k === "baselineAnnualCost"
            ? String(v)
            : Number(v)
          : (v as FinanceRow["values"][string]);
  }
  return { id: raw.id, kind, revision: raw.updatedAt.toISOString(), values };
}
export async function loadFinance(
  tx: Prisma.TransactionClient = db(),
): Promise<FinanceData> {
  // Independent reads run together; kinds keep their order.
  const [rowsByKind, versions, renewals, annualBudgets] = await Promise.all([
    Promise.all(
      financeKinds.map(async (kind) =>
        (
          await store(tx, models[kind]).findMany({
            orderBy: [{ title: "asc" }, { id: "asc" }],
          })
        ).map((r) => view(kind, r)),
      ),
    ),
    tx.planningMethodVersion.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
    loadRenewals(tx),
    loadBudgets(tx),
  ]);
  const rows: FinanceRow[] = rowsByKind.flat();
  const methods = versions.map((m) => ({
    ...m,
    values: methodValuesSchema.parse(m.values),
    effectiveDate: m.effectiveDate.toISOString().slice(0, 10),
    createdAt: m.createdAt.toISOString(),
  }));
  return { rows, methods, renewals, annualBudgets };
}
export async function saveFinance(
  actorId: string | null,
  kind: FinanceKind,
  id: string | null,
  input: unknown,
  revision?: string,
  transaction?: Prisma.TransactionClient,
  createId?: string,
) {
  const values = financeSchemas[kind].parse(input) as FinanceRow["values"];
  try {
    return await nativeTransaction(
      transaction,
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
        const target = store(tx, models[kind]);
        const before = id ? await target.findUnique({ where: { id } }) : null;
        if (id && !before)
          throw new HttpError(404, "Planning record not found");
        if (before && revision !== before.updatedAt.toISOString())
          throw new HttpError(
            409,
            "Record changed. Reload before saving; entered work is retained.",
          );
        const refs = {
          scenarioId: "planningScenario",
          methodVersionId: "planningMethodVersion",
          positionId: "position",
          initiativeId: "initiative",
          technologyId: "technology",
          capabilityId: "capability",
        };
        for (const [key, model] of Object.entries(refs))
          if (
            values[key] &&
            !(await store(tx, model).findUnique({ where: { id: values[key] } }))
          )
            throw new HttpError(400, `Invalid relationship: ${key}`);
        if (values.scenarioId) {
          const parent = await tx.planningScenario.findUniqueOrThrow({
            where: { id: String(values.scenarioId) },
          });
          if (
            typeof values.year === "number" &&
            (values.year < parent.startYear ||
              values.year >= parent.startYear + scenarioHorizon(parent))
          )
            throw new HttpError(
              400,
              "Year must fall within the selected planning horizon",
            );
        }
        if (kind === "scenario") {
          const assumptions = readScenarioAssumptions(values.assumptions);
          if (!id || assumptions.planningBoundary) {
            const workforce = await loadWorkforce(tx);
            if (!workforce)
              throw new HttpError(409, "Workforce records unavailable");
            if (!id && !assumptions.planningBoundary) {
              assumptions.planningBoundary = defaultPlanningBoundary(workforce);
              values.assumptions = JSON.stringify(assumptions);
            }
            const error = validatePlanningBoundary(
              workforce,
              assumptions.planningBoundary!,
            );
            if (error) throw new HttpError(400, error);
          }
        }
        if (kind === "scenario" && id) {
          const year = Number(values.startYear);
          const lastYear = year + scenarioHorizon(values) - 1;
          const dated =
            (await tx.annualCapabilityTarget.count({
              where: {
                scenarioId: id,
                OR: [{ year: { lt: year } }, { year: { gt: lastYear } }],
              },
            })) +
            (await tx.scenarioBudget.count({
              where: {
                scenarioId: id,
                amount: { not: null },
                OR: [{ year: { lt: year } }, { year: { gt: lastYear } }],
              },
            }));
          if (dated)
            throw new HttpError(
              400,
              "Move existing targets/budgets into the new horizon before changing its start",
            );
        }
        if (kind === "cost") {
          const v = values as Cost;
          if (v.component === "additional" && !v.identity)
            v.identity = `additional:${randomUUID()}`;
          if (
            v.component === "additional" &&
            !v.identity.startsWith("additional:")
          )
            throw new HttpError(
              400,
              "Additional cost identities must start additional:; resource identities are reserved",
            );
          if (
            v.component !== "additional" &&
            v.positionId &&
            v.component !== "resource-recurring"
          )
            throw new HttpError(
              400,
              "Positions have one primary recurring salary line; use an additional identity for distinct costs",
            );
          if (
            v.component !== "additional" &&
            v.initiativeId &&
            !["resource-once", "resource-recurring"].includes(v.component)
          )
            throw new HttpError(
              400,
              "Invalid initiative primary cost component",
            );
          if (
            v.component !== "additional" &&
            v.technologyId &&
            ![
              "resource-once",
              "resource-license",
              "resource-operating",
            ].includes(v.component)
          )
            throw new HttpError(
              400,
              "Use implementation/licensing/operating identities for technology",
            );
          values.identity = costIdentity(v);
        }
        if (kind === "item" && values.included && values.positionId) {
          const position = await tx.position.findUniqueOrThrow({
            where: { id: String(values.positionId) },
          });
          if (position.status === "conditional") {
            const scenario = await tx.planningScenario.findUniqueOrThrow({
              where: { id: String(values.scenarioId) },
            });
            if (
              !scenario.conditional ||
              scenario.evidenceStatus !== "illustrative"
            )
              throw new HttpError(
                400,
                "Conditional roles belong only to separately labelled illustrative alternatives; document evidence and explicitly promote a justified proposal before funding it",
              );
          }
        }
        const data = Object.fromEntries(
          Object.entries(values).map(([k, v]) => [
            k,
            k.endsWith("Date") && typeof v === "string"
              ? new Date(`${v}T00:00:00Z`)
              : v,
          ]),
        );
        if (kind === "scenario" && values.isDefault)
          await tx.planningScenario.updateMany({
            where: { isDefault: true, ...(id ? { id: { not: id } } : {}) },
            data: { isDefault: false },
          });
        const record = id
          ? await target.update({ where: { id }, data })
          : await target.create({
              data: { ...data, id: createId ?? randomUUID() },
            });
        if (kind !== "scenario" && kind !== "cost" && values.scenarioId)
          await tx.planningScenario.update({
            where: { id: String(values.scenarioId) },
            data: { updatedAt: new Date() },
          });
        await tx.changeEvent.create({
          data: {
            actorId,
            entityType: models[kind],
            entityId: record.id,
            action: `${models[kind]}.${id ? "updated" : "created"}`,
            details: {
              before: before ? view(kind, before).values : null,
              after: view(kind, record).values,
            } as Prisma.InputJsonObject,
          },
        });
        return { id: record.id, revision: record.updatedAt.toISOString() };
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
  } catch (error) {
    if ((error as { code?: string }).code === "P2002")
      throw new HttpError(
        409,
        "That scenario member, annual target/budget or cost identity already exists. Edit it instead.",
      );
    throw error;
  }
}
/**
 * Delete a funding scenario or one of its lines. A scenario takes its own
 * inclusions, targets and budgets with it; shared initiatives, positions and
 * technology are untouched.
 */
export async function deleteFinance(
  actorId: string | null,
  kind: FinanceKind,
  id: string,
  revision?: string,
) {
  return db().$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
      const target = store(tx, models[kind]) as Store & {
        delete: (q: unknown) => Promise<Raw>;
      };
      const before = await target.findUnique({ where: { id } });
      if (!before) throw new HttpError(404, "Planning record not found");
      if (revision && revision !== before.updatedAt.toISOString())
        throw new HttpError(409, "Record changed. Reload before deleting.");
      if (kind === "scenario") {
        await tx.scenarioItem.deleteMany({ where: { scenarioId: id } });
        await tx.annualCapabilityTarget.deleteMany({
          where: { scenarioId: id },
        });
        await tx.scenarioBudget.deleteMany({ where: { scenarioId: id } });
      }
      await target.delete({ where: { id } });
      if (kind !== "scenario" && kind !== "cost" && before.scenarioId)
        await tx.planningScenario.update({
          where: { id: String(before.scenarioId) },
          data: { updatedAt: new Date() },
        });
      await tx.changeEvent.create({
        data: {
          actorId,
          entityType: models[kind],
          entityId: id,
          action: `${models[kind]}.deleted`,
          details: {
            before: view(kind, before).values,
            after: null,
          } as Prisma.InputJsonObject,
        },
      });
      return { id };
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}

/** Create/duplicate all decisions atomically; no enterprise resource is written. */
export async function createScenario(
  actorId: string | null,
  input: {
    title: string;
    startingPoint: (typeof startingPoints)[number];
    startYear: number;
    sourceId: string | null;
    horizonYears?: number;
    planningBoundary?: PlanningBoundary;
  },
) {
  return db().$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
      const data = await loadFinance(tx);
      const source =
        input.startingPoint === "Duplicate Existing Scenario"
          ? data.rows.find(
              (r) => r.kind === "scenario" && r.id === input.sourceId,
            )
          : undefined;
      if (input.startingPoint === "Duplicate Existing Scenario" && !source)
        throw new HttpError(404, "Source scenario not found");
      const method = data.methods[0];
      if (!method && !source)
        throw new HttpError(409, "Configure planning assumptions first");
      const values = financeSchemas.scenario.parse(
        source
          ? {
              ...source.values,
              title: input.title,
              active: true,
              isDefault: false,
            }
          : {
              title: input.title,
              kind: "alternative-funding",
              source: input.startingPoint,
              methodVersionId: method.id,
              startYear: input.startYear,
              fiscalStartMonth: method.values.fiscalStartMonth,
              currency: method.values.currency,
              active: true,
              isDefault: !data.rows.some(
                (r) => r.kind === "scenario" && r.values.isDefault,
              ),
            },
      );
      const [planning, workforce] = source
        ? [null, null]
        : await Promise.all([loadPlanning(tx), loadWorkforce(tx)]);
      if (!source && !workforce)
        throw new HttpError(409, "Workforce records unavailable");
      const seeded = source
        ? null
        : startingSelections(input.startingPoint, data, planning!);
      if (!source) {
        const error = validatePlanningBoundary(
          workforce!,
          input.planningBoundary ?? defaultPlanningBoundary(workforce!),
        );
        if (error) throw new HttpError(400, error);
      }
      const id = randomUUID();
      values.assumptions = source
        ? (values.assumptions ?? "{}")
        : JSON.stringify({
            ...readScenarioAssumptions(
              seeded?.assumptions ?? values.assumptions ?? "{}",
            ),
            horizonYears: input.horizonYears ?? 5,
            fundingLimitBasis: "new-investment",
            planningBoundary:
              input.planningBoundary ?? defaultPlanningBoundary(workforce!),
          });
      await tx.planningScenario.create({
        data: {
          ...values,
          id,
          assumptions: values.assumptions,
        },
      });
      if (seeded)
        await tx.scenarioItem.createMany({
          data: seeded.items.map((i) => ({
            ...i,
            id: randomUUID(),
            scenarioId: id,
          })),
        });
      if (source) {
        for (const kind of ["item", "budget", "target"] as const) {
          for (const row of data.rows.filter(
            (r) => r.kind === kind && r.values.scenarioId === source.id,
          )) {
            const copied = Object.fromEntries(
              Object.entries(row.values).map(([k, v]) => [
                k,
                k.endsWith("Date") && typeof v === "string"
                  ? new Date(`${v}T00:00:00Z`)
                  : v,
              ]),
            );
            await store(tx, models[kind]).create({
              data: { ...copied, id: randomUUID(), scenarioId: id },
            });
          }
        }
      }
      await tx.changeEvent.create({
        data: {
          actorId,
          entityType: "planningScenario",
          entityId: id,
          action: "planningScenario.created",
          details: {
            startingPoint: input.startingPoint,
            sourceId: source?.id ?? null,
            after: values,
          } as Prisma.InputJsonObject,
        },
      });
      return { id };
    },
    { isolationLevel: "RepeatableRead", timeout: 30000, maxWait: 10000 },
  );
}

export async function saveScenarioDecisions(
  actorId: string | null,
  id: string,
  input: {
    revision: string;
    assumptions?: string;
    items: ScenarioItem[];
    budgets: {
      title: string;
      scenarioId: string;
      year: number;
      amount: string | null;
      source: string;
    }[];
  },
  transaction?: Prisma.TransactionClient,
) {
  return nativeTransaction(
    transaction,
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
      const before = await tx.planningScenario.findUnique({ where: { id } });
      if (!before) throw new HttpError(404, "Scenario not found");
      if (before.updatedAt.toISOString() !== input.revision)
        throw new HttpError(
          409,
          "Scenario changed. Reload before saving; entered work is retained.",
        );
      if (input.assumptions !== undefined) {
        const boundary = readScenarioAssumptions(
          input.assumptions,
        ).planningBoundary;
        if (boundary) {
          const workforce = await loadWorkforce(tx);
          if (!workforce)
            throw new HttpError(409, "Workforce records unavailable");
          const error = validatePlanningBoundary(workforce, boundary);
          if (error) throw new HttpError(400, error);
        }
        // A title removed from Workforce later is skipped, never a blocked save.
        const kept = new Set(
          readScenarioAssumptions(before.assumptions).addedPeople?.map(
            (p) => p.id,
          ),
        );
        for (const added of readScenarioAssumptions(input.assumptions)
          .addedPeople ?? [])
          if (
            !kept.has(added.id) &&
            !(await tx.position.findUnique({ where: { id: added.positionId } }))
          )
            throw new HttpError(400, "That title is no longer in Workforce");
      }
      const previousItems = await tx.scenarioItem.findMany({
        where: { scenarioId: id },
      });
      const previousBudgets = await tx.scenarioBudget.findMany({
        where: { scenarioId: id },
      });
      const horizonYears = scenarioHorizon({
        assumptions: input.assumptions ?? before.assumptions,
      });
      const lastYear = before.startYear + horizonYears - 1;
      if (
        (await tx.annualCapabilityTarget.count({
          where: {
            scenarioId: id,
            OR: [
              { year: { lt: before.startYear } },
              { year: { gt: lastYear } },
            ],
          },
        })) ||
        previousBudgets.some(
          (b) =>
            b.amount !== null &&
            (b.year < before.startYear || b.year > lastYear),
        )
      )
        throw new HttpError(
          400,
          "Move existing targets/budgets into the new horizon before changing its duration",
        );
      const seen = new Set<string>();
      for (const item of input.items) {
        if (item.scenarioId !== id)
          throw new HttpError(400, "Scenario mismatch");
        const field = item.initiativeId
          ? "initiativeId"
          : item.technologyId
            ? "technologyId"
            : "positionId";
        const ref = String(item[field]);
        if (seen.has(`${field}:${ref}`))
          throw new HttpError(400, "Duplicate investment");
        seen.add(`${field}:${ref}`);
        const resource = await store(
          tx,
          field === "initiativeId"
            ? "initiative"
            : field === "technologyId"
              ? "technology"
              : "position",
        ).findUnique({ where: { id: ref } });
        if (!resource) throw new HttpError(400, "Investment no longer exists");
        if (
          field === "positionId" &&
          resource.status === "conditional" &&
          item.included &&
          (!before.conditional || before.evidenceStatus !== "illustrative")
        )
          throw new HttpError(
            400,
            "Conditional positions require a separately labelled illustrative scenario",
          );
        const existing = previousItems.find((i) => i[field] === ref);
        const values = {
          ...item,
          startDate: item.startDate
            ? new Date(`${item.startDate}T00:00:00Z`)
            : null,
          endDate: item.endDate ? new Date(`${item.endDate}T00:00:00Z`) : null,
        };
        if (existing) {
          const current = view("item", existing as unknown as Raw).values;
          if (
            Object.entries(item).every(([key, value]) => current[key] === value)
          )
            continue;
        }
        if (existing)
          await tx.scenarioItem.update({
            where: { id: existing.id },
            data: values,
          });
        else await tx.scenarioItem.create({ data: values });
      }
      const years = new Set<number>();
      for (const budget of input.budgets) {
        if (
          budget.scenarioId !== id ||
          budget.year < before.startYear ||
          budget.year > lastYear ||
          years.has(budget.year)
        )
          throw new HttpError(400, "Invalid funding year");
        years.add(budget.year);
        const previous = previousBudgets.find((b) => b.year === budget.year);
        if (
          previous &&
          previous.title === budget.title &&
          previous.source === budget.source &&
          (previous.amount === null
            ? budget.amount === null
            : budget.amount !== null && previous.amount.equals(budget.amount))
        )
          continue;
        await tx.scenarioBudget.upsert({
          where: { scenarioId_year: { scenarioId: id, year: budget.year } },
          create: budget,
          update: budget,
        });
      }
      const after = await tx.planningScenario.update({
        where: { id },
        data: {
          assumptions: input.assumptions ?? before.assumptions,
          updatedAt: new Date(),
        },
      });
      // Validate source reconciliation within the write transaction. Unknown amounts
      // remain valid incomplete inputs; competing coverage must roll back atomically.
      const [finance, planning, workforce] = await Promise.all([
        loadFinance(tx),
        loadPlanning(tx),
        loadWorkforce(tx),
      ]);
      if (!workforce) throw new HttpError(409, "Workforce records unavailable");
      try {
        scenarioReport(
          finance,
          planning,
          workforce,
          [],
          finance.rows.find((r) => r.id === id && r.kind === "scenario")!,
        );
      } catch (error) {
        throw new HttpError(
          400,
          error instanceof Error
            ? error.message
            : "Financial reconciliation failed",
        );
      }
      await tx.changeEvent.create({
        data: {
          actorId,
          entityType: "planningScenario",
          entityId: id,
          action: "planningScenario.decisionsSaved",
          details: JSON.parse(
            JSON.stringify({
              before: {
                assumptions: before.assumptions,
                items: previousItems,
                budgets: previousBudgets,
              },
              after: input,
            }),
          ) as Prisma.InputJsonObject,
        },
      });
      return { id: after.id, revision: after.updatedAt.toISOString() };
    },
    { timeout: 30000, maxWait: 10000 },
  );
}
