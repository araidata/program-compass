import type { BudgetsData } from "./budgets";
import { reconcileBudgetPerspective } from "./budgets";
import { scenarioBudgetPeriod } from "./scenario-budget";
import {
  assumptionsText,
  readScenarioAssumptions,
} from "./scenario-assumptions";
import { reconcileRenewals } from "./renewal-finance";
import type { RenewalsData } from "./renewals";
import { MAX_LEVEL } from "./maturity";
import { parsePeriod, technologyCost } from "./improvements";
import { z } from "zod";
import { Prisma } from "../../generated/prisma/browser";
import type { Methods } from "./methods";
import type { PlanningData } from "./planning";
import { projectedLevel } from "./planning";
import type { WorkforceData } from "./workforce";
import { costStart } from "./position-status";
import type { CapabilityView } from "./capabilities";
const id = z.string().min(1).max(150);
/** Narrative fields are optional: blank or null is stored as an empty string. */
const source = z
  .string()
  .trim()
  .max(4000)
  .nullable()
  .transform((v) => v ?? "")
  .default("");
const title = z.string().trim().min(1).max(150);
const money = z
  .string()
  .regex(/^\d{1,12}(\.\d{1,2})?$/)
  .nullable();
const date = z.iso.date().nullable();
export const scenarioKinds = [
  "existing-funding",
  "minimum-requirements",
  "risk-prioritized",
  "target-maturity",
  "alternative-funding",
] as const;
export const scenarioInput = z
  .object({
    title,
    kind: z.enum(scenarioKinds),
    source,
    methodVersionId: id,
    startYear: z.number().int().min(2000).max(2196),
    fiscalStartMonth: z.number().int().min(1).max(12),
    currency: z.string().regex(/^[A-Z]{3}$/),
    active: z.boolean(),
    baselineAnnualCost: money.optional(),
    baselineSource: z.string().trim().max(4000).nullable().optional(),
    conditional: z.boolean().optional(),
    evidenceStatus: z
      .enum(["reported", "proposed", "illustrative", "approved"])
      .optional(),
    isDefault: z.boolean().optional(),
    assumptions: assumptionsText,
  })
  .strict();
const resource = {
  initiativeId: id.nullable(),
  positionId: id.nullable(),
  technologyId: id.nullable(),
};
const linked = (v: {
  initiativeId: string | null;
  positionId: string | null;
  technologyId: string | null;
}) =>
  [v.initiativeId, v.positionId, v.technologyId].filter(Boolean).length === 1;
export const itemInput = z
  .object({
    title,
    scenarioId: id,
    ...resource,
    included: z.boolean(),
    startDate: date,
    endDate: date,
    source,
    deferral: source,
  })
  .strict()
  .refine(linked, "Select exactly one shared resource")
  .refine(
    (v) => !v.startDate || !v.endDate || v.endDate >= v.startDate,
    "End precedes start",
  );
export const targetInput = z
  .object({
    title,
    scenarioId: id,
    capabilityId: id,
    year: z.number().int(),
    level: z.number().int().min(0).max(MAX_LEVEL),
    source,
  })
  .strict();
export const budgetInput = z
  .object({
    title,
    scenarioId: id,
    year: z.number().int(),
    amount: money,
    source,
  })
  .strict();
export const costInput = z
  .object({
    title,
    /** Blank cost identities are generated on save. */
    identity: z
      .string()
      .max(150)
      .nullable()
      .transform((v) => v ?? ""),
    ...resource,
    capabilityId: id.nullable(),
    component: z.enum([
      "resource-once",
      "resource-recurring",
      "resource-license",
      "resource-operating",
      "additional",
    ]),
    category: z.enum([
      "salary",
      "licensing",
      "implementation",
      "operating",
      "training",
      "managed-service",
      "savings",
      "reported-baseline",
    ]),
    frequency: z.enum(["once", "annual"]),
    amount: money,
    currency: z.string().regex(/^[A-Z]{3}$/),
    startDate: date,
    endDate: date,
    escalationPercent: z.number().finite().min(-100).max(100).nullable(),
    baseline: z.boolean(),
    saving: z.boolean(),
    source,
    active: z.boolean(),
  })
  .strict()
  .refine(
    (v) =>
      [v.initiativeId, v.positionId, v.technologyId].filter(Boolean).length ===
      1,
    "Link exactly one shared initiative, position or technology",
  )
  .refine(
    (v) => v.component === "additional" || !v.capabilityId,
    "Resource override needs a resource",
  )
  .refine(
    (v) => v.component !== "resource-once" || v.frequency === "once",
    "One-time resource cost must occur once",
  )
  .refine(
    (v) =>
      ![
        "resource-recurring",
        "resource-license",
        "resource-operating",
      ].includes(v.component) || v.frequency === "annual",
    "Recurring resource cost must be annual",
  )
  .refine(
    (v) => !v.startDate || !v.endDate || v.endDate >= v.startDate,
    "End precedes start",
  );
