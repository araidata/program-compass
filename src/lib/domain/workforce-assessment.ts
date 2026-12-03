import { z } from "zod";
import { Prisma } from "../../generated/prisma/browser";

const text = z.string().trim().min(1).max(4000);
const amount = z.number().finite().min(0).max(1e12);
const fte = amount.max(1000);
const ids = z
  .array(z.string().min(1).max(100))
  .max(200)
  .refine((v) => new Set(v).size === v.length, "Duplicate role selection");
export const evidenceStatuses = [
  "measured",
  "reported_unverified",
  "illustrative",
  "forecast",
  "proposed_not_approved",
  "approved",
] as const;
const evidence = z.enum(evidenceStatuses);
const role = z
  .object({
    id: text,
    pillar: z.enum(["Leadership", "SecOps", "SAE", "GRC"]),
    title: text,
    target_title: text,
    current_fte: fte,
    additional_fte: fte,
    target_fte: fte,
    conditional_fte: fte,
    incremental_annual_salary: amount.nullable(),
    hiring_year: z.number().int().min(2000).max(2200).nullable(),
    justification: text,
    status: z.enum([
      "reconstructed_baseline",
      "proposed_not_approved",
      "conditional_not_committed",
      "approved",
    ]),
    hiring_trigger: text.optional(),
    reports_to: z.string().max(100).nullable().default(null),
    responsibilities: z.string().max(12000).default(""),
    capability_ids: ids.default([]),
    management_share: z.number().min(0).max(1).default(0),
    protected_strategy_share: z.number().min(0).max(1).default(0),
    justification_basis: z
      .enum(["workload", "capability", "risk", "leadership"])
      .default("capability"),
    evidence_source: text.default(
      "Supplied workforce specification; organization validation pending",
    ),
    alternatives: z.string().max(4000).default(""),
    service_impact: z.string().max(4000).default(""),
    demand_evidence: z.string().max(4000).default(""),
    funding: z.string().max(4000).default(""),
    approval: z.string().max(4000).default(""),
  })
  .strict();
const activity = z
  .object({
    name: text,
    volume: amount,
    hours_per_activity: amount,
    fixed_hours: amount,
  })
  .strict();
