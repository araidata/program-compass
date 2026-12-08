import { createHash } from "node:crypto";
import { z } from "zod";
import { Prisma } from "../../generated/prisma/browser";
import type {
  AssistantSnapshot,
  ProposalBatch,
  ProposalOperation,
} from "./assistant";
import {
  orderProposalOperations,
  resolveProposalReferences,
  estimatePackages,
  laborBasis,
} from "./assistant-proposals";
import {
  budgetLineInput,
  entryWorksheets,
  newBudgetLine,
  requestedAmount,
} from "./budgets";
import { capabilityUpdateSchema } from "../validation";
import { capabilityExposure } from "./capabilities";
import { positionCompensation } from "./compensation";
import { objectiveInput } from "./context";
import { defaultFinancialDepartment } from "./financial-department";
import {
  scenarioReport,
  scenarioInput,
  itemInput,
  budgetInput,
  type FinanceRow,
} from "./finance";
import {
  committedWork,
  parsePeriod,
  improvementLabor,
  improvementFromRow,
} from "./improvements";
import { laborPositionMatches } from "./labor";
import { defaultMethodValues } from "./methods";
import { staffingNeed } from "./plan-need";
import {
  dependencyCycle,
  planningSchemas,
  type FieldValue,
  type PlanningRow,
  type TeamEffort,
  teamEffortsInput,
} from "./planning";
import { newPlanningValues } from "./planning-defaults";
import { effectiveEffortDates } from "./team-capacity";
import { positionOptions } from "./position-options";
import { scenarioSchedule } from "./scenario-schedule";
import {
  readScenarioAssumptions,
  scenarioAssumptions,
  scenarioHorizon,
} from "./scenario-assumptions";
import {
  planningBoundarySchema,
  validatePlanningBoundary,
} from "./planning-boundary";
import {
  bauInput,
  positionInput,
  positionAnnualCost,
  reportingCycle,
} from "./workforce";
import { leaderEligible, placementError } from "./workforce-hierarchy";

type Values = Record<string, unknown>;
type Prepared = {
  snapshot: AssistantSnapshot;
  operations: ProposalOperation[];
};
function canonical(
  value: unknown,
  unorderedReads = false,
  field = "",
): unknown {
  if (Array.isArray(value)) {
    const entries = value.map((v) => canonical(v, unorderedReads));
    // Native joins and picker lists may be read in a different SQL order on
    // the next connection. Method order chooses the current version and matters.
    if (unorderedReads && field !== "methods") {
      if (entries.every((v) => v && typeof v === "object" && "id" in v))
        entries.sort((a, b) =>
          String((a as { id: string }).id).localeCompare(
            String((b as { id: string }).id),
          ),
        );
      else if (
        /Ids$/.test(field) ||
        ["teamEfforts", "uplifts", "pillarKeys", "pillars"].includes(field)
      )
        entries.sort((a, b) =>
          JSON.stringify(a).localeCompare(JSON.stringify(b)),
        );
    }
    return entries;
  }
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonical(v, unorderedReads, k)]),
    );
  return value;
}
function digest(value: unknown, unorderedReads = false) {
  return createHash("sha256")
    .update(JSON.stringify(canonical(value, unorderedReads)))
    .digest("hex");
}
export const snapshotIdentity = (snapshot: AssistantSnapshot) =>
  digest(snapshot, true);
