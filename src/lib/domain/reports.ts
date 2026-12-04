import { buildImprovementPlan } from "./improvement-plan";
import { planningAccountability } from "./planning";
import {
  forecastLabels,
  quarterLabel,
  improvementFromRow,
  improvementLabor,
  technologyFromRow,
  technologyCost,
  investment,
  formatAmount,
  readinessLabels,
} from "./improvements";
import type { SnapshotDataset } from "../server/snapshots";
import { summarize, indicatorStatus, gap } from "./capabilities";
import { alignmentSummary } from "./alignment";
import { objectiveCapabilities, readiness } from "./context";
import {
  capacityReport,
  activityDemand,
  constraintStatus,
  type Activity,
  type Constraint,
} from "./capacity";
import { scenarioReport } from "./finance";
import { staffingProjection, staffingPlan } from "./workforce-assessment";
export type ReportCell =
  string | number | null | { label: string; href: string };
export type ReportSection = {
  id: string;
  title: string;
  note: string;
  columns: string[];
  rows: ReportCell[][];
};
export const cellText = (cell: ReportCell) =>
  typeof cell === "object" && cell !== null
    ? cell.label
    : cell === null
      ? "Unknown"
      : String(cell);
export function buildReport(
  data: SnapshotDataset,
  options: {
    scope: string | null;
    pack: "executive" | "management";
    scenarioId: string | null;
    year: number;
  },
) {
  const caps = data.capabilities.filter(
    (c) => !options.scope || c.pillarKeys.includes(options.scope),
  );
  const capIds = new Set(caps.map((c) => c.id));
  const sections: ReportSection[] = [];
  const add = (
    id: string,
    title: string,
    note: string,
    columns: string[],
    rows: ReportCell[][],
  ) => sections.push({ id, title, note, columns, rows });
  const link = (label: string, href: string): ReportCell => ({ label, href });
  const n = (value: number | null) =>
    value === null ? null : Math.round(value * 100) / 100;
  if (!options.scope && !data.assessmentName)
    for (const a of data.workforce?.assessments?.filter((a) => a.active) ??
      []) {
      add(
        `workforce-assessment-${a.id}`,
        `${a.title} — staffing alternatives`,
        "Reconstructed baseline; occupancy unverified. Preferred target is subject to evidence. Conditional ceilings are illustrative only. Annualized USD costs are isolated alternatives, excluded from shared investment totals to prevent double counting. Source: " +
          a.values.source,
        [
          "Scenario",
          "Status",
          "FTE",
          "Added salary",
          "Added loaded cost",
          "Security budget",
          "Capacity ceiling hours",
        ],
        a.values.scenarios
          .filter((s) => s.active)
          .map((s) => {
            const p = staffingProjection(a.values, s.additional_role_ids);
            return [
              s.id,
              s.status,
              p.fte,
              p.salary,
              p.loaded,
              p.security,
              p.capacityCeiling,
            ];
          }),
      );
      add(
        `workforce-plan-${a.id}`,
        `${a.title} — three-year detail / five-year outlook`,
        "One editable plan; proposed timing, years four/five hold for reassessment. Leadership and protected strategic time reduce transactional capacity. This is not measured available capacity.",
        [
          "Year",
          "Status",
          "FTE",
          "Added loaded cost",
          "Security budget",
          "Transactional ceiling hours",
          "Protected strategy hours",
        ],
        staffingPlan(a.values).map((p) => [
          p.year,
          p.status,
          p.fte,
          p.loaded,
          p.security,
          n(p.delivery),
          n(p.strategic),
        ]),
      );
    }
  if (!options.scope && !data.assessmentName)
    for (const a of data.workforce?.assessments?.filter((a) => a.active) ??
      []) {
      if (options.pack === "management") {
        add(
          `workforce-roles-${a.id}`,
          `${a.title} — position-level planning justifications`,
          "Role groups are reconstructed, proposed or conditional; no occupancy is inferred. Reporting lines and capability mappings are planning inputs. Approval references do not delegate risk-acceptance authority.",
          [
            "Role / pillar",
            "FTE / reporting / phase",
            "Responsibilities and justification",
            "Salary / evidence / alternatives",
          ],
          a.values.roles.map((r) => [
            `${r.title} · ${r.pillar}`,
            `Baseline ${r.current_fte}; proposed +${r.additional_fte}; conditional +${r.conditional_fte}. Reports to ${a.values.roles.find((x) => x.id === r.reports_to)?.title ?? "External leadership / unassigned"}. Phase ${a.values.phase_plan.find((p) => p.additional_role_ids.includes(r.id))?.year ?? "Unscheduled"}.`,
            `${r.responsibilities}\n${r.justification_basis}: ${r.justification}\nCapability drivers: ${r.capability_ids.map((id) => data.capabilities.find((c) => c.id === id)?.code ?? id).join(", ") || "Not mapped"}\nTrigger: ${r.hiring_trigger ?? "Not conditional"}`,
            `Illustrative salary/FTE: ${r.incremental_annual_salary ?? "Unknown"} USD. ${r.status}. Source: ${r.evidence_source}. Demand: ${r.demand_evidence || "Not measured"}. Impact: ${r.service_impact || "Not entered"}. Alternatives: ${r.alternatives || "Not entered"}. Funding: ${r.funding || "Unconfirmed"}. Approval: ${r.approval || "Not approved"}.`,
          ]),
        );
        add(
          `workforce-assumptions-${a.id}`,
          `${a.title} — assumptions and unresolved evidence`,
          `Source checksum ${a.sourceHash}; effective ${a.values.effective_date}. Original SOF accountabilities and benchmark caveats remain in the immutable source specification.`,
          ["Input", "Basis / planning consequence"],
          [
            ["Source", a.values.source],
            ...Object.entries(a.values.organization).map(([key, value]) => [
              `Organization · ${key.replaceAll("_", " ")}`,
              String(value),
            ]),
            ...Object.entries(a.values.budget).map(([key, value]) => [
              `Budget · ${key.replaceAll("_", " ")}`,
              String(value),
            ]),
            ...Object.entries(a.values.capacity).map(([key, value]) => [
              `Productivity · ${key.replaceAll("_", " ")}`,
              String(value),
            ]),
            ["Governance", a.values.governance],
            ["Technology", a.values.technology_context],
            ...a.values.verification_notes.map((note) => [
              "Unresolved verification",
              note,
            ]),
          ],
        );
      }
    }
  const summary = summarize(caps, new Date(data.capturedAt));
  add(
    "summary",
    "Leadership summary",
    "Scope totals exclude unknown observations from means and disclose them separately; framework alignment is indicative planning coverage, not verified compliance.",
    ["Measure", "Value"],
    [
      ["Applicable capabilities", summary.applicable],
      ["Total capabilities", summary.total],
      ["Assessed capabilities", summary.assessed],
      [
        "KPIs passing / at risk",
        `${summary.indicators.pass} / ${summary.indicators.atRisk}`,
      ],
      [
        "KPIs failing / missing",
        `${summary.indicators.fail} / ${summary.indicators.missing}`,
      ],
      ["Unknown maturity", summary.unassessed],
      ["Mean current maturity", n(summary.averageCurrent)],
      ["Mean target maturity", n(summary.averageTarget)],
      ["Below target", summary.belowTarget],
      ["Meeting target", summary.meetsTarget],
      ["Exceeding target", summary.exceedsTarget],
      ["High / Critical risk", summary.highRisk],
      ["High / Critical priority", summary.highPriority],
      [
        "Review due / overdue",
        `${summary.reviewDue} / ${summary.reviewOverdue}`,
      ],
      ["Selected year", options.year],
      ["Captured / generated UTC", data.capturedAt],
      ["Method version", data.methods.id],
      ["Method basis", data.methods.basis],
    ],
  );
  add(
    "capability-planning",
    "Capability planning decisions",
    "Independent strategic judgments; coverage, risk and priority do not calculate maturity. No automatic staffing or financial commitments.",
    [
      "Capability",
      "Gap",
      "Coverage",
      "Risk / priority",
      "Decision / rationale",
    ],
    caps.map((c) => [
      link(c.name, `/capabilities?topic=${c.id}`),
      !c.applicable ? "Not Applicable" : (gap(c) ?? "Not Assessed"),
      c.coverage ?? "Not recorded",
      `${c.riskExposure ?? "Not Assessed"} / ${c.planningPriority ?? "Not Assigned"}`,
      `${c.planningDecision ?? "Not Determined"}; ${c.businessRationale ?? "No business rationale recorded"}${c.planningAction ? `; ${c.planningAction}` : ""}`,
    ]),
  );
  if (data.context) {
    const profile = data.context.profile;
    add(
      "context",
      "Business context and objectives",
      "Organization-entered facts and strategic planning consequences.",
      ["Driver", "Planning decision / consequence", "Indicative readiness"],
      [
        ["Mission", profile?.mission ?? null, null],
        ["Critical services", profile?.criticalServices ?? null, null],
        ["Dependencies", profile?.dependencies ?? null, null],
        [
          "Public-safety consequences",
          profile?.publicSafetyImpact ?? null,
          null,
        ],
        ...data.context.objectives
          .filter(
            (o) =>
              o.active &&
              (!options.scope || o.capabilityIds.some((id) => capIds.has(id))),
          )
          .map((o) => {
            const r = readiness(
              objectiveCapabilities(o, data.context!.threats),
              data.capabilities,
              data.methods.values,
            );
            return [
              link(
                o.title,
                `/objectives?search=${encodeURIComponent(o.title)}`,
              ),
              o.rationale,
              `${r.state}; minimum ${r.minimum ?? "unknown"}, mean ${n(r.mean) ?? "unknown"}`,
            ];
          }),
      ],
    );
  }
  add(
    "maturity",
    "Capability maturity and accountability",
    "Authoritative capability observations are shared across all mappings; initiative projections do not replace assessments.",
    [
      "Capability",
      "Current → target",
      "Owner / function",
      "Assessment date",
      "Planning rationale",
    ],
    caps.map((c) => [
      link(c.name, `/capabilities?topic=${c.id}`),
      `${c.currentLevel ?? "unknown"} → ${c.targetLevel ?? "unknown"}`,
      c.ownerPersonName ?? c.accountableFunctionName ?? "Unassigned",
      c.assessedAt,
      c.rationale,
    ]),
  );
  if (options.pack === "management")
    add(
      "kpis",
      "Operational performance indicators",
      "Original reference KPIs and local indicators; missing measurements remain unknown.",
      [
        "Capability / KPI",
        "Measured value",
        "Thresholds / direction",
        "Result",
        "Measured date",
      ],
      [
        ...caps,
        ...(data.legacyCapabilities ?? []).filter(
          (c) => !options.scope || c.pillarKeys.includes(options.scope),
        ),
      ].flatMap((c) =>
        c.indicators.map((k) => [
          link(`${c.name} · ${k.name}`, `/capabilities?topic=${c.id}`),
          k.value === null ? null : `${k.value} ${k.unit}`,
          `pass ${k.passThreshold}, fail ${k.failThreshold} (${k.direction} is better)`,
          indicatorStatus(k),
          k.measuredAt,
        ]),
      ),
    );
  if (data.alignment) {
    const alignment = data.alignment;
    const scoped = {
      ...alignment,
      requirements: options.scope
        ? alignment.requirements.filter((r) =>
            r.values.capabilityIds.some((id) => capIds.has(id)),
          )
        : alignment.requirements,
    };
    add(
      "alignment",
      "Framework Alignment summaries",
      "Applicable leaf requirements form the denominator. Unknown applicability and draft/unmapped requirements are separately disclosed. Pillar scope includes mapped requirements only; Enterprise shows all unmapped requirements.",
      [
        "Official framework/version",
        "Covered / applicable leaves",
        "Unknown applicability",
        "Unmapped applicable",
        "Implemented applicable",
      ],
      alignment.frameworks.map((f) => {
        const s = alignmentSummary(
          scoped,
          data.capabilities,
          data.methods,
          f.id,
          alignment.requirements,
        );
        return [
          link(`${f.name} ${f.version}`, `/compliance?framework=${f.id}`),
          `${s.covered} / ${s.applicable} (${s.coverage === null ? "unknown" : n(s.coverage) + "%"})`,
          s.unknown,
          s.unmapped,
          s.implemented,
        ];
      }),
    );
    if (options.pack === "management")
      add(
        "requirements",
        "Requirement observations and mappings",
        "Independent requirement maturity never overwrites shared capability maturity. Unreviewed mappings do not contribute coverage.",
        [
          "Requirement",
          "Applicability / implementation",
          "Current → target",
          "Mapped capabilities / review",
          "Deadline / notes",
        ],
        scoped.requirements
          .filter(
            (r) => !alignment.requirements.some((c) => c.parentId === r.id),
          )
          .map((r) => [
            link(
              `${r.identifier} · ${r.title}`,
              `/compliance?framework=${r.frameworkId}&search=${encodeURIComponent(r.identifier)}`,
            ),
            `${r.values.applicability} / ${r.values.implementation} · Owner: ${r.values.ownerGroup ?? alignment.people.find((p) => p.id === r.values.ownerId)?.label ?? "Unassigned"}`,
            `${r.values.currentLevel ?? "unknown"} → ${r.values.targetLevel ?? "unknown"}`,
            `${r.values.capabilityIds.map((id) => data.capabilities.find((c) => c.id === id)?.code ?? id).join(", ")} · ${r.values.reviewed ? "reviewed" : "draft"}`,
            `${r.values.applicableDeadline ?? r.sourceDeadline ?? "no source deadline"} · ${r.values.notes ?? ""}`,
          ]),
      );
  }
  const planning = data.planning;
  const responsibilities =
    planning?.rows.filter(
      (r) =>
        r.kind === "responsibility" &&
        r.values.active &&
        (!options.scope ||
          (r.values.capabilityIds as string[]).some((id) => capIds.has(id))),
    ) ?? [];
  if (planning) {
    add(
      "ownership",
      "Responsibilities and ownership",
      "Shared responsibilities are counted once across capability/framework mappings.",
      [
        "Responsibility",
        "Function / person",
        "Capability drivers",
        "Responsible positions",
        "Source",
      ],
      responsibilities.map((r) => [
        link(
          String(r.values.title),
          `/capabilities/planning?view=responsibility&search=${encodeURIComponent(String(r.values.title))}`,
        ),
        `${planning.options.functions.find((f) => f.id === r.values.functionId)?.label ?? "Unknown"} / ${planning.options.people.find((p) => p.id === r.values.ownerId)?.label ?? "Unassigned"}`,
        (r.values.capabilityIds as string[])
          .map(
            (id) =>
              planning.options.capabilities.find((c) => c.id === id)?.label ??
              id,
          )
          .join("; "),
        (r.values.positionIds as string[])
          .map(
            (id) =>
              planning.options.positions.find((p) => p.id === id)?.label ?? id,
          )
          .join("; "),
        String(r.values.source),
      ]),
    );
    const issues = planning.rows.filter(
      (r) =>
        r.kind === "issue" &&
        (!options.scope ||
          (r.values.capabilityIds as string[]).some((id) => capIds.has(id))),
    );
    add(
      "deficiencies",
      "Unresolved capability deficiencies",
      "Specific capability gaps and the objectives or initiatives addressing them; unrelated enterprise risk/audit records are excluded.",
      [
        "Deficiency",
        "Capability",
        "Addressed by",
        "State / due date",
        "Owner",
        "Planning consequence",
        "Source",
      ],
      issues
        .filter((r) => !["resolved"].includes(String(r.values.status)))
        .map((r) => [
          link(
            String(r.values.title),
            `/capabilities/planning?view=issue&search=${encodeURIComponent(String(r.values.title))}`,
          ),
          (r.values.capabilityIds as string[])
            .map(
              (id) =>
                planning.options.capabilities.find((c) => c.id === id)?.label ??
                id,
            )
            .join("; ") || null,
          [
            ...((r.values.objectiveIds as string[] | undefined) ?? []).map(
              (id) =>
                planning.options.objectives.find((o) => o.id === id)?.label,
            ),
            ...((r.values.initiativeIds as string[] | undefined) ?? []).map(
              (id) =>
                planning.rows.find((v) => v.id === id)?.values.title as
                  string | undefined,
            ),
          ]
            .filter(Boolean)
            .join("; ") || "Not yet addressed",
          `${r.values.status} · ${r.values.dueDate ?? "undated"}${r.values.dueDate && String(r.values.dueDate) < data.capturedAt.slice(0, 10) && r.values.status !== "deferred" ? " · overdue" : ""}`,
          planning.options.people.find((p) => p.id === r.values.ownerId)
            ?.label ?? "Unassigned",
          String(r.values.consequence),
          String(r.values.source),
        ]),
    );
    add(
      "technology",
      "Technology portfolio and investment alternatives",
      "Separate missing technology from utilization, staffing and process deficiencies. Costs are reconciled through unique financial identities below.",
      [
        "Technology",
        "State / deficiency",
        "Coverage / utilization",
        "Alternatives",
        "Source",
      ],
      planning.rows
        .filter(
          (r) =>
            r.kind === "technology" &&
            (!options.scope ||
              (r.values.capabilityIds as string[]).some((id) =>
                capIds.has(id),
              )),
        )
        .map((r) => [
          link(
            String(r.values.title),
            `/technology?search=${encodeURIComponent(String(r.values.title))}`,
          ),
          `${r.values.state} / ${r.values.deficiencyType}`,
          `${r.values.coveragePercent ?? "unknown"}% / ${r.values.utilizationPercent ?? "unknown"}%`,
          String(r.values.alternatives),
          String(r.values.source),
        ]),
    );
  }
  if (data.capacity && data.workforce) {
    const capacity = data.capacity,
      workforce = data.workforce;
    const ids = responsibilities.map((r) => r.id);
    const r = capacityReport(capacity, workforce, options.year, ids);
    add(
      "capacity",
      "Workforce capacity and position justification",
      "Unique workload, entered productive hours and dated allocations; vacancies have no actual capacity. Coverage requirements remain separate from workload FTE.",
      ["Measure", "Value / input completeness"],
      [
        ["Known demand hours", n(r.knownHours)],
        ["Known productive capacity hours", n(r.knownCapacity)],
        ["Workload FTE", n(r.requiredFte)],
        ["Actual allocated FTE-years", n(r.availableFte)],
        ["Paid hours", n(r.paidHours)],
        ["Demand shortfall hours", n(r.shortfall)],
        [
          "Incomplete activities / capacity assignments",
          `${r.missingDemand.length} / ${r.missingCapacity.length}`,
        ],
        ["Run demand / capacity", `${n(r.runDemand)} / ${n(r.runCapacity)}`],
        [
          "Change demand / capacity",
          `${n(r.changeDemand)} / ${n(r.changeCapacity)}`,
        ],
      ],
    );
    add(
      "coverage",
      "Coverage, continuity, expertise and separation constraints",
      "These constraints are not summed into required workload FTE. Status at selected year-end, using current observed skills.",
      ["Constraint", "Planning status", "Alternatives", "Deferral consequence"],
      capacity.rows
        .filter(
          (c) =>
            c.kind === "constraint" &&
            c.values.active &&
            ids.includes(String(c.values.responsibilityId)),
        )
        .map((c) => {
          const s = constraintStatus(
            c.values as Constraint,
            capacity,
            workforce,
            `${options.year}-12-31`,
          );
          return [
            link(String(c.values.title), "/workforce/planning?view=coverage"),
            `${s.status}; ${s.people} filled positions / ${n(s.fte)} FTE`,
            String(c.values.alternatives),
            String(c.values.consequence),
          ];
        }),
    );
    add(
      "positions",
      "Proposed positions",
      "Service-level shortfalls are not additive across overlapping proposals. Missing justification/cost is disclosed rather than invented.",
      [
        "Proposed position",
        "Business justification",
        "Unique workload / shortfall",
        "Cost / implementation",
        "Alternatives and consequences",
      ],
      workforce.positions
        .filter(
          (p) =>
            p.status === "proposed" &&
            (!options.scope ||
              workforce.pillars.some(
                (k) => k.id === p.pillarId && k.key === options.scope,
              )),
        )
        .map((p) => {
          const linked = responsibilities.filter(
            (r) =>
              (r.values.positionIds as string[]).includes(p.id) ||
              capacity.rows.some(
                (a) =>
                  a.kind === "assignment" &&
                  a.values.positionId === p.id &&
                  a.values.responsibilityId === r.id,
              ),
          );
          const result = capacityReport(
            capacity,
            workforce,
            options.year,
            linked.map((r) => r.id),
          );
          const constraints = capacity.rows.filter(
            (c) =>
              c.kind === "constraint" &&
              c.values.active &&
              linked.some((l) => l.id === c.values.responsibilityId),
          );
          return [
            link(p.title, "/workforce/planning?view=justifications"),
            p.justification,
            `${n(result.knownHours)} hours / ${n(result.shortfall) ?? "incomplete"} shortfall; workload FTE ${n(result.requiredFte) ?? "unknown"}`,
            `${p.annualCost === null ? "unknown" : p.annualCost} ${p.currency} / ${p.startYear ?? "unscheduled"}`,
            constraints
              .map((c) => `${c.values.alternatives}; ${c.values.consequence}`)
              .join(" | ") || "Not supplied",
          ];
        }),
    );
    if (options.pack === "management")
      add(
        "workload",
        "Reproducible workload inputs",
        "(volume × frequency × hours/unit + fixed + project) × growth − distinct outsourced − distinct automated hours. Unknowns are not zero.",
        [
          "Unique activity",
          "Formula inputs",
          "Demand / FTE",
          "Source / effective date",
        ],
        r.activities.map((a) => {
          const d = activityDemand(a.values as Activity);
          return [
            link(
              `${a.values.workKey} · ${a.values.title}`,
              `/workforce/planning?year=${options.year}&search=${encodeURIComponent(String(a.values.title))}`,
            ),
            `${a.values.volume ?? "?"} × ${a.values.frequency ?? "?"} × ${a.values.hoursPerUnit ?? "?"}; fixed ${a.values.fixedHours ?? "?"}, project ${a.values.projectHours ?? "?"}, growth ${a.values.growth ?? "?"}, outsourced ${a.values.outsourcedHours ?? "?"}, automated ${a.values.automatedHours ?? "?"}, hours/FTE ${a.values.productiveHoursPerFte ?? "?"}`,
            `${n(d.hours) ?? "unknown"} hours / ${n(d.fte) ?? "unknown"} FTE`,
            `${a.values.source} / ${a.values.effectiveDate}`,
          ];
        }),
      );
  }
  const selected = data.finance?.rows.find(
    (r) => r.kind === "scenario" && r.id === options.scenarioId,
  );
  let financial: ReturnType<typeof scenarioReport> | null = null;
  if (
    selected &&
    data.finance &&
    planning &&
    data.workforce &&
    data.alignment
  ) {
    financial = scenarioReport(
      data.finance,
      planning,
      data.workforce,
      data.capabilities,
      data.alignment,
      selected,
    );
    add(
      "finances",
      "Five-year funding and strategic plan — Enterprise costs",
      "Financial totals cover the Enterprise. Shared costs are not arbitrarily prorated to a pillar. Exact Decimal arithmetic, monthly proration, line-year cent rounding; incomplete subtotals are identified. Cost scope and evidence: " +
        financial.scenario.source,
      [
        "Year / detail",
        "Baseline",
        "Incremental / savings",
        "Known total / currency",
        "Budget / missing inputs",
      ],
      financial.annual.map((a) => [
        `${a.year} / ${a.detail}`,
        a.baseline,
        a.incremental,
        `${a.total} ${financial!.scenario.currency}`,
        `${a.budget ?? "unknown"}; ${a.missing.length} incomplete lines${a.overBudget ? "; exceeded" : ""}`,
      ]),
    );
    add(
      "constraints",
      "Unfunded, infeasible and incomplete plan requirements",
      "Dependencies, mandatory deadlines, deferrals and unknown costs remain explicit; no silent optimization.",
      ["Constraint", "Consequence"],
      financial.constraints.map((c) => [c.type, c.message]),
    );
    if (options.pack === "management")
      add(
        "cost-lines",
        "Financial cost identity reconciliation — Enterprise",
        "Each identity appears once per year. Shared positions/tools must not also be claimed inside another initiative's lump-sum estimate.",
        [
          "Year",
          "Cost identity / source",
          "Baseline",
          "Scenario total",
          "Currency",
        ],
        financial.annual.flatMap((a) =>
          a.details.map((d) => [
            a.year,
            link(
              `${d.title} · ${d.identity}`,
              `/roadmap/plan?scenario=${selected.id}&view=costs`,
            ),
            d.baseline,
            d.total,
            d.currency,
          ]),
        ),
      );
    add(
      "projected-gaps",
      "Remaining capability deficiencies at five-year horizon",
      "Unknown actual maturity is not projected as zero. Requirement-specific observations are separate from capability projections.",
      ["Capability", "Actual", "Projected → target"],
      financial.remainingDeficiencies
        .filter((g) => capIds.has(g.id))
        .map((g) => [
          link(g.name, `/capabilities?topic=${g.id}`),
          g.actual,
          `${g.projected ?? "unknown"} → ${g.target ?? "unknown"}`,
        ]),
    );
  }
  const improvementPlan = planning
    ? buildImprovementPlan(
        planning,
        data.workforce,
        data.methods,
        data.capturedAt.slice(0, 10),
      )
    : null;
  if (planning && improvementPlan) {
    const initiatives = planning.rows.filter(
      (r) =>
        r.kind === "initiative" &&
        (!options.scope ||
          (r.values.capabilityIds as string[]).some((id) => capIds.has(id))),
    );
    const technologies = planning.rows
      .filter((r) => r.kind === "technology")
      .map(technologyFromRow);
    const included = (id: string) =>
      financial?.members.some((m) => m.initiativeId === id && m.included) ??
      data.finance?.rows.some(
        (r) =>
          r.kind === "item" &&
          r.values.scenarioId === selected?.id &&
          r.values.initiativeId === id &&
          r.values.included,
      ) ??
      false;
    const team = (id: string | null) =>
      planning.options.teams?.find((t) => t.id === id)?.label ?? "Unassigned";
    add(
      "initiatives",
      "Improvements and operational progress",
      "All scoped improvements, including work outside the selected funding scenario. Desired, capacity-based forecast and committed timing are separate; completion never changes assessed maturity. " +
        (!data.workforce?.teams
          ? "Historical team capacity inputs were not captured; capacity remains unknown."
          : ""),
      [
        "Improvement",
        "Accountability",
        "Scenario / approval / execution",
        "Desired / forecast / committed",
        "Labor / readiness",
        "Technology / other costs",
        "Outcomes / deferral",
      ],
      initiatives.map((r) => {
        const imp = improvementFromRow(r);
        const labor = improvementLabor(imp);
        const f = improvementPlan.forecasts[r.id];
        const ready = improvementPlan.readiness[r.id];
        const costs = investment([imp], technologies);
        const forecast = f
          ? (f.endQ != null ? quarterLabel(f.endQ) : forecastLabels[f.state]) +
            (f.reasons.length ? "; " + f.reasons.join("; ") : "")
          : "Unavailable";
        return [
          link(imp.title, "/roadmap?search=" + encodeURIComponent(imp.title)),
          planningAccountability(r.values, planning.options.people) ??
            "Unassigned",
          (selected
            ? (included(r.id) ? "Included in " : "Outside ") +
              String(selected.values.title)
            : "No funding scenario selected") +
            "; " +
            imp.status +
            "; " +
            String(r.values.investmentState),
          "Desired: " +
            (imp.targetPeriod ?? "Not entered") +
            "\nForecast: " +
            forecast +
            "\nCommitted: " +
            (imp.startDate ?? "Not entered") +
            " → " +
            (imp.endDate ?? "Not entered"),
          (labor.totalHours == null
            ? "Unknown hours"
            : labor.totalHours + " h") +
            "\n" +
            labor.lines
              .map(
                (l) =>
                  team(l.teamId) +
                  " · " +
                  (l.role || "Whole team") +
                  ": " +
                  l.hours +
                  " h",
              )
              .join("; ") +
            "\n" +
            readinessLabels[ready.level] +
            (ready.missing.length
              ? "; missing " + ready.missing.join(", ")
              : ""),
          "One-time: " +
            formatAmount(costs.oneTime, (v) => String(v)) +
            "; annual: " +
            formatAmount(costs.annual, (v) => String(v)) +
            " " +
            String(r.values.currency ?? data.methods.values.currency) +
            "\n" +
            imp.technologyIds
              .map(
                (id) =>
                  technologies.find((t) => t.id === id)?.title ??
                  "Unknown technology",
              )
              .join("; ") +
            ". Shared technology costs are counted once in totals.",
          String(r.values.outcomes ?? "") +
            "\n" +
            String(r.values.deferral ?? ""),
        ];
      }),
    );
    if (options.pack === "management") {
      const linkedIds = new Set(
        initiatives.flatMap((r) => improvementFromRow(r).technologyIds),
      );
      add(
        "improvement-technology",
        "Improvement technology cost reconciliation",
        "One row per linked technology, even when shared across improvements. Selected product options replace estimates; these are planning requirements, not scenario commitments.",
        ["Technology", "Selected product", "One-time", "Annual", "Currency"],
        technologies
          .filter((t) => linkedIds.has(t.id))
          .map((t) => {
            const c = technologyCost(t);
            const row = planning.rows.find((r) => r.id === t.id)!;
            return [
              t.title,
              String(row.values.selectedOption ?? "Estimate"),
              c.oneTime,
              c.annual,
              String(row.values.currency ?? data.methods.values.currency),
            ];
          }),
      );
      add(
        "improvement-team-demand",
        "Improvement team demand and capacity",
        "Enterprise team totals, counted once across capability mappings. Missing capacity remains unknown; BAU and recurring completed work reduce available hours.",
        [
          "Team",
          "Fiscal year",
          "Demand hours",
          "Available hours",
          "Shortfall hours",
          "Additional FTE",
        ],
        improvementPlan.teams.flatMap((t) =>
          t.years.map((y) => [
            t.name,
            y.fy,
            n(y.demand),
            n(y.available),
            n(y.shortfall),
            n(y.fteNeeded),
          ]),
        ),
      );
    }
  }
  add(
    "assumptions",
    "Assumptions and source provenance",
    "Captured definitions and provisional inputs; framework observations are not certification. NICE describes work, not headcount benchmarks.",
    ["Assumption", "Value / provenance"],
    [
      ["Method version", data.methods.id],
      ["Provisional", data.methods.provisional ? "Yes" : "No"],
      ["Effective date", data.methods.effectiveDate],
      ["Basis", data.methods.basis],
      ...data.methods.values.levels.map((l) => [
        `Maturity ${l.level}`,
        `${l.name}: ${l.definition}`,
      ]),
      [
        "Review cadence",
        `${data.methods.values.reviewDueMonths}/${data.methods.values.reviewOverdueMonths} months`,
      ],
      [
        "Readiness / coverage",
        `${data.methods.values.readinessDefended}/${data.methods.values.readinessPartial}; coverage ${data.methods.values.coverageThreshold}`,
      ],
      ...(financial
        ? [
            ["Scenario method version", financial.methods.id],
            ["Scenario method basis", financial.methods.basis],
          ]
        : []),
      ...(data.alignment?.frameworks.map((f) => [
        f.name + " " + f.version,
        f.sourceUrl ?? "Source missing",
      ]) ?? []),
    ],
  );
  return {
    sections,
    summary,
    financial,
    improvementPlan,
    completeModules: {
      context: !!data.context,
      planning: !!planning,
      alignment: !!data.alignment,
      capacity: !!data.capacity,
      finance: !!data.finance,
    },
  };
}
