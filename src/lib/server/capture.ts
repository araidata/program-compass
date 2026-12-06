import "server-only";
import {
  enterpriseImprovementDates,
  plannedMaturity,
  type EnterpriseDate,
  type MaturityProjection,
} from "@/lib/domain/maturity-projection";
import { buildImprovementPlan } from "@/lib/domain/improvement-plan";
import { fiscalYearPeriod } from "@/lib/domain/improvements";
import { loadFinance } from "./finance";
import type { FinanceData } from "@/lib/domain/finance";
import { scenarioReport } from "@/lib/domain/finance";
import {
  scenarioSchedule,
  type ScenarioSchedule,
} from "@/lib/domain/scenario-schedule";
import { loadCapacity } from "./capacity";
import type { CapacityData } from "@/lib/domain/capacity";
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
  scenarioResults?: Record<string, ReturnType<typeof scenarioReport>>;
  plannedMaturity?: MaturityProjection;
  /** Enterprise improvement completion dates (commitment, else forecast). Absent in older captures. */
  plannedDates?: EnterpriseDate[];
  scenarioSchedules?: Record<string, ScenarioSchedule>;
  planning?: PlanningData;
  capturedAt: string;
  methods: Methods;
  capabilities: CapabilityView[];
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
  const capacity = await loadCapacity(tx, "linked");
  const planning = await loadPlanning(tx);
  const context = await loadContext(tx);
  const workforce = await loadWorkforce(tx);
  const history = await tx.changeEvent.findMany({
    where: {
      entityType: {
        in: [
          "Capability",
          "Position",
          "JobGrade",
          "BusinessObjective",
          "BusinessThreat",
          "PlanningMethodVersion",
          "responsibility",
          "planningIssue",
          "initiative",
          "technology",
          "planningScenario",
          "scenarioItem",
          "annualCapabilityTarget",
          "scenarioBudget",
          "financialCost",
          "annualBudgetPlan",
          "annualBudgetLine",
          "renewalCycle",
          "renewalObligation",
          "renewalComment",
          "renewalProduct",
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
  const capabilityViews = caps.map((c) => toView(c, methods));
  const scenarioResults = workforce
    ? Object.fromEntries(
        finance.rows
          .filter((r) => r.kind === "scenario")
          .map((s) => [
            s.id,
            scenarioReport(finance, planning, workforce, capabilityViews, s),
          ]),
      )
    : undefined;
  const scenarioSchedules =
    workforce && scenarioResults
      ? Object.fromEntries(
          finance.rows
            .filter((r) => r.kind === "scenario")
            .map((s) => [
              s.id,
              scenarioSchedule(
                finance,
                planning,
                workforce,
                capabilityViews,
                s,
                scenarioResults[s.id],
              ),
            ]),
        )
      : undefined;
  const capturedAt = new Date().toISOString();
  const plan = buildImprovementPlan(
    planning,
    workforce,
    methods,
    capturedAt.slice(0, 10),
  );
  const maturity = plannedMaturity(
    capabilityViews,
    planning.rows,
    Array.from({ length: 5 }, (_, n) => {
      const year = methods.values.planStartYear + n;
      return {
        year,
        end: fiscalYearPeriod(year, methods.values.fiscalStartMonth).end,
      };
    }),
    plan.forecasts,
    methods.values.fiscalStartMonth,
  );
  return JSON.parse(
    JSON.stringify({
      version: 2,
      assessmentName,
      capacity,
      finance,
      scenarioResults,
      scenarioSchedules,
      plannedMaturity: maturity,
      plannedDates: enterpriseImprovementDates(
        planning.rows,
        plan.forecasts,
        methods.values.fiscalStartMonth,
      ),
      planning,
      capturedAt,
      methods,
      capabilities: capabilityViews,
      context,
      workforce,
      functionOptions,
      references: {},
      history,
    }),
  ) as SnapshotDataset;
}