export const proposalIdentity = (batch: ProposalBatch) => digest(batch);
function upsert<T extends { id: string }>(rows: T[], record: T) {
  const index = rows.findIndex((row) => row.id === record.id);
  if (index < 0) rows.push(record);
  else rows[index] = record;
}
function inputFields(row: Values | undefined, keys: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(row ?? {}).filter(([k]) => Object.hasOwn(keys, k)),
  );
}
function checkRevision(
  op: ProposalOperation,
  old: { revision?: string } | undefined,
) {
  if (op.recordId && !old)
    throw new Error(op.kind + " record not found: " + op.recordId);
  if (
    op.recordId &&
    !op.recordId.startsWith("draft:") &&
    (!op.revision || op.revision !== old?.revision)
  )
    throw new Error("Source revision changed for " + op.recordId);
}
function requireRef(
  rows: readonly { id: string }[] | undefined,
  ref: unknown,
  field: string,
) {
  if (ref == null) return;
  for (const id of Array.isArray(ref) ? ref : [ref])
    if (!rows?.some((row) => row.id === id))
      throw new Error("Invalid " + field + " relationship: " + String(id));
}
function storedDecimals(values: Values, fields: string[], scale: number) {
  for (const field of fields)
    if (typeof values[field] === "number")
      values[field] = new Prisma.Decimal(values[field])
        .toDecimalPlaces(scale)
        .toNumber();
}
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? (value as string[]) : [];
function syncRelation(
  ids: string[] | undefined,
  id: string,
  included: boolean,
) {
  return [...(ids ?? []).filter((k) => k !== id), ...(included ? [id] : [])];
}
function checkLabor(
  snapshot: AssistantSnapshot,
  labor: {
    teamId: string | null;
    pillarId?: string | null;
    positionId?: string | null;
  }[],
) {
  for (const line of labor) {
    requireRef(snapshot.workforce.teams, line.teamId, "labor team");
    requireRef(snapshot.workforce.pillars, line.pillarId, "labor pillar");
    if (
      line.positionId &&
      !snapshot.workforce.positions.some(
        (p) =>
          p.id === line.positionId &&
          p.status !== "eliminated" &&
          laborPositionMatches(line, p),
      )
    )
      throw new Error(
        "Labor position must belong directly to the selected team or pillar",
      );
  }
}
/** Replace the labor owned by these packages without erasing separately entered native estimates. */
function reconcilePackageEfforts(
  proposed: TeamEffort[],
  previous: TeamEffort[],
  recorded: TeamEffort[] = [],
  supplied: TeamEffort[] = [],
): TeamEffort[] {
  const key = (line: TeamEffort) =>
    line.positionId ??
    (line.pillarId ? "pillar:" + line.pillarId : "team:" + line.teamId);
  const stored = (line: TeamEffort) => ({
    ...line,
    hours: new Prisma.Decimal(line.hours).toDecimalPlaces(2).toNumber(),
  });
  const owned = new Set(previous.map((line) => laborBasis({}, [stored(line)])));
  const requested = new Map(proposed.map((line) => [key(line), stored(line)]));
  const merged = new Map(requested);
  // Check the recorded rows first. A copied draft must not hide a native change
  // on a shared resource. Explicit native edits can still update separate rows.
  for (const source of [...recorded, ...supplied]) {
    const line = stored(source),
      identity = key(line);
    const signature = laborBasis({}, [line]);
    if (owned.has(signature)) continue;
    const planned = requested.get(identity);
    if (planned) {
      if (
        planned.hours !== line.hours ||
        planned.teamId !== line.teamId ||
        (planned.pillarId ?? null) !== (line.pillarId ?? null)
      ) {
        throw new Error(
          "Reconcile the implementation packages with independent native labor for " +
            identity +
            ". The resource has " +
            line.hours +
            " native hours and " +
            planned.hours +
            " package hours.",
        );
      }
      // A package-only copy carries no native notes or timing. A matching manual
      // total can use the new package basis while keeping its original details.
      if (signature === laborBasis({}, [planned])) continue;
    }
    merged.set(identity, line);
  }
  return teamEffortsInput.parse([...merged.values()]);
}
type PlanningOp = "initiative" | "technology" | "issue";
function applyPlanning(
  s: AssistantSnapshot,
  o: ProposalOperation,
  kind: PlanningOp,
  id: string,
  day: string,
) {
  const rows = s.planning.rows;
  const old = rows.find((r) => r.id === o.recordId && r.kind === kind);
  checkRevision(o, old);
  const values: Values = {
    ...newPlanningValues(
      kind,
      s.finance.methods[0]?.values ?? defaultMethodValues,
      day,
    ),
    ...old?.values,
    ...o.values,
  };
  if (kind === "issue" && values.openedDate == null) values.openedDate = day;
  let efforts = o.teamEfforts;
  if (o.workBreakdown) {
    checkLabor(s, o.workBreakdown);
    const estimate = estimatePackages(o.workBreakdown);
    const previous = old?.estimationEvidence
      ? estimatePackages(old.estimationEvidence.workBreakdown)
      : null;
    if (estimate.recurringTeam) {
      if (values.teamId && values.teamId !== estimate.recurringTeam)
        throw new Error(
          "Ongoing work must match the improvement's responsible team",
        );
      values.teamId = estimate.recurringTeam;
      values.recurringHoursPerMonth = estimate.recurringHoursPerMonth;
    } else if (
      previous?.recurringTeam &&
      previous.recurringTeam === old?.values.teamId &&
      values.recurringHoursPerMonth ===
        new Prisma.Decimal(previous.recurringHoursPerMonth)
          .toDecimalPlaces(2)
          .toNumber()
    ) {
      // The retained monthly packages accounted for this native figure. A
      // different amount, including an explicitly recorded zero, is independent.
      values.recurringHoursPerMonth = null;
    }
    if (estimate.teamEfforts.length || previous?.teamEfforts.length) {
      efforts = reconcilePackageEfforts(
        estimate.teamEfforts,
        previous?.teamEfforts ?? [],
        old?.teamEfforts,
        efforts,
      );
    } else efforts ??= old?.teamEfforts;
  }
  if (efforts) {
    checkLabor(s, efforts);
    efforts = efforts.map((e) => ({
      ...e,
      hours: new Prisma.Decimal(e.hours).toDecimalPlaces(2).toNumber(),
      role:
        s.workforce.positions.find((p) => p.id === e.positionId)?.title ?? "",
    }));
    if (efforts.some((e) => e.hours <= 0))
      throw new Error("Labor must be at least 0.01 hours per resource");
    if (efforts.length)
      values.effortHours = efforts
        .reduce((total, e) => total.plus(e.hours), new Prisma.Decimal(0))
        .toNumber();
    else if (old?.teamEfforts?.length) values.effortHours = null;
  } else if (
    kind === "initiative" &&
    old?.teamEfforts?.length &&
    o.values.effortHours !== undefined &&
    o.values.effortHours !== old.values.effortHours
  )
    throw new Error("Edit detailed labor lines to change the total estimate");
  const parsed = planningSchemas[kind].parse(values) as Record<
    string,
    FieldValue
  >;
  storedDecimals(
    parsed,
    [
      "oneTimeCost",
      "recurringCost",
      "implementationCost",
      "annualLicenseCost",
      "annualOperatingCost",
      "maintenanceHoursPerMonth",
      "recurringHoursPerMonth",
    ],
    2,
  );
  storedDecimals(
    parsed,
    ["coveragePercent", "utilizationPercent", "effortHours"],
    4,
  );
  if (kind === "initiative") {
    if (
      (parsed.investmentState === "approved" &&
        old?.values.investmentState !== "approved") ||
      (["in-progress", "completed"].includes(String(parsed.status)) &&
        parsed.status !== old?.values.status) ||
      (committedWork(parsed) &&
        (parsed.startDate !== old?.values.startDate ||
          parsed.endDate !== old?.values.endDate))
    )
      throw new Error(
        "Approval, delivery status and committed dates require a native decision",
      );
  }
  requireRef(s.workforce.positions, parsed.ownerId, "owner");
  requireRef(s.workforce.teams, parsed.teamId, "team");
  requireRef(s.capabilities, parsed.capabilityIds, "capability");
  requireRef(s.workforce.positions, parsed.positionIds, "position");
  requireRef(s.context.objectives, parsed.objectiveIds, "objective");
  for (const [field, target] of Object.entries({
    initiativeIds: "initiative",
    issueIds: "issue",
    maturityPrerequisiteIds: "initiative",
    responsibilityIds: "responsibility",
    dependencyIds: kind,
    technologyIds: "technology",
    alternativeIds: "technology",
  })) {
    const links = strings(parsed[field]);
    if (!links.length) continue;
    requireRef(
      rows.filter((r) => r.kind === target),
      links,
      field,
    );
    if (
      (field === "dependencyIds" || field === "maturityPrerequisiteIds") &&
      dependencyCycle(
        rows
          .filter((r) => r.kind === kind)
          .map((r) => ({ id: r.id, dependencies: strings(r.values[field]) })),
        id,
        links,
      )
    )
      throw new Error(field + " contains a cycle");
  }
  if (kind === "technology") {
    if (strings(parsed.alternativeIds).includes(id))
      throw new Error("A technology cannot be its own alternative");
    requireRef(s.workforce.teams, parsed.owningDepartmentId, "owning team");
    requireRef(s.workforce.teams, parsed.payingDepartmentId, "paying team");
    if (
      parsed.retirementDate &&
      parsed.startDate &&
      parsed.retirementDate < parsed.startDate
    )
      throw new Error("Retirement cannot precede deployment");
    if (
      parsed.state !== "existing" &&
      parsed.selectedOption &&
      s.finance.renewals?.obligations.some(
        (b) =>
          b.technologyId === id &&
          ["resource-license", "resource-operating"].includes(b.coverage) &&
          s.finance.renewals?.cycles.some((c) => c.obligationId === b.id),
      )
    )
      throw new Error("Preserve split renewal coverage on this technology");
  }
  if (
    kind === "technology" &&
    parsed.procurementStatus === "purchased" &&
    old?.values.procurementStatus !== "purchased"
  )
    throw new Error(
      "Purchasing a technology requires a native procurement decision",
    );
  const record: PlanningRow = {
    ...old,
    id,
    kind,
    revision: old?.revision ?? id,
    values: parsed,
    ...(efforts ? { teamEfforts: efforts } : {}),
  };
  if (kind === "initiative") {
    if (o.workBreakdown)
      record.estimationEvidence = {
        workBreakdown: o.workBreakdown,
        stale: false,
      };
    else if (old?.estimationEvidence)
      record.estimationEvidence = {
        ...old.estimationEvidence,
        stale:
          old.estimationEvidence.stale ||
          laborBasis(old.values, old.teamEfforts) !==
            laborBasis(record.values, record.teamEfforts),
      };
    record.uplifts = strings(parsed.capabilityIds).map(
      (capabilityId) =>
        old?.uplifts?.find((u) => u.capabilityId === capabilityId) ?? {
          capabilityId,
          uplift: 0,
          rationale: String(parsed.justification),
        },
    );
  }
  upsert(rows, record);
  if (kind === "initiative" || kind === "issue") {
    const otherKind = kind === "initiative" ? "issue" : "initiative";
    const ownKey = kind === "initiative" ? "issueIds" : "initiativeIds";
    const otherKey = kind === "initiative" ? "initiativeIds" : "issueIds";
    for (const row of rows.filter((r) => r.kind === otherKind))
      row.values[otherKey] = syncRelation(
        strings(row.values[otherKey]),
        id,
        strings(parsed[ownKey]).includes(row.id),
      );
    for (const objective of s.context.objectives) {
      const key = kind === "initiative" ? "initiativeIds" : "deficiencyIds";
      objective[key] = syncRelation(
        objective[key],
        id,
        strings(parsed.objectiveIds).includes(objective.id),
      );
    }
  }
  return { ...o, values: parsed, ...(efforts ? { teamEfforts: efforts } : {}) };
}

