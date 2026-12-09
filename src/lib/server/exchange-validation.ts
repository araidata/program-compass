import { validatePlanningArchive } from "@/lib/domain/planning-archive";
import type { SnapshotDataset } from "./snapshots";
import { validateAssistantArchive } from "./assistant-archive";
import { laborPositionMatches } from "@/lib/domain/labor";
import { validateBudgetDataset } from "@/lib/domain/budgets";
import {
  validateRenewalCoverage,
  renewalProductInput,
} from "@/lib/domain/renewals";
import { MAX_LEVEL } from "@/lib/domain/maturity";
import { jobGradeInput } from "@/lib/domain/compensation";
import type { Prisma } from "@/generated/prisma/client";
import { capabilityUpdateSchema } from "@/lib/validation";
import { loadWorkforce } from "./workforce";
import { loadPlanning } from "./planning";
import { loadContext } from "./context";
import { loadCapacity } from "./capacity";
import { loadFinance } from "./finance";
import {
  positionInput,
  teamInput,
  positionAnnualCost,
  reportingCycle,
  departmentInput,
  pillarOrganizationInput,
  bauInput,
} from "@/lib/domain/workforce";
import {
  planningSchemas,
  dependencyCycle,
  teamEffortsInput,
} from "@/lib/domain/planning";
import {
  capacitySchemas,
  allocationExceeded,
  type Assignment,
} from "@/lib/domain/capacity";
import { financeSchemas, costIdentity, type Cost } from "@/lib/domain/finance";
import {
  profileInput,
  objectiveInput,
  threatInput,
} from "@/lib/domain/context";
import { methodValuesSchema } from "@/lib/domain/methods";
import { ExchangeError, type RelationalBundle } from "./exchange-core";
import {
  placementError,
  leaderEligible,
} from "@/lib/domain/workforce-hierarchy";
const strip = (row: Record<string, unknown>, keys: string[]) =>
  Object.fromEntries(Object.entries(row).filter(([k]) => !keys.includes(k)));