export const financeSchemas = {
  scenario: scenarioInput,
  item: itemInput,
  target: targetInput,
  budget: budgetInput,
  cost: costInput,
};
export type FinanceKind = keyof typeof financeSchemas;
export const financeKinds = Object.keys(financeSchemas) as FinanceKind[];
export const financeEnvelope = z
  .object({
    kind: z.enum(["scenario", "item", "target", "budget", "cost"]),
    values: z.unknown(),
    revision: z.string().max(100).optional(),
  })
  .strict();
export type Scenario = z.infer<typeof scenarioInput>;
export type ScenarioItem = z.infer<typeof itemInput>;
export type Cost = z.infer<typeof costInput>;
export type Target = z.infer<typeof targetInput>;
export type FinanceRow = {
  id: string;
  kind: FinanceKind;
  revision: string;
  values: Record<string, string | number | boolean | null>;
};
export type FinanceData = {
  rows: FinanceRow[];
  methods: Methods[];
  renewals?: RenewalsData;
  annualBudgets?: BudgetsData;
};
export const resourceIdentity = (v: {
  initiativeId?: string | null;
  positionId?: string | null;
  technologyId?: string | null;
}) =>
  v.initiativeId
    ? `initiative:${v.initiativeId}`
    : v.positionId
      ? `position:${v.positionId}`
      : v.technologyId
        ? `technology:${v.technologyId}`
        : null;
