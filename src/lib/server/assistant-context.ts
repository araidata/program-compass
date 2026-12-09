import "server-only";
import type {
  AssistantSnapshot,
  ProposalOperation,
} from "@/lib/domain/assistant";
import { pageRecords } from "@/lib/domain/assistant-context";
import { maturityLevels } from "@/lib/domain/maturity";
import { planningSchemas } from "@/lib/domain/planning";
import { objectiveWriteInput, profileInput } from "@/lib/domain/context";
import { jobGradeInput } from "@/lib/domain/compensation";
import { obligationInput } from "@/lib/domain/renewals";
import { methodValuesSchema } from "@/lib/domain/methods";
import { scenarioAssumptions } from "@/lib/domain/scenario-assumptions";
import { defaultPlanningBoundary } from "@/lib/domain/planning-boundary";
import {
  positionInput,
  bauInput,
  departmentInput,
} from "@/lib/domain/workforce";
import { scenarioInput, financeSchemas } from "@/lib/domain/finance";
import { budgetLineInput } from "@/lib/domain/budgets";
import { capabilityUpdateSchema } from "@/lib/validation";
import { z } from "zod";

export const recordKinds = [
  "capability",
  "issue",
  "initiative",
  "technology",
  "responsibility",
  "objective",
  "position",
  "bau",
  "scenario",
  "scenarioItem",
  "scenarioBudget",
  "financialCost",
  "annualBudgetPlan",
  "budgetAccount",
  "budget",
  "renewal",
  "renewalObligation",
  "team",
  "pillar",
  "department",
  "jobGrade",
  "scenarioTarget",
  "method",
  "profile",
] as const;
export type RecordKind = (typeof recordKinds)[number];
export function assistantRecords(
  s: AssistantSnapshot,
  kind: RecordKind,
): { id: string; [key: string]: unknown }[] {
  switch (kind) {
    case "capability":
      return s.capabilities;
    case "department":
      return s.workforce.departments ?? [];
    case "jobGrade":
      return (s.workforce.jobGrades ?? []).map((g) => ({ ...g, id: g.code }));
    case "scenarioTarget":
      return s.finance.rows.filter((r) => r.kind === "target");
    case "renewalObligation":
      return s.finance.renewals?.obligations ?? [];
    case "method":
      return s.finance.methods;
    case "profile":
      return s.context.profile ? [s.context.profile] : [];
    case "issue":
    case "initiative":
    case "technology":
    case "responsibility":
      return s.planning.rows.filter((r) => r.kind === kind);
    case "objective":
      return s.context.objectives;
    case "position":
      return s.workforce.positions;
    case "bau":
      return s.workforce.bauWork ?? [];
    case "scenario":
      return s.finance.rows.filter((r) => r.kind === "scenario");
    case "scenarioItem":
      return s.finance.rows.filter((r) => r.kind === "item");
    case "scenarioBudget":
      return s.finance.rows.filter((r) => r.kind === "budget");
    case "financialCost":
      return s.finance.rows.filter((r) => r.kind === "cost");
    case "annualBudgetPlan":
      return s.finance.annualBudgets?.plans ?? [];
    case "budgetAccount":
      return s.finance.annualBudgets?.accounts ?? [];
    case "budget":
      return s.finance.annualBudgets?.lines ?? [];
    case "renewal":
      return (s.finance.renewals?.cycles ?? []).map((cycle) => ({
        ...cycle,
        obligation: s.finance.renewals?.obligations.find(
          (o) => o.id === cycle.obligationId,
        ),
      }));
    case "team":
      return s.workforce.teams ?? [];
    case "pillar":
      return s.planning.options.pillars ?? [];
  }
}
export function programIndex(s: AssistantSnapshot) {
  const used = new Set(
    s.finance.rows
      .filter((r) => r.kind === "scenario")
      .map((r) => r.values.methodVersionId),
  );
  const methods = s.finance.methods
    .filter((m, i) => i === 0 || used.has(m.id))
    .slice(0, 5)
    .map((m) => ({
      id: m.id,
      effectiveDate: m.effectiveDate,
      planStartYear: m.values.planStartYear,
      currency: m.values.currency,
      fiscalStartMonth: m.values.fiscalStartMonth,
      salaryEscalation: m.values.salaryEscalation,
      licensingEscalation: m.values.licensingEscalation,
    }));
  const profile = s.context.profile
    ? Object.fromEntries(
        Object.entries(s.context.profile).map(([k, v]) => [
          k,
          typeof v === "string" && v.length > 500 ? v.slice(0, 500) + "…" : v,
        ]),
      )
    : null;
  return {
    profile,
    profileDetail: "Read the profile record for full narratives.",
    maturityScale: maturityLevels,
    methods,
    methodCount: s.finance.methods.length,
    collections: recordKinds.map((kind) => {
      const rows = assistantRecords(s, kind);
      return {
        kind,
        total: rows.length,
        detail: "Use read_records with query/IDs for this collection.",
      };
    }),
    workforceConfiguration: {
      defaultPlanningBoundary: defaultPlanningBoundary(s.workforce),
      capacity: s.workforce.configuration?.capacity ?? null,
      defaultProductiveHours: s.workforce.defaultProductiveHours ?? null,
    },
    rules:
      "Financial totals use native Decimal calculations. Null maturity is unassessed; scale 0–6. Priorities use 1–5 with 5 highest; unset scenario priority inherits the initiative or its linked objectives. Fiscal years end in the label year (FY2027 Oct2026–Sep2027). Funding is a requirement comparison, not a scheduling gate. Detailed labor replaces summary. Scenario assumptions are inherited. Resource allocations are planning assumptions, not actual commitments. CISO positions use normal productive-hour defaults and BAU deductions for delivery capacity. CIO, CPO and Director-level positions retain organizational and financial context but supply no delivery capacity. Proposed source records are distinct from scenario decisions. No assistant tool can accept changes.",
  };
}
export const readRecords = (
  s: AssistantSnapshot,
  kind: RecordKind,
  input: Parameters<typeof pageRecords>[1],
) => pageRecords(assistantRecords(s, kind), input);
export function nativeSchema(kind: string) {
  const schemas: Record<string, z.ZodType> = {
    ...planningSchemas,
    objective: objectiveWriteInput,
    position: positionInput,
    bau: bauInput,
    scenario: scenarioInput,
    department: departmentInput,
    jobGrade: jobGradeInput,
    renewalObligation: obligationInput,
    scenarioTarget: financeSchemas.target,
    method: methodValuesSchema,
    scenarioItem: financeSchemas.item,
    scenarioBudget: financeSchemas.budget,
    scenarioDecisions: z.object({
      items: z.array(financeSchemas.item).optional(),
      budgets: z.array(financeSchemas.budget).optional(),
      assumptions: z.string().optional(),
    }),
    budgetLine: budgetLineInput,
    capability: capabilityUpdateSchema,
    profile: profileInput,
  };
  const schema = schemas[kind];
  if (!Object.hasOwn(schemas, kind)) throw new Error("Unknown native schema");
  const json = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" });
  if (kind === "initiative" && json.properties) {
    for (const key of [
      "expectedMaturity",
      "capabilityOutcomes",
      "maturityPrerequisiteIds",
      "maturityRationale",
    ])
      delete json.properties[key];
    if (json.required)
      json.required = json.required.filter((key) => key in json.properties!);
  }
  return kind === "scenario" || kind === "scenarioDecisions"
    ? {
        ...json,
        "x-assumptions-schema": z.toJSONSchema(scenarioAssumptions, {
          io: "input",
          unrepresentable: "any",
        }),
        "x-planning-guidance":
          "Serialize assumptions as JSON. Set horizonYears to the requested duration (three-year strategy = 3). New scenarios inherit the configured workforce planning boundary. Use planningBoundary for an explicit enterprise/department/pillar/team boundary and fractional shared positions, independently of reporting or financial rollups. Missing horizonYears retains five years for legacy scenarios. Existing draft scenarios can be deliberately refreshed using the native Refresh draft planning settings action without replacing the graph.",
      }
    : json;
}
export function privateResearchPhrases(s: AssistantSnapshot): string[] {
  const privateText = new Set<string>();
  const publicText = new Set(
    s.planning.rows
      .filter((r) => r.kind === "technology")
      .flatMap((r) => [r.values.title, r.values.vendor])
      .filter((v): v is string => typeof v === "string")
      .map((v) => v.trim().toLowerCase()),
  );
  function add(value: unknown) {
    if (
      typeof value === "string" &&
      value.trim().length >= 8 &&
      !publicText.has(value.trim().toLowerCase())
    )
      privateText.add(value.trim());
  }
  Object.entries(s.context.profile ?? {}).forEach(([k, v]) => {
    if (k !== "revision" && k !== "id") add(v);
  });
  for (const o of s.context.objectives)
    [o.title, o.rationale, o.desiredOutcome, o.outcomeConfirmation].forEach(
      add,
    );
  for (const p of s.workforce.positions)
    [p.title, p.justification, p.triggerCondition].forEach(add);
  for (const r of s.planning.rows)
    if (r.kind !== "technology")
      [
        r.values.title,
        r.values.description,
        r.values.consequence,
        r.values.justification,
        r.values.outcomes,
        r.values.deferral,
      ].forEach(add);
    else
      [r.values.description, r.values.justification, r.values.notes].forEach(
        add,
      );
  for (const c of s.capabilities)
    [c.businessRationale, c.planningAction, c.rationale, c.targetState].forEach(
      add,
    );
  for (const line of s.finance.annualBudgets?.lines ?? [])
    [line.title, line.justification, line.notes, line.risk].forEach(add);
  return [...privateText];
}
export function beforeByOperation(
  s: AssistantSnapshot,
  operations: ProposalOperation[],
) {
  return Object.fromEntries(
    operations.map((op) => {
      const kind =
        op.kind === "budgetLine"
          ? "budget"
          : op.kind === "scenarioDecisions"
            ? "scenario"
            : op.kind;
      if (!recordKinds.includes(kind as RecordKind)) return [op.id, {}];
      const row = assistantRecords(s, kind as RecordKind).find(
        (r) => r.id === op.recordId,
      );
      const values = (row?.values ?? row ?? {}) as Record<string, unknown>;
      const before: Record<string, unknown> = Object.fromEntries(
        Object.keys(op.values).map((key) => [key, values[key] ?? null]),
      );
      if (row)
        before.title = values.title ?? values.name ?? op.displayTitle ?? null;
      if (op.kind === "initiative") {
        const improvement = s.planning.rows.find(
          (r) => r.kind === "initiative" && r.id === op.recordId,
        );
        if (op.teamEfforts || op.workBreakdown)
          before.teamEfforts = improvement?.teamEfforts ?? [];
        if (op.workBreakdown)
          before.workBreakdown =
            improvement?.estimationEvidence?.workBreakdown ?? [];
      }
      if (op.kind === "capability" && row) {
        if ("targetPeriod" in before)
          before.targetPeriod = row.recordedTargetPeriod ?? null;
        if ("targetDate" in before)
          before.targetDate = row.recordedTargetDate ?? null;
        if ("riskExposure" in before)
          before.riskExposure = row.assessedRiskExposure ?? null;
      }
      if (op.kind === "scenarioDecisions") {
        for (const [field, rowKind, matchKey] of [
          ["items", "item", "initiativeId"],
          ["budgets", "budget", "year"],
        ] as const) {
          const input = op.values[field];
          if (Array.isArray(input)) {
            const keys = new Set(
              input.flatMap((v) =>
                v && typeof v === "object" ? [v[matchKey]] : [],
              ),
            );
            before[field] = s.finance.rows
              .filter(
                (r) =>
                  r.kind === rowKind &&
                  r.values.scenarioId === op.recordId &&
                  keys.has(r.values[matchKey]),
              )
              .map((r) => r.values);
          }
        }
      }
      return [op.id, before];
    }),
  );
}
