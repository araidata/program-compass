import { captureWorkforceResults } from "@/lib/domain/captured-workforce";
import "server-only";
import { staffingNeed, type YearNeed } from "@/lib/domain/plan-need";
import { captureCapacityResults } from "@/lib/domain/captured-capacity";
import { captureRoadmapResults } from "@/components/planning/roadmap-model";
import { priorityCapacitySchedule } from "@/lib/domain/priority-schedule";
import type { ResourceSchedule } from "@/lib/domain/resource-schedule";
import type { ImprovementPlan } from "@/lib/domain/improvements";
import {
  enterpriseImprovementDates,
  type EnterpriseDate,
  type MaturityProjection,
} from "@/lib/domain/maturity-projection";
import { buildImprovementPlan } from "@/lib/domain/improvement-plan";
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
import { readSerially, readSharedSnapshot } from "./shared-snapshot";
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
  workforceResults?: ReturnType<typeof captureWorkforceResults>;
  assessmentName?: string | null;
  version: 2;
  /** Applied in memory when reading an immutable saved cycle. */
  historical?: true;
  improvementPlan?: ImprovementPlan;
  roadmapResults?: ReturnType<typeof captureRoadmapResults>;
  capacitySchedule?: ResourceSchedule;
  capacityResults?: ReturnType<typeof captureCapacityResults>;
  capacity?: CapacityData;
  finance?: FinanceData;
  scenarioResults?: Record<string, ReturnType<typeof scenarioReport>>;
  plannedMaturity?: MaturityProjection;
  /** Enterprise improvement completion dates (commitment, else forecast). Absent in older captures. */
  plannedDates?: EnterpriseDate[];
  scenarioSchedules?: Record<
    string,
    ScenarioSchedule & { staffingNeed?: YearNeed[] }
  >;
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
  options: {
    saveResults?: boolean;
    /** Read with helper connections sharing this transaction's snapshot. */
    sharedSnapshot?: boolean;
    /** Omit the change history (pages that never show it). */
    history?: boolean;
  } = {},
): Promise<SnapshotDataset> {
  // Independent reads of one consistent snapshot. In order, one at a time,
  // unless the caller asks to share the snapshot across helper connections.
  const jobs = [
    (c: Prisma.TransactionClient) =>
      c.planningMethodVersion.findFirst({
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    (c: Prisma.TransactionClient) =>
      c.capability.findMany({
        include: capabilityInclude,
        orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
      }),
    (c: Prisma.TransactionClient) =>
      c.pillar.findMany({
        include: { functions: true },
        orderBy: { sortOrder: "asc" },
      }),
    (c: Prisma.TransactionClient) => loadFinance(c),
    (c: Prisma.TransactionClient) =>
      c.applicationSettings.findUnique({ where: { id: "application" } }),
    (c: Prisma.TransactionClient) => loadCapacity(c, "linked"),
    (c: Prisma.TransactionClient) => loadPlanning(c),
    (c: Prisma.TransactionClient) => loadContext(c),
    (c: Prisma.TransactionClient) => loadWorkforce(c),
    (c: Prisma.TransactionClient) =>
      options.history === false
        ? Promise.resolve([])
        : c.changeEvent.findMany({
            where: {
              entityType: {
                in: [
                  "Capability",
                  "Position",
                  "WorkforceDepartment",
                  "Pillar",
                  "OrganizationalFunction",
                  "BauWork",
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
                  "annualBudgetPosition",
                  "annualBudgetReclass",
                  "annualBudgetSpend",
                  "annualBudgetTransfer",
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
          }),
  ] as const;
  const [
    record,
    caps,
    pillars,
    finance,
    settings,
    capacity,
    planning,
    context,
    workforce,
    history,
  ] = options.sharedSnapshot
    ? // Largest reads start first.
      await readSharedSnapshot(tx, jobs, {
        order: [6, 8, 3, 9, 7, 1, 5, 2, 0, 4],
      })
    : await readSerially(tx, jobs);
  const methods: Methods = record
    ? {
        ...record,
        values: methodValuesSchema.parse(record.values),
        effectiveDate: record.effectiveDate.toISOString().slice(0, 10),
        createdAt: record.createdAt.toISOString(),
      }
    : defaultMethods;
  const functionOptions = pillars.map((p) => ({
    key: p.key,
    name: p.name,
    functions: p.functions.map((f) => ({ id: f.id, name: f.name })),
  }));
  const assessmentName = settings?.currentAssessmentName ?? null;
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
            .map((s) => {
              const financial = scenarioResults[s.id];
              const schedule = scenarioSchedule(
                finance,
                planning,
                workforce,
                capabilityViews,
                s,
                financial,
                new Date().toISOString().slice(0, 10),
              );
              return [
                s.id,
                options.saveResults
                  ? {
                      ...schedule,
                      staffingNeed: staffingNeed(
                        schedule,
                        financial.scenario.startYear,
                      ),
                    }
                  : schedule,
              ];
            }),
        )
      : undefined;
  const capturedAt = new Date().toISOString();
  const plan = buildImprovementPlan(
    planning,
    workforce,
    methods,
    capturedAt.slice(0, 10),
  );
  return JSON.parse(
    JSON.stringify({
      version: 2,
      workforceResults:
        options.saveResults && workforce
          ? captureWorkforceResults(workforce, capturedAt.slice(0, 10))
          : undefined,
      assessmentName,
      improvementPlan: plan,
      capacityResults:
        options.saveResults && workforce
          ? captureCapacityResults(
              capacity,
              planning,
              workforce,
              methods.values.planStartYear,
            )
          : undefined,
      roadmapResults: options.saveResults
        ? captureRoadmapResults(
            planning,
            workforce,
            plan,
            methods,
            capturedAt.slice(0, 10),
          )
        : undefined,
      capacitySchedule:
        options.saveResults && workforce
          ? priorityCapacitySchedule({
              planning,
              workforce,
              startYear: methods.values.planStartYear,
              fiscalStartMonth: methods.values.fiscalStartMonth,
              hireFrom: capturedAt.slice(0, 10),
            })
          : undefined,
      capacity,
      finance,
      scenarioResults,
      scenarioSchedules,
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