export function costIdentity(v: Cost) {
  const resource = resourceIdentity(v);
  return v.component !== "additional" && resource
    ? `${resource}:${v.component}`
    : v.identity;
}
export type CostLine = Cost & { derived: boolean };
export type ResolvedCostLine = CostLine & {
  excludedPeriods?: { start: string; end: string }[];
  renewalBasis?: {
    obligationId: string;
    cycleId: string;
    revision: string;
    basis: string;
    coverage: string;
    periodStart: string;
    periodEnd: string;
  };
};
/** Primary resource amounts appear once. Explicit financial lines replace the same identity. */
export function costLines(
  data: FinanceData,
  planning: PlanningData,
  workforce: WorkforceData,
  scenario: Scenario,
): ResolvedCostLine[] {
  const lines = new Map<string, ResolvedCostLine>();
  const horizonStart = `${scenario.startYear}-${String(scenario.fiscalStartMonth).padStart(2, "0")}-01`;
  const add = (
    resource: {
      positionId: string | null;
      technologyId: string | null;
      initiativeId: string | null;
    },
    title: string,
    baseline: boolean,
    amount: string | null,
    frequency: "once" | "annual",
    startDate: string | null,
    category: Cost["category"],
    endDate: string | null = null,
    overrideComponent?: Cost["component"],
  ) => {
    const component =
      overrideComponent ??
      (frequency === "once" ? "resource-once" : "resource-recurring");
    const identity = `${resourceIdentity(resource)}:${component}`;
    lines.set(identity, {
      ...resource,
      capabilityId: null,
      title,
      identity,
      component,
      category,
      frequency,
      amount,
      currency: scenario.currency,
      startDate,
      endDate,
      escalationPercent: null,
      baseline,
      saving: false,
      source:
        "Shared resource estimate; baseline resources continue from planning horizon start unless explicitly dated. Unknown amounts remain incomplete.",
      active: true,
      derived: true,
    });
  };
  // Position Status decides each personnel line. Filled, vacant and approved-future
  // positions are authorized, so every scenario includes them by default (approved
  // ones from their effective date). Eliminated positions run until their
  // elimination date. Proposed and conditional positions are projections that
  // count only in scenarios that include them.
  for (const p of workforce.positions) {
    const start = costStart(p, horizonStart);
    if (p.status === "eliminated" && !start) continue;
    add(
      { positionId: p.id, technologyId: null, initiativeId: null },
      p.title,
      p.status === "filled" ||
        p.status === "vacant" ||
        p.status === "approved_future" ||
        p.status === "eliminated",
      p.annualCost === null ? null : String(p.annualCost),
      "annual",
      start,
      "salary",
      p.status === "eliminated" ? (p.effectiveDate ?? null) : null,
    );
    lines.get(`position:${p.id}:resource-recurring`)!.currency = p.currency;
  }
  for (const r of planning.rows.filter(
    (r) => r.kind === "technology" || r.kind === "initiative",
  )) {
    const v = r.values;
    if (v.state === "retired" || v.status === "cancelled") continue;
    const baseline = r.kind === "technology" && v.state === "existing";
    const resource = {
      positionId: null,
      technologyId: r.kind === "technology" ? r.id : null,
      initiativeId: r.kind === "initiative" ? r.id : null,
    };
    // An undated improvement is costed from the start of its desired period.
    const desired =
      r.kind === "initiative" && typeof v.targetPeriod === "string"
        ? parsePeriod(v.targetPeriod, scenario.fiscalStartMonth)
        : null;
    // A selected product option replaces the requirement-level estimate;
    // unselected options are never costed.
    const option =
      r.kind === "technology" && !baseline ? technologyCost(v) : null;
    const chosen = option?.basis === "selected-option" ? option : null;
    const recordedStart =
      typeof v.startDate === "string"
        ? v.startDate
        : desired
          ? desired.start
          : baseline
            ? `${scenario.startYear}-${String(scenario.fiscalStartMonth).padStart(2, "0")}-01`
            : null;
    const start =
      baseline && recordedStart && recordedStart < horizonStart
        ? horizonStart
        : recordedStart;
    // Existing recurring amounts are horizon-base estimates, not historical prices.
    // Existing portfolio acquisition is sunk unless a future acquisition is dated.
    if (
      !baseline ||
      (typeof v.startDate === "string" && v.startDate >= horizonStart)
    )
      add(
        resource,
        `${String(v.title)} · implementation`,
        baseline,
        chosen
          ? chosen.oneTime == null
            ? null
            : String(chosen.oneTime)
          : (r.kind === "technology" ? v.implementationCost : v.oneTimeCost) ==
              null
            ? null
            : String(
                r.kind === "technology" ? v.implementationCost : v.oneTimeCost,
              ),
        "once",
        start,
        "implementation",
      );
    if (r.kind === "technology") {
      add(
        resource,
        chosen
          ? `${String(v.title)} · ${chosen.product}`
          : `${String(v.title)} · licensing`,
        baseline,
        chosen
          ? chosen.annual == null
            ? null
            : String(chosen.annual)
          : v.annualLicenseCost == null
            ? null
            : String(v.annualLicenseCost),
        "annual",
        start,
        "licensing",
        typeof v.retirementDate === "string" ? v.retirementDate : null,
        "resource-license",
      );
      if (!chosen)
        add(
          resource,
          `${String(v.title)} · operating`,
          baseline,
          v.annualOperatingCost == null ? null : String(v.annualOperatingCost),
          "annual",
          start,
          "operating",
          typeof v.retirementDate === "string" ? v.retirementDate : null,
          "resource-operating",
        );
    } else
      add(
        resource,
        `${String(v.title)} · annual`,
        baseline,
        v.recurringCost == null ? null : String(v.recurringCost),
        "annual",
        start,
        "operating",
      );
    for (const line of lines.values())
      if (resourceIdentity(line) === resourceIdentity(resource))
        line.currency = String(v.currency);
  }
  for (const r of data.rows.filter((r) => r.kind === "cost")) {
    const v = r.values as Cost;
    const identity = costIdentity(v);
    if (v.active) lines.set(identity, { ...v, identity, derived: false });
  }
  // A whole-technology recurring override replaces its split licensing/operating estimate,
  // regardless of explicit line ordering. Component overrides remain separate otherwise.
  for (const line of lines.values()) {
    if (line.technologyId && line.component === "resource-recurring") {
      lines.delete(`technology:${line.technologyId}:resource-license`);
      lines.delete(`technology:${line.technologyId}:resource-operating`);
    }
  }
  if (data.renewals) {
    const reconciled = reconcileRenewals([...lines.values()], data.renewals);
    lines.clear();
    for (const line of reconciled) lines.set(line.identity, line);
  }
  if (scenario.baselineAnnualCost != null) {
    // The reported figure covers spending from the horizon start; approved
    // positions that start later are growth on top of it and stay itemized.
    for (const [identity, line] of lines)
      if (
        line.baseline &&
        !(line.positionId && line.startDate && line.startDate > horizonStart)
      )
        lines.delete(identity);
    lines.set("scenario:reported-baseline", {
      initiativeId: null,
      positionId: null,
      technologyId: null,
      capabilityId: null,
      title: "Reported annual security baseline — unallocated categories",
      identity: "scenario:reported-baseline",
      component: "resource-recurring",
      category: "reported-baseline",
      frequency: "annual",
      amount: scenario.baselineAnnualCost,
      currency: scenario.currency,
      startDate: horizonStart,
      endDate: null,
      escalationPercent: 0,
      baseline: true,
      saving: false,
      source: scenario.baselineSource ?? "Baseline source missing",
      active: true,
      derived: true,
    });
  }
  return [...lines.values()];
}
const month = (date: string) =>
  Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