export const assessmentValues = z
  .object({
    schema_version: z.literal(2),
    organization: z
      .object({
        name: text,
        status: evidence,
        population: amount,
        users_min: amount,
        users_max: amount,
        users_planning: amount.positive(),
        endpoints: amount.positive(),
        servers: amount.positive(),
        departments_min: amount.positive(),
        it_staff_estimate: amount.positive(),
        annual_tax_revenue: amount,
      })
      .strict(),
    budget: z
      .object({
        fiscal_year: z.number().int().min(2000).max(2196),
        it_total: amount.positive(),
        security_total: amount,
        security_salary: amount,
        incremental_benefits_rate: z.number().min(0).max(3),
        status: evidence,
      })
      .strict(),
    capacity: z
      .object({
        gross_hours: amount.max(8784),
        holidays: amount,
        vacation: amount,
        sick: amount,
        training: amount,
        administration: amount,
        productive_hours: amount,
        status: evidence,
      })
      .strict(),
    roles: z.array(role).min(1).max(200),
    scenarios: z
      .array(
        z
          .object({
            id: text,
            additional_role_ids: ids,
            title: z.string().trim().min(1).max(150).optional(),
            fte,
            status: text,
            incremental_salary: amount,
            incremental_loaded_cost: amount,
            active: z.boolean().default(true),
            conditional: z.boolean().default(false),
          })
          .strict(),
      )
      .min(1)
      .max(50),
    phase_plan: z
      .array(
        z
          .object({
            year: z.number().int().min(2000).max(2200),
            additional_role_ids: ids,
            cumulative_fte: fte,
            status: text.optional(),
          })
          .strict(),
      )
      .length(5),
    workload_examples: z
      .array(
        z
          .object({
            capability: text,
            status: evidence,
            activities: z.array(activity).max(100),
            interpretation: text,
          })
          .strict(),
      )
      .max(100),
    reported_quarterly_workload: z
      .object({
        events_min: amount,
        alerts: amount,
        investigations: amount,
        status: evidence,
      })
      .strict(),
    verification_notes: z.array(text).max(100),
    conditional_expansion: z
      .object({
        minimum_fte: fte,
        intermediate_range: z.array(fte).length(2),
        expanded_range: z.array(fte).length(2),
        eligible_role_ids: ids,
        selection_rule: text,
      })
      .strict(),
    planning_policy: z
      .object({
        preferred_target_fte: fte,
        immediate_fte: fte,
        target_is_measured_requirement: z.literal(false),
        phase_timing_status: text,
        conditional_roles_excluded_from_default_target: z.literal(true),
        productive_hours_note: text,
      })
      .strict(),
    source: text.default(
      "Program_Compass_Workforce_Spec.md and Program_Compass_Workforce_Seed.json",
    ),
    effective_date: z.iso.date().default("2026-12-02"),
    governance: z.string().max(16000).default(""),
    technology_context: z.string().max(16000).default(""),
    // Shared work is entered once, then receives allocations from role groups.
    demand: z
      .array(
        z
          .object({
            id: text,
            name: text,
            capability_ids: ids,
            status: evidence,
            year: z.number().int().min(2000).max(2200),
            volume: amount.nullable(),
            hours_per_activity: amount.nullable(),
            fixed_hours: amount.nullable(),
            provider_hours: amount.nullable(),
            provider_verified: z.boolean(),
            provider_source: z.string().max(4000),
            source: text,
            owner_id: z.string().min(1).max(100).nullable(),
            confidence: z.enum(["low", "medium", "high"]),
            dependencies: z.string().max(4000).default(""),
            allocations: z
              .array(
                z
                  .object({ role_id: text, share: z.number().min(0).max(1) })
                  .strict(),
              )
              .max(200),
          })
          .strict(),
      )
      .max(500)
      .default([]),
  })
  .strict()
  .superRefine((v, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const roles = new Map(v.roles.map((r) => [r.id, r]));
    if (roles.size !== v.roles.length) fail("Duplicate role identity");
    if (new Set(v.scenarios.map((s) => s.id)).size !== v.scenarios.length)
      fail("Duplicate scenario identity");
    const productive = productiveHours(v.capacity);
    if (productive <= 0)
      fail("Leave and overhead must leave positive productive hours");
    if (v.organization.users_min > v.organization.users_max)
      fail("User range is reversed");
    if (v.budget.security_salary > v.budget.security_total)
      fail("Salary exceeds total security budget");
    const conditional = new Set(
      v.roles.filter((r) => r.conditional_fte > 0).map((r) => r.id),
    );
    for (const r of v.roles) {
      if (r.status === "approved" && !r.approval.trim())
        fail("Approved positions require an approval reference");
      if (r.conditional_fte && !r.hiring_trigger?.trim())
        fail("Conditional positions require a demand trigger");
      if (r.management_share + r.protected_strategy_share > 1)
        fail("Management and strategic allocations exceed capacity");
      if (Math.abs(r.target_fte - r.current_fte - r.additional_fte) > 0.000001)
        fail("Target FTE must equal baseline plus proposed FTE");
      if (
        r.conditional_fte &&
        (r.current_fte || r.additional_fte || r.hiring_year !== null)
      )
        fail(
          "Conditional roles must remain outside scheduled baseline/proposed staffing",
        );
      if (r.reports_to && !roles.has(r.reports_to))
        fail("Unknown reporting role");
      const seen = new Set([r.id]);
      let manager = r.reports_to;
      while (manager) {
        if (seen.has(manager)) {
          fail("Reporting hierarchy cycle");
          break;
        }
        seen.add(manager);
        manager = roles.get(manager)?.reports_to ?? null;
      }
    }
    for (const s of v.scenarios)
      for (const id of s.additional_role_ids) {
        if (!roles.has(id)) fail("Unknown scenario role");
        if (conditional.has(id) && !s.conditional)
          fail("Conditional roles require a separate conditional scenario");
        const role = roles.get(id);
        if (
          role &&
          conditional.has(id) &&
          s.status !== "illustrative_not_committed" &&
          (!role.demand_evidence.trim() ||
            !role.service_impact.trim() ||
            !role.alternatives.trim() ||
            !role.funding.trim() ||
            !role.approval.trim())
        )
          fail(
            "Conditional proposals require demand, service impact, alternatives, funding and approval",
          );
      }
    const scheduled = new Set<string>();
    for (const [i, p] of v.phase_plan.entries()) {
      if (p.year !== v.budget.fiscal_year + i)
        fail("Plan must contain five consecutive fiscal years");
      for (const id of p.additional_role_ids) {
        if (
          !roles.get(id)?.additional_fte ||
          conditional.has(id) ||
          scheduled.has(id)
        )
          fail("Plan contains unknown, conditional or duplicate hire");
        scheduled.add(id);
      }
    }
    if (new Set(v.demand.map((d) => d.id)).size !== v.demand.length)
      fail("Duplicate workload identity");
    for (const d of v.demand) {
      if (
        new Set(d.allocations.map((a) => a.role_id)).size !==
        d.allocations.length
      )
        fail("Duplicate shared allocation");
      for (const a of d.allocations)
        if (!roles.has(a.role_id)) fail("Unknown capacity role");
      if (
        (d.provider_hours ?? 0) > 0 &&
        (!d.provider_verified || !d.provider_source.trim())
      )
        fail(
          "Provider reductions require a verified distinct contribution and source",
        );
      if (
        d.provider_hours !== null &&
        d.volume !== null &&
        d.hours_per_activity !== null &&
        d.fixed_hours !== null &&
        d.provider_hours > d.volume * d.hours_per_activity + d.fixed_hours
      )
        fail("Provider contribution exceeds gross demand");
    }
    for (const r of v.roles)
      for (const year of new Set(v.demand.map((d) => d.year))) {
        const allocated = v.demand
          .filter((d) => d.year === year)
          .flatMap((d) => d.allocations)
          .filter((a) => a.role_id === r.id)
          .reduce((s, a) => s + a.share, 0);
        if (
          allocated + r.management_share + r.protected_strategy_share >
          1.000001
        )
          fail("Shared allocations exceed role capacity in a year");
      }
  });
