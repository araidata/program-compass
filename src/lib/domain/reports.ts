import { strategicInvestment } from "./strategic-investment";
import { capturedCapacityResult } from "./captured-capacity";
import { readScenarioAssumptions } from "./scenario-assumptions";
import { humanize } from "../presentation/labels";
import { buildImprovementPlan } from "./improvement-plan";
import { planningAccountability } from "./planning";
import {
  forecastLabels,
  quarterLabel,
  improvementFromRow,
  technologyFromRow,
  technologyCost,
  investment,
  formatAmount,
  readinessLabels,
} from "./improvements";
import type { SnapshotDataset } from "../server/snapshots";
import { summarize, indicatorStatus, gap } from "./capabilities";
import {
  objectiveDelivery,
  objectiveInScope,
  initiativeInScope,
  initiativeLaborInScope,
  planningRowInScope,
  resourceInScope,
  capacityDataInScope,
  initiativeResources,
  objectiveStatuses,
} from "./context";
import { capacityReport, constraintStatus, type Constraint } from "./capacity";
import { scenarioReport } from "./finance";
export type ReportCell =
  | string
  | number
  | null
  | { label: string; href: string; initiativeId?: string; scenarioId?: string };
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
    showCompensation?: boolean;
  },
) {
  const selectedBoundary = options.scenarioId
    ? (readScenarioAssumptions(
        data.finance?.rows.find(
          (r) => r.kind === "scenario" && r.id === options.scenarioId,
        )?.values.assumptions,
      ).planningBoundary ?? { kind: "enterprise" as const })
    : undefined;
  // Historical projections remain in captures; active reports use manual assessments.
  const maturity = undefined as
    import("./maturity-projection").MaturityProjection | undefined;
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
  const summary = summarize(caps, new Date(data.capturedAt));
  add(
    "summary",
    "Leadership summary",
    "Domain totals use saved Domain membership. Unknown observations are excluded from means and disclosed separately.",
    ["Measure", "Value"],
    [
      ["Applicable domains", summary.applicable],
      ["Total domains", summary.total],
      ["Assessed domains", summary.assessed],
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
    "Domain planning decisions",
    "Independent strategic judgments; coverage, risk and priority do not calculate maturity. No automatic staffing or financial commitments.",
    ["Domain", "Gap", "Coverage", "Risk / priority", "Decision / rationale"],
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
      ["Driver", "Planning decision / consequence", "Objective delivery"],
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
              o.active && objectiveInScope(o, data.planning, options.scope),
          )
          .map((o) => {
            const r = objectiveDelivery(
              o,
              data.planning ?? null,
              data.capturedAt.slice(0, 10),
              data.methods.values.fiscalStartMonth,
              options.scenarioId
                ? data.scenarioSchedules?.[options.scenarioId]?.improvements
                : undefined,
              options.scope,
            );
            return [
              link(
                o.title,
                `/objectives?search=${encodeURIComponent(o.title)}`,
              ),
              o.rationale,
              `${objectiveStatuses[o.lifecycleStatus ?? "not-started"]}; ${r.health}; ${r.total ? `${r.completed}/${r.total} direct initiatives complete` : "no delivery basis"}`,
            ];
          }),
      ],
    );
  }
  add(
    "maturity",
    "Domain maturity and initiative contributions",
    "Manual domain assessments and targets; initiative completion never changes an assessment.",
    [
      "Domain",
      "Current → target",
      "Contributing positions through initiatives",
      "Assessment date",
      "Planning rationale",
    ],
    caps.map((c) => [
      link(c.name, `/capabilities?topic=${c.id}`),
      `${c.currentLevel ?? "unknown"} → ${c.targetLevel ?? "unknown"}`,
      initiativeResources(
        (data.planning?.rows ?? []).filter(
          (r) =>
            r.kind === "initiative" &&
            (r.values.capabilityIds as string[]).includes(c.id),
        ),
        data.planning?.options.positions,
      )
        .positionIds.map(
          (id) =>
            data.planning?.options.positions.find((p) => p.id === id)?.label ??
            id,
        )
        .join("; ") || "No initiative positions specified",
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
        "Domain / KPI",
        "Measured value",
        "Thresholds / direction",
        "Result",
        "Measured date",
      ],
      caps.flatMap((c) =>
        c.indicators.map((k) => [
          link(`${c.name} · ${k.name}`, `/capabilities?topic=${c.id}`),
          k.value === null ? null : `${k.value} ${k.unit}`,
          `pass ${k.passThreshold}, fail ${k.failThreshold} (${k.direction} is better)`,
          indicatorStatus(k),
          k.measuredAt,
        ]),
      ),
    );
  const planning = data.planning;
  const responsibilities =
    planning?.rows.filter(
      (r) =>
        r.kind === "responsibility" &&
        r.values.active &&
        planningRowInScope(r, planning, options.scope, capIds),
    ) ?? [];
  if (planning) {
    add(
      "ownership",
      "Responsibilities and ownership",
      "Shared responsibilities are counted once across domain links.",
      [
        "Responsibility",
        "Team / position",
        "Domain drivers",
        "Responsible positions",
        "Source",
      ],
      responsibilities.map((r) => [
        link(
          String(r.values.title),
          `/capabilities/planning?view=responsibility&search=${encodeURIComponent(String(r.values.title))}`,
        ),
        `${planning.options.functions.find((f) => f.id === r.values.functionId)?.label ?? "Unknown"} / ${planning.options.positions.find((p) => p.id === r.values.ownerId)?.label ?? "Unassigned"}`,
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
        planningRowInScope(r, planning, options.scope, capIds),
    );
    add(
      "deficiencies",
      "Unresolved domain deficiencies",
      "Specific domain gaps and the objectives or initiatives addressing them; unrelated enterprise risk/audit records are excluded.",
      [
        "Deficiency",
        "Domain",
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
          planning.options.positions.find((p) => p.id === r.values.ownerId)
            ?.label ?? "Unassigned",
          String(r.values.consequence),
          String(r.values.source),
        ]),
    );
    add(
      "technology",
      "Technology portfolio and investment alternatives",
      "Includes technology with a saved owning team, funding team, owner position or Domain in scope. Costs reconcile by financial identity.",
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
            planningRowInScope(r, planning, options.scope, capIds),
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
  let workload: ReturnType<typeof capacityReport> | null = null;
  if (data.historical && data.capacity && data.workforce) {
    const capacity = capacityDataInScope(
        data.capacity,
        planning,
        options.scope,
        planning?.rows.filter(
          (r) => r.kind === "responsibility" && r.values.active,
        ) ?? [],
      ),
      workforce = data.workforce;
    const ids = responsibilities.map((r) => r.id);
    const captured = data.historical
      ? capturedCapacityResult(
          data,
          options.year,
          options.scope,
          "report",
          options.scenarioId,
        )
      : null;
    const r = data.historical
      ? (captured?.report ?? null)
      : capacityReport(
          capacity,
          workforce,
          options.year,
          undefined,
          selectedBoundary,
        );
    workload = r;
    add(
      "capacity",
      "Workforce capacity and position justification",
      "Workload follows the responsibility’s owning team. Productive supply uses dated allocations within the planning boundary and selected organization; vacancies have no actual capacity. Coverage requirements remain separate from workload FTE.",
      ["Measure", "Value / input completeness"],
      r
        ? [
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
            [
              "Run demand / capacity",
              `${n(r.runDemand)} / ${n(r.runCapacity)}`,
            ],
            [
              "Change demand / capacity",
              `${n(r.changeDemand)} / ${n(r.changeCapacity)}`,
            ],
          ]
        : [["Historical calculation", "Not captured for this selection"]],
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
          const s = data.historical
            ? captured?.coverage[c.id]
            : constraintStatus(
                c.values as Constraint,
                data.capacity!,
                workforce,
                `${options.year}-12-31`,
                selectedBoundary,
              );
          return [
            link(String(c.values.title), "/workforce/planning?view=coverage"),
            s
              ? `${s.status}; ${s.people} filled positions / ${n(s.fte)} FTE`
              : "Not captured for this selection",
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
          const result = data.historical
            ? null
            : capacityReport(
                capacity,
                workforce,
                options.year,
                linked.map((r) => r.id),
                selectedBoundary,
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
            result
              ? `${n(result.knownHours)} hours / ${n(result.shortfall) ?? "incomplete"} shortfall; workload FTE ${n(result.requiredFte) ?? "unknown"}`
              : "Not captured for this position",
            `${options.showCompensation ? `${p.annualCost === null ? "unknown" : p.annualCost} ${p.currency}` : "Compensation hidden"} / ${p.startYear ?? "unscheduled"}`,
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
        capacity.rows
          .filter(
            (a) =>
              a.kind === "activity" &&
              a.values.active &&
              a.values.year === options.year,
          )
          .map((a) => {
            const d = r?.demands.find((v) => v.id === a.id);
            return [
              link(
                `${a.values.workKey} · ${a.values.title}`,
                `/workforce/planning?year=${options.year}&search=${encodeURIComponent(String(a.values.title))}`,
              ),
              `${a.values.volume ?? "?"} × ${a.values.frequency ?? "?"} × ${a.values.hoursPerUnit ?? "?"}; fixed ${a.values.fixedHours ?? "?"}, project ${a.values.projectHours ?? "?"}, growth ${a.values.growth ?? "?"}, outsourced ${a.values.outsourcedHours ?? "?"}, automated ${a.values.automatedHours ?? "?"}, hours/FTE ${a.values.productiveHoursPerFte ?? "?"}`,
              d
                ? `${n(d.hours) ?? "unknown"} hours / ${n(d.fte) ?? "unknown"} FTE`
                : "Not captured for this selection",
              `${a.values.source} / ${a.values.effectiveDate}`,
            ];
          }),
      );
  }
  if (!data.historical && data.workforce) {
    add(
      "positions",
      "Proposed positions",
      "Team delivery and sustaining requirements are reported by Capacity Plan. Shared shortfalls are not additive across proposals.",
      [
        "Position",
        "Justification",
        "FTE",
        "Fully Burdened Employee Cost",
        "Target year",
      ],
      data.workforce.positions
        .filter(
          (p) =>
            ["proposed", "conditional"].includes(p.status) &&
            (!options.scope ||
              data.workforce!.pillars.some(
                (k) => k.id === p.pillarId && k.key === options.scope,
              )),
        )
        .map((p) => [
          link(p.title, "/workforce?view=positions"),
          p.justification ?? "Not supplied",
          p.fte,
          options.showCompensation
            ? `${p.annualCost ?? "Unknown"} ${p.currency}`
            : "Compensation hidden",
          p.startYear ?? "Unscheduled",
        ]),
    );
  }
  const selected = data.finance?.rows.find(
    (r) => r.kind === "scenario" && r.id === options.scenarioId,
  );
  let financial: ReturnType<typeof scenarioReport> | null = null;
  if (selected && data.finance && planning && data.workforce) {
    financial =
      data.scenarioResults?.[selected.id] ??
      (data.historical
        ? null
        : scenarioReport(
            data.finance,
            planning,
            data.workforce,
            data.capabilities,
            selected,
          ));
  }
  if (financial && selected) {
    const investment = strategicInvestment(financial, planning);
    add(
      "strategic-investment",
      "Strategic Investment",
      "New purchased expenditure excludes all employee costs, internal effort, existing renewals and baseline operations. Totals use saved fiscal dates and monthly proration. Workforce requirements and Strategic Delivery remain separate.",
      [
        "Fiscal year / measure",
        "One-time investment",
        "Recurring investment",
        "Annual / three-year investment",
      ],
      [
        ...investment.annual.map((a) => [
          a.year,
          a.oneTime,
          a.recurring,
          a.total,
        ]),
        [
          "Total three-year investment",
          investment.oneTimeTotal,
          investment.recurringTotal,
          investment.threeYearTotal,
        ],
        [
          "Annual recurring financial commitment at plan completion (year three)",
          null,
          investment.annualRecurringCommitment,
          null,
        ],
      ],
    );
    add(
      "finances",
      "Operating ledger - workforce and baseline included",
      "These operating totals are not Strategic Investment. They cover the full selected scenario ledger. Personnel follows its saved planning boundary. Shared costs remain unprorated. Exact Decimal arithmetic, monthly proration, line-year cent rounding; incomplete subtotals are identified. Cost scope and evidence: " +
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
        a.baselineComplete === false ? null : a.incremental,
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
        "Operating ledger identity reconciliation",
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
              `/roadmap/plan?scenario=${selected.id}&view=summary`,
            ),
            d.baseline,
            !options.showCompensation &&
            (d.identity.startsWith("position:") ||
              financial?.lines.some(
                (l) => l.identity === d.identity && l.positionId,
              ))
              ? "Hidden"
              : d.total,
            d.currency,
          ]),
        ),
      );
  }
  const improvementPlan =
    data.improvementPlan ??
    (planning && !data.historical
      ? buildImprovementPlan(
          planning,
          data.workforce,
          data.methods,
          data.capturedAt.slice(0, 10),
        )
      : null);
  if (planning) {
    const initiatives = planning.rows.filter(
      (r) =>
        r.kind === "initiative" &&
        initiativeInScope(r, planning, options.scope),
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
      planning.options.teams?.find((t) => t.id === id)?.label ??
      planning.options.pillars?.find((p) => `pillar:${p.id}` === id)?.label ??
      "Unassigned";
    add(
      "initiatives",
      "Initiatives and operational progress",
      "Initiatives appear for their responsible team and participating resources. Labor shows only the selected organization’s allocations. Desired, capacity-based forecast and committed timing are separate; completion never changes assessed maturity. " +
        (!data.workforce?.teams
          ? "Historical team capacity inputs were not captured; capacity remains unknown."
          : ""),
      [
        "Initiative",
        "Accountability",
        "Scenario / approval / execution",
        "Desired / forecast / committed",
        "Labor / readiness",
        "Technology / other costs",
        "Outcomes / deferral",
      ],
      initiatives.map((r) => {
        const imp = improvementFromRow(r);
        const labor = initiativeLaborInScope(r, planning, options.scope);
        const f = improvementPlan?.forecasts[r.id];
        const ready = improvementPlan?.readiness[r.id];
        const costs = investment([imp], technologies);
        const forecast = f
          ? (f.endQ != null ? quarterLabel(f.endQ) : forecastLabels[f.state]) +
            (f.reasons.length ? "; " + f.reasons.join("; ") : "")
          : "Unavailable";
        return [
          {
            label: imp.title,
            href: "/roadmap?search=" + encodeURIComponent(imp.title),
            initiativeId: r.id,
            scenarioId: options.scenarioId ?? undefined,
          },
          [
            planning.options.teams?.find((t) => t.id === r.values.teamId)
              ?.label,
            planningAccountability(r.values, planning.options.positions),
          ]
            .filter(Boolean)
            .join(" · ") || "Unassigned",
          (selected
            ? (included(r.id) ? "Included in " : "Outside ") +
              String(selected.values.title)
            : "No funding scenario selected") +
            "; " +
            humanize(imp.status) +
            "; " +
            humanize(r.values.investmentState),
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
            (labor.monthlyHours === null
              ? " · Ongoing hours unknown"
              : ` · ${labor.monthlyHours} h/month`) +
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
            (ready ? readinessLabels[ready.level] : "Readiness not captured") +
            (ready?.missing.length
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
        "Initiative technology cost reconciliation",
        "One row per linked technology, even when shared across initiatives. Selected product options replace estimates; these are planning requirements, not scenario commitments.",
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
        "Initiative team demand and capacity",
        "Team demand follows saved allocations within the selected organization. Supply uses the configured planning boundary. Missing capacity remains unknown; BAU and recurring completed work reduce available hours.",
        [
          "Team",
          "Fiscal year",
          "Demand hours",
          "Available hours",
          "Shortfall hours",
          "Additional FTE",
        ],
        (improvementPlan?.teams ?? [])
          .filter((t) => resourceInScope(t.id, planning, options.scope))
          .flatMap((t) =>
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
  if (
    data.historical &&
    ((selected && !financial) || (planning && !improvementPlan))
  ) {
    add(
      "historical-results",
      "Historical results",
      "Only recorded calculation results are available for this capture.",
      ["Result", "Availability"],
      [
        ...(selected && !financial
          ? [["Scenario financial ledger", "Not captured"]]
          : []),
        ...(planning && !improvementPlan
          ? [["Initiative forecasts and team capacity", "Not captured"]]
          : []),
      ],
    );
  }
  add(
    "assumptions",
    "Assumptions and source provenance",
    "Captured definitions and provisional inputs; NICE describes work, not headcount benchmarks.",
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
        "Readiness thresholds",
        `${data.methods.values.readinessDefended}/${data.methods.values.readinessPartial}`,
      ],
      ...(financial
        ? [
            ["Scenario method version", financial.methods.id],
            ["Scenario method basis", financial.methods.basis],
          ]
        : []),
    ],
  );
  return {
    maturity,
    sections,
    summary,
    financial,
    workload,
    improvementPlan,
    completeModules: {
      context: !!data.context,
      planning: !!planning,
      capacity: !!data.capacity,
      finance: !!data.finance,
    },
  };
}