function shiftMonth(date: string | null, delta: number) {
  if (!date) return null;
  const value = month(date) + delta;
  return `${Math.floor(value / 12)}-${String((value % 12) + 1).padStart(2, "0")}-01`;
}
/** Preserve the offset of distinct training/service costs when an investment moves. */
export function scheduledCost(
  line: ResolvedCostLine,
  member: ScenarioItem | undefined,
  planning: PlanningData,
  workforce: WorkforceData,
  scenario: Scenario,
): ResolvedCostLine {
  if (!member || line.renewalBasis) return line;
  const resource = planning.rows.find(
    (r) => r.id === (line.initiativeId ?? line.technologyId),
  );
  const position = workforce.positions.find((p) => p.id === line.positionId);
  const horizon = `${scenario.startYear}-${String(scenario.fiscalStartMonth).padStart(2, "0")}-01`;
  const recordedAnchor = resource
    ? typeof resource.values.startDate === "string"
      ? resource.values.startDate
      : line.baseline
        ? horizon
        : null
    : position
      ? costStart(position, horizon)
      : line.baseline
        ? horizon
        : null;
  const anchor =
    line.baseline && recordedAnchor && recordedAnchor < horizon
      ? horizon
      : recordedAnchor;
  const delta =
    member.startDate && anchor ? month(member.startDate) - month(anchor) : 0;
  const startDate = member.startDate
    ? anchor
      ? shiftMonth(line.startDate, delta)
      : line.component === "additional"
        ? line.startDate
        : member.startDate
    : line.startDate;
  const shiftedEnd = member.startDate
    ? shiftMonth(line.endDate, delta)
    : line.endDate;
  return {
    ...line,
    startDate,
    endDate: line.initiativeId ? shiftedEnd : (member.endDate ?? shiftedEnd),
  };
}
const moneyString = (v: InstanceType<typeof Prisma.Decimal>) => v.toFixed(2);
export function annualCost(
  line: ResolvedCostLine,
  scenario: Scenario,
  year: number,
  methods: Methods,
) {
  const firstMonth = year * 12 + scenario.fiscalStartMonth - 1;
  if (line.startDate) {
    const activation = month(line.startDate),
      end = line.endDate ? month(line.endDate) : Infinity;
    if (
      activation > firstMonth + 11 ||
      end < firstMonth ||
      (line.frequency === "once" &&
        (activation < firstMonth || activation > firstMonth + 11))
    )
      return { amount: "0.00", missing: [] };
  }
  // Completely replaced months carry no fallback unknown/currency warning.
  const relevantMonths = Array.from(
    { length: 12 },
    (_, i) => firstMonth + i,
  ).filter(
    (m) =>
      m >= (line.startDate ? month(line.startDate) : -Infinity) &&
      m <= (line.endDate ? month(line.endDate) : Infinity) &&
      !line.excludedPeriods?.some(
        (p) => m >= month(p.start) && m <= month(p.end),
      ),
  );
  if (!relevantMonths.length) return { amount: "0.00", missing: [] };
  const missing = [
    ...(line.amount === null ? ["amount"] : []),
    ...(!line.startDate ? ["activation date"] : []),
    ...(line.currency !== scenario.currency
      ? [`currency ${line.currency} differs from ${scenario.currency}`]
      : []),
  ];
  if (missing.length) return { amount: null, missing };
  const start = month(line.startDate!),
    end = line.endDate ? month(line.endDate) : Infinity;
  const first = year * 12 + scenario.fiscalStartMonth - 1;
  const escalation =
    line.escalationPercent ??
    (line.category === "salary"
      ? methods.values.salaryEscalation
      : line.category === "licensing"
        ? methods.values.licensingEscalation
        : 0);
  let total = new Prisma.Decimal(0);
  const base = new Prisma.Decimal(line.amount!);
  const factor = new Prisma.Decimal(1).plus(
    new Prisma.Decimal(escalation).div(100),
  );
  for (let m = first; m < first + 12; m++)
    if (
      m >= start &&
      m <= end &&
      !line.excludedPeriods?.some(
        (p) => m >= month(p.start) && m <= month(p.end),
      )
    ) {
      if (line.frequency === "once") {
        if (m === start) total = total.plus(base);
      } else
        total = total.plus(
          base.div(12).mul(factor.pow(Math.floor((m - start) / 12))),
        );
    }
  if (line.saving) total = total.negated();
  return { amount: moneyString(total), missing };
}
export function scenarioPlanning(
  data: FinanceData,
  planning: PlanningData,
  scenarioId: string,
) {
  const members = data.rows
    .filter((r) => r.kind === "item" && r.values.scenarioId === scenarioId)
    .map((r) => r.values as ScenarioItem);
  return planning.rows
    .filter(
      (r) =>
        r.kind !== "initiative" ||
        members.some((m) => m.initiativeId === r.id && m.included),
    )
    .map((r) => {
      if (r.kind !== "initiative") return r;
      const m = members.find((m) => m.initiativeId === r.id)!;
      return {
        ...r,
        values: {
          ...r.values,
          startDate: m.startDate ?? r.values.startDate,
          endDate: m.endDate ?? r.values.endDate,
        },
      };
    });
}
export function scenarioReport(
  data: FinanceData,
  planning: PlanningData,
  workforce: WorkforceData,
  capabilities: CapabilityView[],
  scenarioRow: FinanceRow,
) {
  const scenario = scenarioRow.values as Scenario;
  const assumptions = readScenarioAssumptions(scenario.assumptions);
  const methods = data.methods.find((m) => m.id === scenario.methodVersionId);
  if (!methods) throw new Error("Scenario method version unavailable");
  const members = data.rows
    .filter((r) => r.kind === "item" && r.values.scenarioId === scenarioRow.id)
    .map((r) => r.values as ScenarioItem);
  const lines = costLines(data, planning, workforce, scenario);
  // Standalone/additional obligations have no Technology fallback after their
  // recorded terms. Preserve an unknown future requirement rather than implying
  // that continuing operations become free or that a quote is confirmed forever.
  if (scenario.baselineAnnualCost == null && data.renewals) {
    const horizonEnd = new Date(
      Date.UTC(scenario.startYear + 5, scenario.fiscalStartMonth - 1, 0),
    )
      .toISOString()
      .slice(0, 10);
    for (const obligation of data.renewals.obligations.filter(
      (o) => o.coverage === "additional" || !o.technologyId,
    )) {
      const latest = data.renewals.cycles
        .filter((c) => c.obligationId === obligation.id)
        .sort((a, b) => b.serviceEnd.localeCompare(a.serviceEnd))[0];
      if (
        latest &&
        ["RETIRED", "DECOMMISSION", "NON_RENEWAL_PLANNED"].includes(
          latest.renewalStatus,
        )
      )
        continue;
      const startDate = latest
        ? new Date(
            Date.UTC(
              Number(latest.serviceEnd.slice(0, 4)),
              Number(latest.serviceEnd.slice(5, 7)),
              1,
            ),
          )
            .toISOString()
            .slice(0, 10)
        : `${scenario.startYear}-${String(scenario.fiscalStartMonth).padStart(2, "0")}-01`;
      if (startDate > horizonEnd) continue;
      lines.push({
        identity: `obligation:${obligation.id}:future-unpriced`,
        title: `${latest?.productOrService ?? "Recurring obligation"} · future renewal not recorded`,
        initiativeId: null,
        positionId: null,
        technologyId: obligation.technologyId,
        capabilityId: null,
        component: "additional",
        category: "operating",
        frequency: "annual",
        amount: null,
        currency: obligation.currency,
        startDate,
        endDate: horizonEnd,
        escalationPercent: 0,
        baseline: true,
        saving: false,
        active: true,
        derived: true,
        source:
          "Future service amount unknown; record a projected renewal cycle in Maintenance & Renewals.",
        renewalBasis: {
          obligationId: obligation.id,
          cycleId: latest?.id ?? "",
          revision: latest?.revision ?? "",
          basis: "future amount unknown",
          coverage: obligation.coverage,
          periodStart: startDate,
          periodEnd: horizonEnd,
        },
      });
    }
  }
  const projectedRows = scenarioPlanning(data, planning, scenarioRow.id);
  const selected = (line: CostLine) => {
    const renewal = (line as ResolvedCostLine).renewalBasis;
    if (
      renewal &&
      assumptions.excludedRenewalIds.includes(renewal.obligationId)
    )
      return false;
    const key = resourceIdentity(line);
    const member = members.find((m) => resourceIdentity(m) === key);
    return member ? member.included : line.baseline;
  };
  const annual = Array.from({ length: 5 }, (_, i) => {
    const year = scenario.startYear + i;
    const missing: { identity: string; title: string; fields: string[] }[] = [];
    let baseline = new Prisma.Decimal(0),
      total = new Prisma.Decimal(0);
    let baselineComplete = true;
    let details = lines
      .filter((l) => l.baseline || selected(l))
      .map((line) => {
        const original = line.baseline
          ? annualCost(line, scenario, year, methods)
          : { amount: "0.00", missing: [] };
        if (original.amount === null) baselineComplete = false;
        const member = members.find(
          (m) => resourceIdentity(m) === resourceIdentity(line),
        );
        const adjusted = selected(line)
          ? annualCost(
              scheduledCost(line, member, planning, workforce, scenario),
              scenario,
              year,
              methods,
            )
          : { amount: "0.00", missing: [] };
        if (original.amount === null || adjusted.amount === null)
          missing.push({
            identity: line.identity,
            title: line.title,
            fields: [...new Set([...original.missing, ...adjusted.missing])],
          });
        baseline = baseline.plus(original.amount ?? 0);
        total = total.plus(adjusted.amount ?? 0);
        return {
          identity: line.identity,
          title: line.title,
          baseline: original.amount,
          total: adjusted.amount,
          currency: line.currency,
          source: line.source,
          renewalBasis: line.renewalBasis ?? null,
          category: line.category,
          personnel: Boolean(line.positionId),
          sourceId: null as string | null,
          basis: line.renewalBasis?.basis ?? "Source estimate",
          existing: line.baseline,
        };
      });
    const periodStart = `${year}-${String(scenario.fiscalStartMonth).padStart(2, "0")}-01`;
    const periodEnd = new Date(
      Date.UTC(year + 1, scenario.fiscalStartMonth - 1, 0),
    )
      .toISOString()
      .slice(0, 10);
    const budgetData = data.annualBudgets;
    if (budgetData && assumptions.budgetIds.length) {
      const chosen = scenarioBudgetPeriod(
        budgetData,
        scenario,
        assumptions,
        year,
      );
      const applicablePlans = chosen.plans.filter(
        (p) =>
          p.periodStart === periodStart &&
          p.periodEnd === periodEnd &&
          chosen.lines.some((l) => l.planId === p.id),
      );
      if (applicablePlans.length > 1)
        throw new Error(
          "Select requests from one Annual Budget plan per fiscal period",
        );
      for (const plan of applicablePlans) {
        const sources = details.map((d) => {
          const line = lines.find((l) => l.identity === d.identity)!;
          return {
            ...d,
            expenditureId: line.renewalBasis
              ? `obligation:${line.renewalBasis.obligationId}`
              : (resourceIdentity(line) ?? line.identity),
            component: line.component,
            periodStart,
            periodEnd,
            amount: d.total,
          };
        });
        const resolved = reconcileBudgetPerspective(
          sources,
          chosen,
          plan.id,
          assumptions.perspective,
          data.renewals,
        );
        details = resolved.map((r) => {
          if ("total" in r) return r;
          const request = chosen.lines.find((l) => l.id === r.sourceId)!;
          if (
            scenario.baselineAnnualCost != null &&
            !request.additionalExpense &&
            (request.obligationId ||
              planning.rows.some(
                (p) =>
                  p.id === request.technologyId &&
                  p.values.state === "existing",
              ))
          )
            throw new Error(
              "Clear the reported aggregate baseline before selecting overlapping baseline budget requests",
            );
          const prior = sources.filter(
            (s) =>
              !resolved.includes(s) &&
              (s.expenditureId === r.expenditureId ||
                (request.technologyId &&
                  lines.find((l) => l.identity === s.identity)?.technologyId ===
                    request.technologyId) ||
                (request.obligationId &&
                  lines.find((l) => l.identity === s.identity)?.renewalBasis
                    ?.obligationId === request.obligationId)),
          );
          const priorBaseline = prior.reduce(
            (sum, s) => sum.plus(s.baseline ?? 0),
            new Prisma.Decimal(0),
          );
          return {
            identity: r.identity,
            title: request.title,
            baseline: prior.some((s) => s.baseline === null)
              ? null
              : moneyString(priorBaseline),
            total: r.currency === scenario.currency ? r.amount : null,
            currency: r.currency,
            source: `Annual Budget · ${plan.label} · ${r.perspective} · revision ${r.revision}`,
            renewalBasis: null,
            category: "operating" as const,
            personnel: false,
            sourceId: r.sourceId,
            basis: r.perspective,
            existing:
              !request.additionalExpense &&
              (prior.some((s) => s.existing) ||
                Boolean(request.obligationId) ||
                planning.rows.some(
                  (p) =>
                    p.id === request.technologyId &&
                    p.values.state === "existing",
                )),
          };
        });
      }
      // Rebuild totals/completeness after replacement; an unknown estimate replaced by
      // an explicit request is no longer missing, but an unknown approval still is.
      missing.length = 0;
      for (const d of details)
        if (d.total === null)
          missing.push({
            identity: d.identity,
            title: d.title,
            fields: [
              d.currency !== scenario.currency
                ? "currency mismatch"
                : "amount or activation date",
            ],
          });
      total = details.reduce(
        (sum, d) => sum.plus(d.total ?? 0),
        new Prisma.Decimal(0),
      );
    }
    const budget = data.rows.find(
      (r) =>
        r.kind === "budget" &&
        r.values.scenarioId === scenarioRow.id &&
        r.values.year === year,
    )?.values.amount as string | null | undefined;
    if (!baselineComplete && !missing.length)
      missing.push({
        identity: "scenario:baseline",
        title: "Baseline comparison",
        fields: [
          "Baseline cost unknown; incremental change cannot be determined",
        ],
      });
    const end = new Date(Date.UTC(year + 1, scenario.fiscalStartMonth - 1, 0))
      .toISOString()
      .slice(0, 10);
    const targets = data.rows
      .filter(
        (r) =>
          r.kind === "target" &&
          r.values.scenarioId === scenarioRow.id &&
          r.values.year === year,
      )
      .map((r) => r.values as Target);
    const gaps = capabilities
      .filter((c) => c.applicable)
      .map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        actual: c.currentLevel,
        projected: projectedLevel(
          c.currentLevel,
          projectedRows,
          c.id,
          end,
          methods.values,
        ),
        target:
          targets.find((t) => t.capabilityId === c.id)?.level ?? c.targetLevel,
      }));
    return {
      year,
      end,
      detail: i < 3 ? "Detailed" : "Directional",
      baseline: moneyString(baseline),
      baselineComplete,
      incremental: moneyString(total.minus(baseline)),
      total: moneyString(total),
      budget: budget ?? null,
      overBudget:
        budget === null || budget === undefined
          ? null
          : total.greaterThan(budget),
      missing,
      details,
      gaps,
    };
  });
  const constraints: { type: string; recordId: string; message: string }[] = [];
  for (const requestId of assumptions.budgetIds) {
    const request = data.annualBudgets?.lines.find((l) => l.id === requestId);
    const plan = data.annualBudgets?.plans.find(
      (p) => p.id === request?.planId,
    );
    if (
      !plan ||
      Number(plan.periodStart.slice(5, 7)) !== scenario.fiscalStartMonth ||
      !annual.some(
        (a) =>
          a.year ===
          (assumptions.budgetYears[requestId] ??
            Number(plan.periodStart.slice(0, 4))),
      )
    )
      constraints.push({
        type: "Budget period not included",
        recordId: requestId,
        message: `${request?.title ?? "Selected request"}: missing or outside this scenario's exact fiscal periods; no expense included`,
      });
  }
  const selectedInitiatives = projectedRows.filter(
    (r) => r.kind === "initiative",
  );
  for (const r of selectedInitiatives) {
    const v = r.values;
    const start = v.startDate as string | null,
      end = v.endDate as string | null;
    if (!start || !end)
      constraints.push({
        type: "Undated",
        recordId: r.id,
        message: `${v.title}: implementation dates missing`,
      });
    for (const dependency of v.dependencyIds as string[]) {
      const d =
        selectedInitiatives.find((i) => i.id === dependency) ||
        planning.rows.find(
          (i) => i.id === dependency && i.values.status === "completed",
        );
      if (!d)
        constraints.push({
          type: "Dependency omitted",
          recordId: r.id,
          message: `${v.title}: dependency ${dependency} is not included/completed`,
        });
      else if (!d.values.endDate || !start || String(d.values.endDate) > start)
        constraints.push({
          type: "Dependency timing",
          recordId: r.id,
          message: `${v.title}: dependency ${d.values.title} is undated or finishes after planned start`,
        });
    }
    for (const [field, key] of [
      ["positionIds", "positionId"],
      ["technologyIds", "technologyId"],
    ] as const)
      for (const resource of [
        ...new Set([
          ...(v[field] as string[]),
          ...(key === "positionId"
            ? (r.teamEfforts ?? []).flatMap((e) =>
                e.positionId ? [e.positionId] : [],
              )
            : []),
        ]),
      ]) {
        const existing =
          key === "positionId"
            ? workforce.positions.some(
                (p) =>
                  p.id === resource &&
                  (p.status === "filled" ||
                    p.status === "vacant" ||
                    p.status === "approved_future"),
              )
            : planning.rows.some(
                (p) => p.id === resource && p.values.state === "existing",
              );
        if (
          (!existing ||
            members.some((m) => m[key] === resource && !m.included)) &&
          !members.some((m) => m[key] === resource && m.included)
        )
          constraints.push({
            type: "Unfunded resource",
            recordId: r.id,
            message: `${v.title}: required ${key === "positionId" ? (workforce.positions.find((p) => p.id === resource)?.title ?? resource) : (planning.rows.find((p) => p.id === resource)?.values.title ?? resource)} is not included`,
          });
      }
  }
  for (const a of annual) {
    if (a.overBudget)
      constraints.push({
        type: "Budget exceeded",
        recordId: scenarioRow.id,
        message: `${a.year}: known costs ${a.total} exceed limit ${a.budget} ${scenario.currency}`,
      });
    if (a.missing.length)
      constraints.push({
        type: "Incomplete costs",
        recordId: scenarioRow.id,
        message: `${a.year}: ${a.missing.length} cost lines have missing inputs`,
      });
  }
  return {
    scenario,
    methods,
    annual,
    lines,
    members,
    planningRows: projectedRows,
    constraints,
    cumulative: moneyString(
      annual.reduce((s, a) => s.plus(a.total), new Prisma.Decimal(0)),
    ),
    complete: annual.every((a) => !a.missing.length),
    remainingDeficiencies: annual[4].gaps.filter(
      (g) =>
        g.target !== null && (g.projected === null || g.projected < g.target),
    ),
  };
}