export type AssessmentValues = z.infer<typeof assessmentValues>;
export type WorkforceAssessment = {
  id: string;
  title: string;
  revision: string;
  active: boolean;
  values: AssessmentValues;
  sourceSpec: string;
  sourceHash: string;
};
export const assessmentInput = z
  .object({
    title: text,
    active: z.boolean(),
    values: assessmentValues,
    revision: z.string().optional(),
  })
  .strict();
export function productiveHours(c: {
  gross_hours: number;
  holidays: number;
  vacation: number;
  sick: number;
  training: number;
  administration: number;
}) {
  return (
    c.gross_hours -
    c.holidays -
    c.vacation -
    c.sick -
    c.training -
    c.administration
  );
}
const decimal = (n: number) => new Prisma.Decimal(n);
export function staffingProjection(v: AssessmentValues, selected: string[]) {
  const chosen = new Set(selected);
  const baseline = v.roles.reduce((s, r) => s + r.current_fte, 0);
  let complete = true;
  let salary = decimal(0);
  let additions = 0;
  let delivery = 0;
  let strategic = 0;
  const hours = productiveHours(v.capacity);
  for (const r of v.roles) {
    const added = chosen.has(r.id) ? r.conditional_fte || r.additional_fte : 0;
    additions += added;
    if (added && r.incremental_annual_salary === null) complete = false;
    salary = salary.plus(
      decimal(r.incremental_annual_salary ?? 0).times(added),
    );
    delivery +=
      (r.current_fte + added) *
      hours *
      (1 - r.management_share - r.protected_strategy_share);
    strategic += (r.current_fte + added) * hours * r.protected_strategy_share;
  }
  const loaded = salary
    .times(decimal(1).plus(v.budget.incremental_benefits_rate))
    .toDecimalPlaces(2);
  const security = decimal(v.budget.security_total).plus(loaded);
  const pct = (
    n: InstanceType<typeof Prisma.Decimal>,
    d: InstanceType<typeof Prisma.Decimal>,
  ) => n.div(d).times(100).toFixed(2);
  const count = baseline + additions;
  return {
    fte: count,
    salary: complete ? salary.toFixed(2) : null,
    loaded: complete ? loaded.toFixed(2) : null,
    security: complete ? security.toFixed(2) : null,
    fixedItPercent: complete ? pct(security, decimal(v.budget.it_total)) : null,
    expandedItPercent: complete
      ? pct(security, decimal(v.budget.it_total).plus(loaded))
      : null,
    capacityCeiling: count * hours,
    delivery,
    strategic,
    usersPerFte: count ? v.organization.users_planning / count : null,
    endpointsPerFte: count ? v.organization.endpoints / count : null,
    serversPerFte: count ? v.organization.servers / count : null,
    departmentsPerFte: count ? v.organization.departments_min / count : null,
    ftePer1000Users: (count * 1000) / v.organization.users_planning,
    securityItHeadcountPercent:
      (count * 100) / v.organization.it_staff_estimate,
    spendingPerUser: complete
      ? security.div(v.organization.users_planning).toFixed(2)
      : null,
    spendingPerEndpoint: complete
      ? security.div(v.organization.endpoints).toFixed(2)
      : null,
  };
}
export function staffingPlan(v: AssessmentValues) {
  const selected = new Set<string>();
  return v.phase_plan.map((p) => {
    p.additional_role_ids.forEach((id) => selected.add(id));
    return {
      year: p.year,
      status: p.status ?? v.planning_policy.phase_timing_status,
      ...staffingProjection(v, [...selected]),
    };
  });
}
export function demandProjection(v: AssessmentValues, selected: string[]) {
  const roles = new Map(v.roles.map((r) => [r.id, r]));
  const chosen = new Set(selected);
  return v.demand.map((d) => {
    const gross =
      d.volume === null ||
      d.hours_per_activity === null ||
      d.fixed_hours === null
        ? null
        : d.volume * d.hours_per_activity + d.fixed_hours;
    const net =
      gross === null || d.provider_hours === null
        ? null
        : Math.max(0, gross - (d.provider_verified ? d.provider_hours : 0));
    const capacity = d.allocations.reduce((s, a) => {
      const r = roles.get(a.role_id);
      return (
        s +
        (r
          ? (r.current_fte +
              (chosen.has(r.id) ? r.conditional_fte || r.additional_fte : 0)) *
            a.share *
            productiveHours(v.capacity)
          : 0)
      );
    }, 0);
    return {
      ...d,
      gross,
      net,
      capacity,
      gap: net === null ? null : Math.max(0, net - capacity),
      requiredFte: net === null ? null : net / productiveHours(v.capacity),
    };
  });
}