/** Called inside the rollback preview and again inside the final atomic apply. */
export async function validateRestoredData(
  tx: Prisma.TransactionClient,
  bundle: RelationalBundle,
) {
  validateAssistantArchive(bundle.tables);
  const workforce = await loadWorkforce(tx);
  if (!workforce) throw new ExchangeError(409, "Workforce schema unavailable");
  for (const grade of workforce.jobGrades ?? [])
    jobGradeInput.parse(strip(grade, ["revision", "positionCount"]));
  for (const department of workforce.departments ?? []) {
    departmentInput.parse(strip(department, ["id", "revision"]));
  }
  for (const pillar of workforce.pillars) {
    pillarOrganizationInput.parse({
      name: pillar.name,
      departmentId: pillar.departmentId ?? null,
      leadPositionId: pillar.leadPositionId ?? null,
    });
  }
  for (const team of workforce.teams ?? []) {
    teamInput.parse(strip(team, ["id", "revision", "responsibilityCount"]));
    if (!workforce.pillars.some((p) => p.id === team.pillarId))
      throw new ExchangeError(400, "Team pillar not found");
  }
  for (const [level, nodes] of [
    ["department", workforce.departments ?? []],
    ["pillar", workforce.pillars],
    ["team", workforce.teams ?? []],
  ] as const) {
    for (const node of nodes)
      if (node.leadPositionId) {
        const p = workforce.positions.find((p) => p.id === node.leadPositionId);
        if (!p || !leaderEligible(p, level, node.id))
          throw new ExchangeError(
            400,
            `The ${level} leader must be a non-eliminated position in the selected ${level} (${node.id})`,
          );
      }
  }
  for (const p of workforce.positions) {
    const invalidPlacement = placementError(workforce, p);
    if (invalidPlacement) throw new ExchangeError(400, invalidPlacement);
    if (p.jobGradeCode) {
      const grade = workforce.jobGrades?.find((g) => g.code === p.jobGradeCode);
      if (
        !grade ||
        grade.annualSalary !== p.annualSalary ||
        p.currency !== "USD" ||
        p.benefitsRate !== null
      )
        throw new ExchangeError(
          400,
          "Position compensation does not match its job grade",
        );
    }
    positionInput.parse(strip(p, ["id", "revision", "statusReview"]));
    if (p.annualCost !== positionAnnualCost(p))
      throw new ExchangeError(
        400,
        "Position loaded cost does not reconcile to salary, benefits and FTE",
      );
    if (
      reportingCycle(
        workforce.positions.map((p) => ({
          id: p.id,
          managerId: p.managerPositionId ?? null,
        })),
        p.id,
        p.managerPositionId ?? null,
      )
    )
      throw new ExchangeError(400, "Position reporting hierarchy cycle");
  }
  for (const bau of workforce.bauWork ?? [])
    bauInput.parse(strip(bau, ["id", "revision"]));
  const planning = await loadPlanning(tx);
  for (const r of planning.rows) {
    planningSchemas[r.kind].parse(r.values);
    if (r.kind === "initiative") {
      const peers = planning.rows
        .filter((p) => p.kind === "initiative")
        .map((p) => ({
          id: p.id,
          dependencies: (p.values.maturityPrerequisiteIds as string[]) ?? [],
        }));
      if (
        dependencyCycle(
          peers,
          r.id,
          (r.values.maturityPrerequisiteIds as string[]) ?? [],
        )
      )
        throw new ExchangeError(400, "Maturity advancement prerequisite cycle");
      teamEffortsInput.parse(r.teamEfforts ?? []);
      for (const effort of r.teamEfforts ?? [])
        if (
          effort.positionId &&
          !workforce.positions.some(
            (p) =>
              p.id === effort.positionId &&
              p.status !== "eliminated" &&
              laborPositionMatches(effort, p),
          )
        )
          throw new ExchangeError(
            400,
            "Labor position must be non-eliminated and belong directly to its selected team or pillar",
          );
    }
    if (r.kind === "initiative" || r.kind === "technology") {
      const peers = planning.rows
        .filter((p) => p.kind === r.kind)
        .map((p) => ({
          id: p.id,
          dependencies: p.values.dependencyIds as string[],
        }));
      if (dependencyCycle(peers, r.id, r.values.dependencyIds as string[]))
        throw new ExchangeError(400, "Planning dependency cycle");
    }
  }
  const context = await loadContext(tx);
  if (context?.profile)
    profileInput.parse(strip(context.profile, ["id", "revision"]));
  for (const o of context?.objectives ?? [])
    objectiveInput.parse(strip(o, ["id", "revision"]));
  for (const t of context?.threats ?? []) {
    threatInput.parse(strip(t, ["id", "revision"]));
    if (t.objectiveIds.length + t.capabilityIds.length === 0)
      throw new ExchangeError(
        400,
        "Business threat needs a strategic planning relationship",
      );
  }
  const capacity = await loadCapacity(tx);
  for (const r of capacity.rows) capacitySchemas[r.kind].parse(r.values);
  const assignments = capacity.rows
    .filter((r) => r.kind === "assignment")
    .map((r) => r.values as Assignment);
  for (const p of workforce.positions)
    if (
      allocationExceeded(
        assignments.filter((a) => a.positionId === p.id),
        p.fte,
      )
    )
      throw new ExchangeError(400, "Dated assignments exceed position FTE");
  const finance = await loadFinance(tx);
  const planningArchiveError = validatePlanningArchive(workforce, finance);
  if (planningArchiveError) throw new ExchangeError(400, planningArchiveError);
  if (finance.annualBudgets) {
    validateBudgetDataset(finance.annualBudgets);
    for (const release of await tx.annualBudgetRelease.findMany())
      validateBudgetDataset(release.payload);
  }
  if (finance.renewals) {
    validateRenewalCoverage(finance.renewals);
    for (const cycle of finance.renewals.cycles)
      if (
        cycle.financialDepartmentId !== finance.renewals.financialDepartment?.id
      )
        throw new ExchangeError(400, "Invalid financial department");
    for (const { id, revision, ...values } of finance.renewals.products ?? []) {
      void id;
      void revision;
      renewalProductInput.parse(values);
    }
    for (const o of finance.renewals.obligations) {
      if (["additional", "resource-recurring"].includes(o.coverage)) continue;
      const t = planning.rows.find(
        (t) => t.kind === "technology" && t.id === o.technologyId,
      );
      if (
        (t?.values.state !== "existing" && t?.values.selectedOption) ||
        finance.rows.some(
          (r) =>
            r.kind === "cost" &&
            r.values.technologyId === o.technologyId &&
            r.values.component === "resource-recurring" &&
            r.values.active,
        )
      )
        throw new ExchangeError(
          400,
          "Split renewal cannot replace an aggregate technology estimate",
        );
    }
  }
  for (const r of finance.rows) {
    financeSchemas[r.kind].parse(r.values);
    if (
      r.kind === "cost" &&
      costIdentity(r.values as Cost) !== r.values.identity
    )
      throw new ExchangeError(400, "Financial resource identity mismatch");
  }
  for (const m of finance.methods) methodValuesSchema.parse(m.values);
  for (const c of await tx.capability.findMany({
    include: { indicators: true },
  })) {
    if (
      [c.currentLevel, c.targetLevel].some(
        (v) => v !== null && (v < 0 || v > MAX_LEVEL),
      )
    )
      throw new ExchangeError(400, "Domain maturity is invalid");
    capabilityUpdateSchema.parse({
      coverage: c.coverage,
      riskExposure: c.riskExposure,
      planningPriority: c.planningPriority,
      planningDecision: c.planningDecision,
    });
    for (const k of c.indicators)
      if (
        k.direction === "higher"
          ? k.passThreshold.lessThan(k.failThreshold)
          : k.passThreshold.greaterThan(k.failThreshold)
      )
        throw new ExchangeError(400, "KPI pass/fail boundaries are inverted");
  }
  for (const c of bundle.tables.PlanningCycle) {
    if (c.dataset !== null) {
      const d = c.dataset as {
        version?: number;
        methods?: { values: unknown };
        capabilities?: unknown[];
      };
      if (d.version !== 2 || !d.methods || !Array.isArray(d.capabilities))
        throw new ExchangeError(409, "Unsupported captured dataset version");
      methodValuesSchema.parse(d.methods.values);
      const captured = c.dataset as SnapshotDataset;
      const error = validatePlanningArchive(
        captured.workforce ?? null,
        captured.finance ?? null,
      );
      if (error)
        throw new ExchangeError(400, `Captured planning records: ${error}`);
    }
  }
}
