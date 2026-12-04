import "server-only";
import { loadFinance } from "./finance";
import type { FinanceData } from "@/lib/domain/finance";
import { loadCapacity } from "./capacity";
import type { CapacityData } from "@/lib/domain/capacity";
import { loadAlignment } from "./alignment";
import type { AlignmentData } from "@/lib/domain/alignment";
import { loadPlanning } from "./planning";
import type { PlanningData } from "@/lib/domain/planning";
import { capabilityInclude, toView } from "./capabilities";
import { loadContext } from "./context";
import { loadWorkforce } from "./workforce";
import {
  defaultMethods,
  methodValuesSchema,
  type Methods,
} from "@/lib/domain/methods";
import type { CapabilityView } from "@/lib/domain/capabilities";
import type { ContextData } from "@/lib/domain/context";
import type { WorkforceData } from "@/lib/domain/workforce";
import type { Prisma } from "@/generated/prisma/client";
export type SnapshotDataset = {
  assessmentName?: string | null;
  version: 2;
  capacity?: CapacityData;
  finance?: FinanceData;
  planning?: PlanningData;
  alignment?: AlignmentData;
  capturedAt: string;
  methods: Methods;
  capabilities: CapabilityView[];
  legacyCapabilities?: CapabilityView[];
  context: ContextData | null;
  workforce: WorkforceData | null;
  references: unknown;
  functionOptions: {
    key: string;
    name: string;
    functions: { id: string; name: string }[];
  }[];
  history: unknown[];
};
export async function captureDataset(
  tx: Prisma.TransactionClient,
): Promise<SnapshotDataset> {
  const record = await tx.planningMethodVersion.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const methods: Methods = record
    ? {
        ...record,
        values: methodValuesSchema.parse(record.values),
        effectiveDate: record.effectiveDate.toISOString().slice(0, 10),
        createdAt: record.createdAt.toISOString(),
      }
    : defaultMethods;
  const caps = await tx.capability.findMany({
    include: capabilityInclude,
    orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
  });
  const pillars = await tx.pillar.findMany({
    include: { functions: true },
    orderBy: { sortOrder: "asc" },
  });
  const functionOptions = pillars.map((p) => ({
    key: p.key,
    name: p.name,
    functions: p.functions.map((f) => ({ id: f.id, name: f.name })),
  }));
  const finance = await loadFinance(tx);
  const assessmentName =
    (await tx.applicationSettings.findUnique({ where: { id: "application" } }))
      ?.currentAssessmentName ?? null;
  const capacity = await loadCapacity(tx);
  const alignment = await loadAlignment(tx);
  const planning = await loadPlanning(tx);
  const context = await loadContext(tx);
  const workforce = await loadWorkforce(tx);
  const history = await tx.changeEvent.findMany({
    where: {
      entityType: {
        in: [
          "Capability",
          "Person",
          "Position",
          "WorkforceAssessment",
          "BusinessObjective",
          "BusinessThreat",
          "PlanningMethodVersion",
          "responsibility",
          "planningIssue",
          "initiative",
          "technology",
          "RequirementAssessment",
          "planningScenario",
          "scenarioItem",
          "annualCapabilityTarget",
          "scenarioBudget",
          "financialCost",
          "workActivity",
          "capacityAssignment",
          "skillObservation",
          "workforceConstraint",
        ],
      },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { actor: { select: { name: true } } },
  });
  return JSON.parse(
    JSON.stringify({
      version: 2,
      assessmentName,
      capacity,
      finance,
      planning,
      alignment,
      capturedAt: new Date().toISOString(),
      methods,
      capabilities: caps
        .filter((c) => !c.archived)
        .map((c) => toView(c, methods)),
      legacyCapabilities: caps
        .filter((c) => c.archived)
        .map((c) => toView(c, methods)),
      context,
      workforce,
      functionOptions,
      references: { frameworks: alignment.frameworks },
      history,
    }),
  ) as SnapshotDataset;
}