/** Fiscal exposure uses the same resolved lines and monthly Decimal calculator as scenarios. */
export function renewalPeriodSummary(
  data: RenewalsData,
  periodStart: string,
  methods: Methods,
  currency: string,
) {
  const scenario: Scenario = {
    title: "Renewal exposure",
    kind: "existing-funding",
    source: "Renewal cycles",
    methodVersionId: methods.id,
    startYear: Number(periodStart.slice(0, 4)),
    fiscalStartMonth: Number(periodStart.slice(5, 7)),
    currency,
    active: true,
  };
  const lines = reconcileRenewals([], data).filter(
    (l) => l.currency === currency,
  );
  const perspectives = [
    "current",
    "estimate",
    "quote",
    "confirmed",
    "forecast",
  ] as const;
  const result = Object.fromEntries(
    perspectives.map((p) => {
      let amount = new Prisma.Decimal(0),
        unknown = 0;
      for (const line of lines) {
        const cycle = data.cycles.find(
          (c) => c.id === line.renewalBasis!.cycleId,
        )!;
        const entered =
          p === "forecast"
            ? line.amount
            : p === "current"
              ? cycle.currentAnnualCost
              : p === "estimate"
                ? cycle.estimatedCost
                : p === "quote"
                  ? cycle.quotedCost
                  : cycle.confirmedCost;
        const annual = annualCost(
          { ...line, amount: entered },
          scenario,
          scenario.startYear,
          methods,
        );
        if (annual.amount === null) unknown++;
        else amount = amount.plus(annual.amount);
      }
      return [p, { amount: amount.toFixed(2), unknown }];
    }),
  ) as Record<
    (typeof perspectives)[number],
    { amount: string; unknown: number }
  >;
  return {
    ...result,
    change:
      result.current.unknown || result.forecast.unknown
        ? null
        : new Prisma.Decimal(result.forecast.amount)
            .minus(result.current.amount)
            .toFixed(2),
  };
}