function applyObjective(
  s: AssistantSnapshot,
  o: ProposalOperation,
  id: string,
) {
  const old = s.context.objectives.find((v) => v.id === o.recordId);
  checkRevision(o, old);
  const values = objectiveInput.parse({
    active: true,
    capabilityIds: [],
    ownerId: null,
    rationale: "",
    ...inputFields(old, objectiveInput.shape),
    ...o.values,
  });
  if (
    values.lifecycleStatus === "achieved" &&
    old?.lifecycleStatus !== "achieved"
  )
    throw new Error("Objective achievement requires native confirmation");
  requireRef(s.capabilities, values.capabilityIds, "capability");
  requireRef(
    s.planning.rows.filter((r) => r.kind === "initiative"),
    values.initiativeIds,
    "improvement",
  );
  requireRef(
    s.planning.rows.filter((r) => r.kind === "issue"),
    values.deficiencyIds,
    "deficiency",
  );
  requireRef(
    s.workforce.positions.filter((p) => p.status !== "eliminated"),
    values.ownerId,
    "active owner",
  );
  for (const r of s.planning.rows) {
    const refs =
      r.kind === "issue"
        ? values.deficiencyIds
        : r.kind === "initiative"
          ? values.initiativeIds
          : null;
    if (refs)
      r.values.objectiveIds = syncRelation(
        strings(r.values.objectiveIds),
        id,
        refs.includes(r.id),
      );
  }
  upsert(s.context.objectives, {
    ...values,
    id,
    revision: old?.revision ?? id,
  });
  upsert(s.planning.options.objectives, {
    id,
    label: values.title,
    targetPeriod: values.targetPeriod,
    active: values.active,
    priority: values.priority,
  });
  return { ...o, values };
}
function applyPosition(s: AssistantSnapshot, o: ProposalOperation, id: string) {
  const w = s.workforce;
  const old = w.positions.find((p) => p.id === o.recordId);
  checkRevision(o, old);
  const values = positionInput.parse({
    status: "proposed",
    fte: 1,
    pillarId: null,
    annualCost: null,
    startYear: null,
    justification: null,
    currency: "USD",
    ...inputFields(old, positionInput.shape),
    ...o.values,
  });
  if (
    (!old || values.status !== old.status) &&
    !["proposed", "conditional"].includes(values.status)
  )
    throw new Error("Only proposed or conditional positions may be staged");
  if (values.teamId)
    values.pillarId ??=
      w.teams?.find((t) => t.id === values.teamId)?.pillarId ?? null;
  const error = placementError(w, values);
  if (error) throw new Error(error);
  requireRef(w.positions, values.managerPositionId, "manager");
  if (
    reportingCycle(
      w.positions.map((p) => ({
        id: p.id,
        managerId: p.managerPositionId ?? null,
      })),
      id,
      values.managerPositionId ?? null,
    )
  )
    throw new Error("Position reporting cycle");
  for (const [level, nodes] of [
    ["department", w.departments],
    ["pillar", w.pillars],
    ["team", w.teams],
  ] as const) {
    if (
      nodes?.some(
        (n) => n.leadPositionId === id && !leaderEligible(values, level, n.id),
      )
    )
      throw new Error(
        "Position must remain eligible for its leadership assignment",
      );
  }
  if (values.jobGradeCode) {
    const grade = w.jobGrades?.find((g) => g.code === values.jobGradeCode);
    if (!grade) throw new Error("Unknown job grade: " + values.jobGradeCode);
    values.annualSalary = grade.annualSalary;
    values.benefitsRate = null;
    values.currency = "USD";
    values.annualCost = positionCompensation(
      grade.annualSalary,
      values.fte,
    ).annualCost;
  } else {
    const prior = old && !old.jobGradeCode ? old : undefined;
    values.annualSalary = prior?.annualSalary ?? null;
    values.benefitsRate = prior?.benefitsRate ?? null;
    values.annualCost = positionAnnualCost({
      ...values,
      annualCost: prior?.annualCost ?? null,
    });
    if (prior) values.currency = prior.currency;
  }
  for (const key of ["annualSalary", "benefitsRate", "annualCost"] as const) {
    if (
      o.values[key] !== undefined &&
      o.values[key] !== null &&
      values[key] !== o.values[key]
    )
      throw new Error(
        "Compensation is determined by the Workforce job grade; review " + key,
      );
  }
  storedDecimals(values, ["productiveHours"], 2);
  if (values.productiveHours === 0)
    throw new Error("Productive hours must be at least 0.01");
  upsert(w.positions, { ...old, ...values, id, revision: old?.revision ?? id });
  s.planning.options.positions = positionOptions(
    w.positions.map((p) => ({
      ...p,
      teamName: w.teams?.find((t) => t.id === p.teamId)?.name,
    })),
  );
  upsert(s.context.positions, { id, title: values.title });
  return { ...o, values };
}
function applyBau(s: AssistantSnapshot, o: ProposalOperation, id: string) {
  const records = (s.workforce.bauWork ??= []);
  const old = records.find((b) => b.id === o.recordId);
  checkRevision(o, old);
  const values = bauInput.parse({
    active: true,
    notes: "",
    ...inputFields(old, bauInput.shape),
    ...o.values,
  });
  requireRef(s.workforce.positions, values.positionId, "BAU position");
  storedDecimals(values, ["hoursPerYear"], 2);
  if (values.hoursPerYear <= 0)
    throw new Error("BAU work must be at least 0.01 hours per year");
  upsert(records, { ...values, id, revision: old?.revision ?? id });
  return { ...o, values };
}
function applyCapability(
  s: AssistantSnapshot,
  o: ProposalOperation,
  day: string,
) {
  if (!o.recordId)
    throw new Error("Choose an existing catalogue capability to assess");
  const old = s.capabilities.find((c) => c.id === o.recordId);
  checkRevision(o, old);
  if (!old) throw new Error("Catalogue capability not found");
  if ("revision" in o.values)
    throw new Error("Supply the source revision on the operation");
  const values = capabilityUpdateSchema.parse(o.values);
  requireRef(
    s.workforce.positions.filter((p) => p.status !== "eliminated"),
    values.ownerPositionId,
    "active owner",
  );
  requireRef(
    s.workforce.teams,
    values.accountableFunctionId,
    "accountable team",
  );
  if (
    values.pillarKeys?.some(
      (k) => !s.workforce.pillars.some((p) => p.key === k),
    )
  )
    throw new Error("Unknown capability pillar");
  Object.assign(old, values);
  if (values.targetPeriod !== undefined)
    old.recordedTargetPeriod = values.targetPeriod;
  if (values.targetDate !== undefined)
    old.recordedTargetDate = values.targetDate;
  if (["currentLevel", "confidence", "reviewState"].some((k) => k in values)) {
    if (values.lastReviewed === undefined) old.lastReviewed = day;
    old.assessedAt = old.currentLevel == null ? null : day + "T00:00:00.000Z";
    old.assessedByName = null;
  }
  old.ownerPositionTitle =
    s.workforce.positions.find((p) => p.id === old.ownerPositionId)?.title ??
    null;
  old.accountableFunctionName =
    s.workforce.teams?.find((t) => t.id === old.accountableFunctionId)?.name ??
    null;
  if (values.riskExposure !== undefined)
    old!.assessedRiskExposure = values.riskExposure;
  upsert(s.planning.options.capabilities, {
    id: old!.id,
    label: old!.name,
    current: old!.currentLevel,
    target: old!.targetLevel,
    applicable: old!.applicable,
    pillars: old!.pillarKeys,
  });
  return { ...o, values };
}

const decisionOverrides = z
  .object({
    fundingLimitBasis: z.enum(["total-plan", "new-investment"]).optional(),
    horizonYears: z.number().int().min(1).max(5).optional(),
    planningBoundary: planningBoundarySchema.optional(),
    scheduling: z
      .object({
        improvements: z
          .record(
            z.string(),
            z
              .object({
                priority: z.number().int().min(1).max(5).nullable().optional(),
                deferred: z.boolean().optional(),
              })
              .strict(),
          )
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
function mergeAssumptions(
  s: AssistantSnapshot,
  current: unknown,
  requested: unknown,
) {
  if (requested === undefined || requested === current) return current;
  if (typeof requested !== "string")
    throw new Error(
      "Scenario assumptions must use native serialized decisions",
    );
  const raw = JSON.parse(requested);
  const data = readScenarioAssumptions(
    typeof current === "string" ? current : undefined,
  );
  // Full serialized native assumptions may be replayed by a saved draft. Only
  // calculation boundary/duration and improvement priority/deferral are editable.
  const complete = scenarioAssumptions.parse(raw);
  for (const key of [
    "budgetYears",
    "perspective",
    "budgetIds",
    "excludedRenewalIds",
  ] as const)
    if (
      Object.hasOwn(raw, key) &&
      JSON.stringify(complete[key]) !== JSON.stringify(data[key])
    )
      throw new Error(
        "Scenario funding selection is inherited from native records",
      );
  const scheduling = raw.scheduling ?? {};
  for (const key of [
    "productiveHours",
    "operationalMultiplier",
    "positionHours",
    "teamKinds",
  ] as const)
    if (
      Object.hasOwn(scheduling, key) &&
      JSON.stringify(complete.scheduling[key]) !==
        JSON.stringify(data.scheduling[key])
    )
      throw new Error("Scenarios inherit staffing, capacity and effort");
  const decisions = Object.fromEntries(
    Object.entries(scheduling.improvements ?? {}).map(([id, patch]) => {
      const value = patch as Record<string, unknown>;
      for (const key of [
        "earliestStart",
        "fixed",
        "effortMultiplier",
      ] as const) {
        const previous = data.scheduling.improvements[id] ?? {
          earliestStart: null,
          fixed: false,
          effortMultiplier: 1,
        };
        if (Object.hasOwn(value, key) && value[key] !== previous[key])
          throw new Error("Scenarios inherit staffing, capacity and effort");
      }
      return [
        id,
        {
          ...(Object.hasOwn(value, "priority")
            ? { priority: value.priority }
            : {}),
          ...(Object.hasOwn(value, "deferred")
            ? { deferred: value.deferred }
            : {}),
        },
      ];
    }),
  );
  const input = decisionOverrides.safeParse({
    ...(raw.fundingLimitBasis !== undefined
      ? { fundingLimitBasis: raw.fundingLimitBasis }
      : {}),
    ...(raw.horizonYears !== undefined
      ? { horizonYears: raw.horizonYears }
      : {}),
    ...(raw.planningBoundary !== undefined
      ? { planningBoundary: raw.planningBoundary }
      : {}),
    scheduling: { improvements: decisions },
  });
  if (!input.success)
    throw new Error(
      "Scenarios inherit staffing, capacity and effort. Only improvement priority and deferral may change.",
    );
  if (input.data.horizonYears !== undefined)
    data.horizonYears = input.data.horizonYears;
  if (input.data.fundingLimitBasis !== undefined)
    data.fundingLimitBasis = input.data.fundingLimitBasis;
  if (input.data.planningBoundary !== undefined) {
    const error = validatePlanningBoundary(
      s.workforce,
      input.data.planningBoundary,
    );
    if (error) throw new Error(error);
    data.planningBoundary = input.data.planningBoundary;
  }
  const changes = input.data.scheduling?.improvements ?? {};
  requireRef(
    s.planning.rows.filter((r) => r.kind === "initiative"),
    Object.keys(changes),
    "scenario improvement priority/deferral",
  );
  for (const [id, patch] of Object.entries(changes)) {
    data.scheduling.improvements[id] = {
      earliestStart: null,
      priority: null,
      fixed: false,
      deferred: false,
      effortMultiplier: 1,
      ...(Object.hasOwn(data.scheduling.improvements, id)
        ? data.scheduling.improvements[id]
        : {}),
      ...patch,
    };
  }
  return JSON.stringify(data);
}
function applyScenario(s: AssistantSnapshot, o: ProposalOperation, id: string) {
  const rows = s.finance.rows,
    old = rows.find((r) => r.kind === "scenario" && r.id === o.recordId);
  checkRevision(o, old);
  const method = s.finance.methods.find(
    (m) => m.id === (old?.values.methodVersionId ?? s.finance.methods[0]?.id),
  );
  if (!method)
    throw new Error("Configure a planning method before staging a scenario");
  const values = scenarioInput.parse({
    kind: "alternative-funding",
    active: true,
    conditional: false,
    evidenceStatus: "proposed",
    isDefault: false,
    methodVersionId: method.id,
    startYear: method.values.planStartYear,
    currency: method.values.currency,
    fiscalStartMonth: method.values.fiscalStartMonth,
    ...old?.values,
    ...o.values,
    assumptions:
      mergeAssumptions(
        s,
        old?.values.assumptions ??
          (s.workforce.configuration?.defaultPlanningBoundary
            ? JSON.stringify({
                fundingLimitBasis: "new-investment",
                planningBoundary:
                  s.workforce.configuration.defaultPlanningBoundary,
              })
            : JSON.stringify({ fundingLimitBasis: "new-investment" })),
        o.values.assumptions,
      ) ?? "{}",
  });
  if (
    values.methodVersionId !== method.id ||
    values.currency !== (old?.values.currency ?? method.values.currency) ||
    values.fiscalStartMonth !==
      (old?.values.fiscalStartMonth ?? method.values.fiscalStartMonth)
  )
    throw new Error(
      "Inherit method, currency and fiscal convention from the configured plan",
    );
  if (
    (values.evidenceStatus === "approved" &&
      old?.values.evidenceStatus !== "approved") ||
    (values.isDefault && !old?.values.isDefault)
  )
    throw new Error(
      "Scenario approval and changing the default plan require a native decision",
    );
  for (const field of ["baselineAnnualCost", "baselineSource"] as const)
    if (o.values[field] != null && o.values[field] !== old?.values[field])
      throw new Error("Scenarios inherit the baseline from native resources");
  if (
    rows.some(
      (r) =>
        (r.kind === "target" || r.kind === "budget") &&
        r.values.scenarioId === id &&
        (Number(r.values.year) < values.startYear ||
          Number(r.values.year) >= values.startYear + scenarioHorizon(values)),
    )
  )
    throw new Error(
      "Existing targets and budgets must fit the scenario horizon",
    );
  upsert(rows, {
    id,
    kind: "scenario",
    values: values as FinanceRow["values"],
    revision: old?.revision ?? id,
  });
  return { ...o, values };
}
const decisionsSchema = z
  .object({
    items: z.array(itemInput).max(10000).default([]),
    budgets: z.array(budgetInput).max(5).default([]),
    assumptions: z.string().max(1000000).optional(),
  })
  .strict();
function applyDecisions(
  s: AssistantSnapshot,
  o: ProposalOperation,
  draftTarget: boolean,
) {
  const parent = s.finance.rows.find(
    (r) => r.id === o.recordId && r.kind === "scenario",
  );
  if (!parent)
    throw new Error(
      "Choose an existing or proposed scenario for these decisions",
    );
  if (!draftTarget) checkRevision(o, parent);
  const values = decisionsSchema.parse(o.values);
  if (values.assumptions !== undefined) {
    const merged = String(
      mergeAssumptions(s, parent.values.assumptions, values.assumptions),
    );
    values.assumptions = merged;
    parent.values.assumptions = merged;
  }
  const seen = new Set<string>();
  const firstYear = Number(parent.values.startYear);
  const lastYear = firstYear + scenarioHorizon(parent.values) - 1;
  if (
    s.finance.rows.some(
      (r) =>
        (r.kind === "target" || r.kind === "budget") &&
        r.values.scenarioId === parent.id &&
        (Number(r.values.year) < firstYear || Number(r.values.year) > lastYear),
    )
  )
    throw new Error(
      "Existing targets and budgets must fit the scenario horizon",
    );
  for (const item of values.items) {
    if (item.scenarioId !== parent.id)
      throw new Error("Scenario decision refers to a different scenario");
    if (!item.initiativeId)
      throw new Error(
        "Select improvements; positions and technology follow native requirements",
      );
    requireRef(
      s.planning.rows.filter((r) => r.kind === "initiative"),
      item.initiativeId,
      "scenario improvement",
    );
    if (seen.has(item.initiativeId))
      throw new Error("Duplicate improvement decision");
    seen.add(item.initiativeId);
    const old = s.finance.rows.find(
      (r) =>
        r.kind === "item" &&
        r.values.scenarioId === parent.id &&
        r.values.initiativeId === item.initiativeId,
    );
    const id = old?.id ?? parent.id + ":item:" + item.initiativeId;
    upsert(s.finance.rows, {
      id,
      kind: "item",
      revision: old?.revision ?? id,
      values: item,
    });
  }
  for (const budget of values.budgets) {
    const first = Number(parent.values.startYear);
    if (
      budget.scenarioId !== parent.id ||
      budget.year < first ||
      budget.year >= first + scenarioHorizon(parent.values) ||
      seen.has("year:" + budget.year)
    )
      throw new Error("Invalid or duplicate scenario funding year");
    seen.add("year:" + budget.year);
    const old = s.finance.rows.find(
      (r) =>
        r.kind === "budget" &&
        r.values.scenarioId === parent.id &&
        r.values.year === budget.year,
    );
    const id = old?.id ?? parent.id + ":budget:" + budget.year;
    upsert(s.finance.rows, {
      id,
      kind: "budget",
      revision: old?.revision ?? id,
      values: budget,
    });
  }
  return { ...o, values };
}
function applyBudget(s: AssistantSnapshot, o: ProposalOperation, id: string) {
  const data = s.finance.annualBudgets;
  if (!data) throw new Error("Annual Budget inputs are unavailable");
  const old = data.lines.find((l) => l.id === o.recordId);
  checkRevision(o, old);
  if ("id" in o.values || "revision" in o.values)
    throw new Error(
      "Identify the budget line with the proposal record ID and revision",
    );
  const worksheet = z
    .enum(entryWorksheets)
    .parse(o.values.worksheet ?? old?.worksheet);
  const values = budgetLineInput.parse({
    ...newBudgetLine(
      String(o.values.planId ?? old?.planId ?? ""),
      worksheet,
      String(o.values.accountId ?? old?.accountId ?? ""),
    ),
    ...inputFields(old, budgetLineInput.shape),
    ...o.values,
  });
  delete values.id;
  delete values.revision;
  if (
    values.approved !== (old?.approved ?? null) ||
    values.revisedApproved !== (old?.revisedApproved ?? null)
  )
    throw new Error("Budget approval requires a native decision");
  const plan = data.plans.find((p) => p.id === values.planId);
  if (!plan || plan.status !== "Draft" || (old && old.planId !== plan.id))
    throw new Error("Choose a draft Annual Budget plan");
  requireRef(
    data.accounts.filter((a) => a.active),
    values.accountId,
    "active budget account",
  );
  requireRef(
    data.accounts.filter((a) => a.active),
    values.accountOverrideId,
    "active account override",
  );
  if (values.departmentId !== (old?.departmentId ?? null))
    throw new Error("Legacy operating-team references are read-only");
  const dept = data.financialDepartment ?? defaultFinancialDepartment;
  if (values.financialDepartmentId && values.financialDepartmentId !== dept.id)
    throw new Error("Select the configured financial department");
  values.financialDepartmentId = dept.id;
  requireRef(
    s.planning.rows.filter((r) => r.kind === "initiative"),
    values.improvementIds,
    "supporting improvements",
  );
  const tech = s.planning.rows.find(
    (r) => r.kind === "technology" && r.id === values.technologyId,
  );
  if (
    values.technologyId &&
    (!tech ||
      (tech.values.state !== "proposed" && old?.technologyId !== tech.id) ||
      tech.values.currency !== plan.currency ||
      (values.component === "additional" && !values.additionalExpense))
  )
    throw new Error(
      "Choose a proposed technology, matching currency and cost component",
    );
  const initiative = s.planning.rows.find(
    (r) => r.kind === "initiative" && r.id === values.initiativeId,
  );
  if (
    values.initiativeId &&
    (!initiative ||
      initiative.values.currency !== plan.currency ||
      !["resource-once", "resource-recurring"].includes(values.component))
  )
    throw new Error(
      "Choose an improvement with a matching currency and estimate component",
    );
  const obligations = s.finance.renewals?.obligations ?? [];
  const obligation = obligations.find((b) => b.id === values.obligationId);
  if (
    values.obligationId &&
    (!obligation ||
      obligation.currency !== plan.currency ||
      obligation.coverage !== values.component)
  )
    throw new Error(
      "Choose a renewal obligation with matching currency and coverage",
    );
  const expenditureId = values.additionalExpense
    ? "budget:" + id
    : tech
      ? "technology:" + tech.id
      : obligation
        ? "obligation:" + obligation.id
        : initiative
          ? "initiative:" + initiative.id
          : old && !old.technologyId && !old.obligationId && !old.initiativeId
            ? old.expenditureId
            : "budget:" + id;
  const overlaps = (a: string, b: string) =>
    a === b ||
    (a === "resource-recurring" && b !== "resource-once") ||
    (b === "resource-recurring" && a !== "resource-once");
  const technologyId = tech?.id ?? obligation?.technologyId;
  if (
    data.lines.some((l) => {
      if (l.id === id || l.planId !== plan.id) return false;
      if (l.expenditureId === expenditureId)
        return overlaps(values.component, l.component);
      if (
        !technologyId ||
        l.additionalExpense ||
        values.additionalExpense ||
        [l.component, values.component].some(
          (c) => c === "resource-once" || c === "additional",
        )
      )
        return false;
      const other =
        l.technologyId ??
        obligations.find((b) => b.id === l.obligationId)?.technologyId;
      return (
        other === technologyId &&
        Boolean(l.technologyId) !== Boolean(values.technologyId) &&
        overlaps(values.component, l.component)
      );
    })
  )
    throw new Error(
      "This fiscal expense is already covered by another request",
    );
  values.requested = requestedAmount(
    values.worksheet,
    values.details,
    values.requested,
  );
  upsert(data.lines, {
    ...values,
    id,
    revision: old?.revision ?? id,
    expenditureId,
    attribution: old?.attribution ?? {},
  });
  return { ...o, values };
}

function applyOperation(
  snapshot: AssistantSnapshot,
  o: ProposalOperation,
  day: string,
  draftTarget: boolean,
): ProposalOperation {
  const id = o.recordId ?? o.createId ?? "draft:" + o.id;
  switch (o.kind) {
    case "issue":
    case "initiative":
    case "technology":
      return applyPlanning(snapshot, o, o.kind, id, day);
    case "objective":
      return applyObjective(snapshot, o, id);
    case "position":
      return applyPosition(snapshot, o, id);
    case "bau":
      return applyBau(snapshot, o, id);
    case "capability":
      return applyCapability(snapshot, o, day);
    case "scenario":
      return applyScenario(snapshot, o, id);
    case "scenarioDecisions":
      return applyDecisions(snapshot, o, draftTarget);
    case "budgetLine":
      return applyBudget(snapshot, o, id);
  }
}
export function prepareProposal(
  source: AssistantSnapshot,
  batch: ProposalBatch,
  operationIds?: string[],
  asOf?: string,
): Prepared {
  const snapshot = structuredClone(source);
  const day = (asOf ?? new Date().toISOString()).slice(0, 10);
  const ordered = orderProposalOperations(batch, operationIds);
  const nativeIds = new Set(
    [
      ...source.planning.rows,
      ...source.finance.rows,
      ...source.workforce.positions,
      ...(source.workforce.bauWork ?? []),
      ...source.context.objectives,
      ...source.capabilities,
      ...(source.finance.annualBudgets?.lines ?? []),
    ].map((r) => r.id),
  );
  const mapping: Record<string, string> = Object.create(null);
  const operations = ordered.map((o) => {
    try {
      // A later write can update inverse relationships on this in-memory row.
      // The reviewed native command must keep only IDs available at this step.
      if (o.createId && nativeIds.has(o.createId))
        throw new Error("Reserved record ID is already in use");
      const resolved = resolveProposalReferences(o, mapping);
      const prepared = structuredClone(
        applyOperation(
          snapshot,
          resolved,
          day,
          o.recordId?.startsWith("draft:") ?? false,
        ),
      );
      if (!o.recordId) mapping[o.id] = o.createId ?? "draft:" + o.id;
      return prepared;
    } catch (error) {
      throw new Error(
        o.id +
          " (" +
          o.kind +
          "): " +
          (error instanceof Error ? error.message : "Invalid proposal"),
      );
    }
  });
  const editedWorkloads = new Set(
    operations
      .filter((o) => o.kind === "initiative" || o.kind === "bau")
      .map((o) => o.recordId ?? o.createId ?? "draft:" + o.id),
  );
  for (const row of snapshot.planning.rows) {
    if (
      row.kind !== "initiative" ||
      !row.estimationEvidence ||
      Number(row.values.recurringHoursPerMonth) <= 0 ||
      ["cancelled", "deferred"].includes(String(row.values.status))
    )
      continue;
    for (const entry of row.estimationEvidence.workBreakdown) {
      if (
        entry.frequency !== "monthly" ||
        !entry.positionId ||
        entry.teamId !== row.values.teamId
      )
        continue;
      const deliverable = entry.deliverable.trim().toLowerCase();
      if (
        snapshot.workforce.bauWork?.some(
          (b) =>
            b.active &&
            (editedWorkloads.has(b.id) || editedWorkloads.has(row.id)) &&
            b.positionId === entry.positionId &&
            b.title.trim().toLowerCase() === deliverable,
        )
      ) {
        throw new Error(
          "The same recurring deliverable is already recorded as BAU for this position",
        );
      }
    }
  }
  for (const grade of snapshot.workforce.jobGrades ?? [])
    grade.positionCount = snapshot.workforce.positions.filter(
      (p) => p.jobGradeCode === grade.code,
    ).length;
  snapshot.workforce.teamEfforts = snapshot.planning.rows
    .filter((r) => r.kind === "initiative")
    .flatMap((row) => {
      const work = improvementFromRow(row),
        labor = improvementLabor(work);
      const period = parsePeriod(
        work.targetPeriod,
        snapshot.finance.methods[0]?.values.fiscalStartMonth ??
          defaultMethodValues.fiscalStartMonth,
      );
      const fallback = {
        startDate: work.startDate ?? period?.start ?? null,
        endDate: work.endDate ?? period?.end ?? null,
      };
      return labor.lines.flatMap((line, n) => {
        if (!line.teamId) return [];
        const effort = row.teamEfforts?.[n];
        return [
          {
            initiativeId: row.id,
            initiativeTitle: work.title,
            initiativeStatus: work.status,
            teamId: line.teamId,
            role: line.role,
            hours: line.hours,
            notes: effort?.notes ?? "",
            ...effectiveEffortDates(
              effort ?? { startDate: null, endDate: null },
              fallback,
            ),
          },
        ];
      });
    });
  // Native reads derive effective exposure from deficiencies and desired timing
  // from linked active objectives. Rebuild both after all inverse links settle.
  for (const c of snapshot.capabilities) {
    const related = snapshot.planning.rows.filter(
      (r) =>
        r.kind === "issue" && strings(r.values.capabilityIds).includes(c.id),
    );
    c.exposure = capabilityExposure(
      c.assessedRiskExposure ?? c.riskExposure,
      related.map((r) => r.values),
    );
    c.riskExposure = c.exposure.level;
    const target = snapshot.context.objectives
      .filter(
        (o) => o.active && o.capabilityIds.includes(c.id) && o.targetPeriod,
      )
      .map((o) => ({
        label: o.targetPeriod,
        period: parsePeriod(
          o.targetPeriod,
          (snapshot.finance.methods[0]?.values ?? defaultMethodValues)
            .fiscalStartMonth,
        ),
      }))
      .filter((o) => o.period)
      .sort((a, b) => a.period!.end.localeCompare(b.period!.end))[0];
    if (target) {
      c.targetPeriod = target.label;
      c.targetDate = target.period!.end;
      c.targetSource = "objective";
    } else {
      if (c.recordedTargetPeriod !== undefined)
        c.targetPeriod = c.recordedTargetPeriod;
      else if (c.targetSource === "objective") c.targetPeriod = null;
      if (c.recordedTargetDate !== undefined)
        c.targetDate = c.recordedTargetDate;
      else if (c.targetSource === "objective") c.targetDate = null;
      c.targetSource = c.targetPeriod ? "capability" : null;
    }
  }
  return { snapshot, operations };
}
function calculateScenario(s: AssistantSnapshot, row: FinanceRow) {
  const financial = scenarioReport(
    s.finance,
    s.planning,
    s.workforce,
    s.capabilities,
    row,
  );
  const schedule = scenarioSchedule(
    s.finance,
    s.planning,
    s.workforce,
    s.capabilities,
    row,
    financial,
  );
  const staffing = staffingNeed(
    schedule,
    financial.scenario.startYear,
    scenarioHorizon(financial.scenario),
  );
  const annual = financial.annual.map((year, i) => ({
    year: year.year,
    end: year.end,
    detail: year.detail,
    knownCost: year.total,
    complete: !year.missing.length,
    baseline: year.baseline,
    baselineComplete: year.baselineComplete,
    coverage: year.coverage,
    budget: year.budget,
    fundingLimitBasis: year.fundingLimitBasis,
    fundingRequirement: year.fundingRequirement,
    fundingComplete: year.fundingComplete,
    additionalFundingRequired: year.additionalFundingRequired,
    staffingNeed: staffing[i],
    completed: schedule.annual[i].completed,
    productiveHours: schedule.annual[i].productive,
    allocatedHours: schedule.annual[i].allocated,
    remainingHours: schedule.annual[i].remaining,
    gaps: schedule.annual[i].gaps,
    missing: year.missing,
  }));
  const improvements = schedule.improvements.map((i) => ({
    id: i.id,
    title: i.title,
    state: i.state,
    intendedStart: i.requestedStart,
    intendedFinish: i.targetEnd,
    committed: i.fixed,
    start: i.start,
    end: i.end,
    feasible: i.feasible,
    unmetHours: i.unmetHours,
    constraints: i.constraints,
  }));
  const unknowns = [
    ...new Set([
      ...(s.workforce.defaultProductiveHours == null
        ? [
            "Organization productive hours are unrecorded. The native schedule uses " +
              schedule.defaultProductiveHours +
              " annual hours per FTE unless a position has recorded hours.",
          ]
        : []),
      ...annual.flatMap((a) =>
        a.missing.map(
          (m) => "FY" + a.year + " " + m.title + " — " + m.fields.join(", "),
        ),
      ),
      ...schedule.resources.flatMap((r) =>
        r.uncertainty ? [r.title + " — " + r.uncertainty] : [],
      ),
      ...improvements.flatMap((i) =>
        i.constraints
          .filter((c) => ["estimate", "external", "invalid"].includes(c.type))
          .map((c) => i.title + " — " + c.message),
      ),
      ...financial.constraints
        .filter((c) => c.type === "Requirement unavailable")
        .map((c) => c.message),
    ]),
  ];
  return {
    id: row.id,
    title: financial.scenario.title,
    sourceRevision: row.id.startsWith("draft:") ? null : row.revision,
    methodVersionId: financial.methods.id,
    startYear: financial.scenario.startYear,
    fiscalStartMonth: financial.scenario.fiscalStartMonth,
    horizonYears: scenarioHorizon(financial.scenario),
    planningBoundary: readScenarioAssumptions(financial.scenario.assumptions)
      .planningBoundary ?? { kind: "enterprise" },
    planningBoundaryName: (() => {
      const boundary = readScenarioAssumptions(
        financial.scenario.assumptions,
      ).planningBoundary;
      if (!boundary || boundary.kind === "enterprise") return "Enterprise";
      const units =
        boundary.kind === "department"
          ? s.workforce.departments
          : boundary.kind === "pillar"
            ? s.workforce.pillars
            : s.workforce.teams;
      return (
        units?.find((unit) => unit.id === boundary.id)?.name ??
        "Unknown planning boundary"
      );
    })(),
    currency: financial.scenario.currency,
    start: schedule.start,
    end: schedule.end,
    annual,
    improvements,
    objectives: schedule.objectives,
    maturity: {
      version: schedule.maturity.version,
      assessedCurrent: schedule.maturity.assessedCurrent,
      capabilities: schedule.maturity.capabilities.map((cap) => ({
        ...cap,
        years: cap.years.map(
          ({ year, end, projected, gap, exceedsTarget }) => ({
            year,
            end,
            projected,
            gap,
            exceedsTarget,
          }),
        ),
      })),
      program: schedule.maturity.program.map(
        ({
          year,
          end,
          projected,
          assessed,
          unassessed,
          baselineOnly,
          atTarget,
          aboveTarget,
          insufficient,
          targetGapClosed,
          remainingTargetGap,
        }) => ({
          year,
          end,
          projected,
          assessed,
          unassessed,
          baselineOnly,
          atTarget,
          aboveTarget,
          insufficient,
          targetGapClosed,
          remainingTargetGap,
        }),
      ),
    },
    requirements: financial.requirements,
    staffing,
    staffingComposition: schedule.staffing,
    unknowns,
    constraints: financial.constraints,
    fundingNotices: financial.fundingNotices,
    knownCumulativeCost: financial.cumulative,
    complete: financial.complete,
  };
}
function savedComparison(
  source: AssistantSnapshot,
  after: ReturnType<typeof calculateScenario>,
) {
  const old = source.finance.rows.find(
    (r) => r.kind === "scenario" && r.id === after.id,
  );
  if (
    !old ||
    old.values.currency !== after.currency ||
    old.values.startYear !== after.startYear ||
    old.values.fiscalStartMonth !== after.fiscalStartMonth ||
    scenarioHorizon(old.values) !== after.horizonYears
  )
    return null;
  const before = calculateScenario(source, old);
  const difference = (value: string, previous: string) =>
    new Prisma.Decimal(value).minus(previous).toFixed(2);
  return {
    previousKnownCost: before.knownCumulativeCost,
    previousCostsComplete: before.complete,
    knownCostDifference: difference(
      after.knownCumulativeCost,
      before.knownCumulativeCost,
    ),
    annual: after.annual.map((a, i) => ({
      year: a.year,
      knownCostDifference: difference(a.knownCost, before.annual[i].knownCost),
      completedDifference: a.completed - before.annual[i].completed,
      additionalFteDifference:
        a.staffingNeed.fte - before.annual[i].staffingNeed.fte,
    })),
  };
}
export function evaluateProposal(
  source: AssistantSnapshot,
  batch: ProposalBatch,
  options: {
    operationIds?: string[];
    scenarioIds?: string[];
    calculatedAt?: string;
  } = {},
) {
  const calculatedAt = options.calculatedAt ?? new Date().toISOString();
  const { snapshot, operations } = prepareProposal(
    source,
    batch,
    options.operationIds,
    calculatedAt,
  );
  const rows = snapshot.finance.rows.filter((r) => r.kind === "scenario");
  const scenarioIds = options.scenarioIds?.map((id) =>
    id.startsWith("draft:")
      ? (operations.find((o) => o.id === id.slice(6) && o.kind === "scenario")
          ?.createId ?? id)
      : id,
  );
  if (scenarioIds) requireRef(rows, scenarioIds, "evaluated scenario");
  const scenarios = rows
    .filter((r) => !scenarioIds || scenarioIds.includes(r.id))
    .map((r) => ({
      ...calculateScenario(snapshot, r),
      sourceRevision:
        source.finance.rows.find((v) => v.kind === "scenario" && v.id === r.id)
          ?.revision ?? null,
    }));
  const evaluatedImprovementIds = [
    ...new Set(scenarios.flatMap((s) => s.improvements.map((i) => i.id))),
  ].sort();
  const changed = new Set(
    operations.map((o) => o.recordId ?? o.createId ?? `draft:${o.id}`),
  );
  const capacityUnits = new Set<string | null>();
  for (const o of operations)
    if (o.kind === "position" || o.kind === "bau") {
      const id = o.recordId ?? o.createId ?? `draft:${o.id}`;
      const ids =
        o.kind === "position"
          ? [id]
          : [
              source.workforce.bauWork?.find((b) => b.id === id)?.positionId,
              snapshot.workforce.bauWork?.find((b) => b.id === id)?.positionId,
            ];
      for (const pid of ids)
        for (const workforce of [source.workforce, snapshot.workforce]) {
          const p = workforce.positions.find((p) => p.id === pid);
          if (p)
            capacityUnits.add(
              p.teamId ?? (p.pillarId ? `pillar:${p.pillarId}` : null),
            );
        }
    }
  const affectedImprovementIds = snapshot.planning.rows
    .filter(
      (r) =>
        r.kind === "initiative" &&
        (changed.has(r.id) ||
          capacityUnits.has(
            typeof r.values.teamId === "string" ? r.values.teamId : null,
          ) ||
          r.teamEfforts?.some((e) =>
            capacityUnits.has(
              e.teamId ?? (e.pillarId ? `pillar:${e.pillarId}` : null),
            ),
          ) ||
          [
            "capabilityIds",
            "technologyIds",
            "positionIds",
            "objectiveIds",
            "dependencyIds",
          ].some((k) => strings(r.values[k]).some((id) => changed.has(id))) ||
          r.teamEfforts?.some((e) => changed.has(e.positionId ?? ""))),
    )
    .map((r) => r.id)
    .sort();
  const affected = new Set(affectedImprovementIds);
  for (let expanded = true; expanded;) {
    expanded = false;
    for (const r of snapshot.planning.rows)
      if (
        r.kind === "initiative" &&
        !affected.has(r.id) &&
        [
          ...strings(r.values.dependencyIds),
          ...strings(r.values.maturityPrerequisiteIds),
        ].some((id) => affected.has(id))
      ) {
        affected.add(r.id);
        affectedImprovementIds.push(r.id);
        expanded = true;
      }
  }
  affectedImprovementIds.sort();
  const uncoveredAffectedImprovementIds = affectedImprovementIds.filter(
    (id) => !evaluatedImprovementIds.includes(id),
  );
  const portfolioIds = snapshot.planning.rows
    .filter(
      (r) =>
        r.kind === "initiative" &&
        !["completed", "cancelled", "deferred"].includes(
          String(r.values.status),
        ),
    )
    .map((r) => r.id);
  const uncoveredImprovementIds = portfolioIds
    .filter((id) => !evaluatedImprovementIds.includes(id))
    .sort();
  const coverage = {
    affectedImprovementIds,
    evaluatedImprovementIds,
    uncoveredImprovementIds,
    uncoveredAffectedImprovementIds,
    portfolioImprovements: portfolioIds.length,
    complete: scenarios.length > 0 && uncoveredImprovementIds.length === 0,
  };
  return {
    version: batch.version,
    proposalIdentity: proposalIdentity(batch),
    operationIds: operations.map((o) => o.id),
    sourceRevisions: operations
      .filter((o) => o.revision && o.recordId)
      .map((o) => ({
        operationId: o.id,
        kind: o.kind,
        recordId: o.recordId,
        revision: o.revision!,
      })),
    inputIdentity: snapshotIdentity(source),
    calculatedAt,
    scenarios,
    coverage,
    comparison: scenarios.map((s) => ({
      id: s.id,
      title: s.title,
      currency: s.currency,
      startYear: s.startYear,
      fiscalStartMonth: s.fiscalStartMonth,
      horizonYears: s.horizonYears,
      planningBoundary: s.planningBoundary,
      planningBoundaryName: s.planningBoundaryName,
      knownCumulativeCost: s.knownCumulativeCost,
      complete: s.complete,
      unknownCount: s.unknowns.length,
      changeFromSaved: operations.length ? savedComparison(source, s) : null,
      proposedPositions: s.staffingComposition.proposed,
      completed: s.annual.at(-1)?.completed ?? 0,
      peakAdditionalFte: Math.max(0, ...s.staffing.map((y) => y.fte)),
    })),
  };
}
