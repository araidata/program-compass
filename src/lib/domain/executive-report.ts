import { laborUnitLabel } from "./labor";
import type { SnapshotDataset } from "../server/snapshots";
import { mean } from "./capabilities";
import { Prisma } from "../../generated/prisma/browser";
import { readScenarioAssumptions } from "./scenario-assumptions";
import { buildPresentation, formatMoney } from "./report-presentation";
import { objectiveDelivery, objectiveStatuses } from "./context";
import {
  improvementFromRow,
  improvementLabor,
  parsePeriod,
  technologyCost,
  technologyFromRow,
} from "./improvements";
import type { ReportSection, ReportCell } from "./reports";
import { sumMoney } from "./scenario-workspace";

export const strategicPresets = {
  summary: "Executive Program Summary",
  three: "Three-Year Strategic Plan",
  five: "Five-Year Strategic Plan",
  staffing: "Staffing and Resource Justification",
  investment: "Technology Investment and Funding Justification",
  comparison: "Scenario Comparison Report",
} as const;
export type StrategicPreset = keyof typeof strategicPresets;
export type ExecutiveOptions = {
  scope: string | null;
  scenarioId: string | null;
  horizon: number;
  year: number;
  showCompensation?: boolean;
};
const ids = (v: unknown): string[] => (Array.isArray(v) ? v : []);
const recordLink = (title: string, route: string): ReportCell => ({
  label: title,
  href: `${route}?search=${encodeURIComponent(title.split("\n")[0])}`,
});
const round = (n: number) => Math.round(n * 10) / 10;

/** Read-only presentation of the captured ledger, allocator and absolute projection.
 * No scheduling, financial reconciliation or historical input reconstruction here.
 */
export function executiveReport(
  data: SnapshotDataset,
  options: ExecutiveOptions,
) {
  const model = buildPresentation(data, { ...options, pack: "management" });
  const financial = model.report.financial;
  if (financial)
    options = {
      ...options,
      horizon: Math.min(options.horizon, financial.annual.length),
    };
  const assumption = financial
    ? readScenarioAssumptions(financial.scenario.assumptions)
    : null;
  const assumptionSummary =
    financial && assumption
      ? `${financial.scenario.source || "No scenario rationale supplied"}. Annual Budget coverage: approved, then submitted, then source estimate; productive hours/FTE: ${assumption.scheduling.productiveHours ?? "position / configured default"}; recurring workload multiplier: ${assumption.scheduling.operationalMultiplier}; ${Object.keys(assumption.scheduling.positionHours).length} position-hour overrides; ${Object.keys(assumption.scheduling.improvements).length} improvement timing/effort/priority overrides. Dated hires and acquisitions, annual limits and constraints below remain scenario assumptions.`
      : "No scenario selected";
  const moneyDisplay = (amount: string | null) =>
    formatMoney(amount, model.currency);
  const schedule = options.scenarioId
    ? data.scenarioSchedules?.[options.scenarioId]
    : undefined;
  const projection = model.report.maturity;
  const capIds = new Set(
    data.capabilities
      .filter((c) => !options.scope || c.pillarKeys.includes(options.scope))
      .map((c) => c.id),
  );
  const capabilities =
    projection?.capabilities.filter((c) => capIds.has(c.id)) ?? [];
  const annual = financial?.annual.slice(0, options.horizon) ?? [];
  const end =
    annual.at(-1)?.end ??
    parsePeriod(
      `FY${options.year + options.horizon - 1}`,
      data.methods.values.fiscalStartMonth,
    )!.end;
  const rows = data.planning?.rows ?? [];
  const scoped = rows.filter(
    (r) =>
      !options.scope ||
      ids(r.values.capabilityIds).some((id) => capIds.has(id)),
  );
  // A selected scenario uses its calculated schedule; otherwise the enterprise plan
  // (commitment, else forecast) supplies completion dates, as for planned maturity.
  type Work = {
    end: string | null;
    feasible: boolean;
    constraints: { type: string }[];
  };
  const workById = new Map<string, Work>(
    schedule
      ? schedule.improvements.map((i) => [i.id, i])
      : (data.plannedDates ?? []).map((d) => [
          d.id,
          {
            end: d.end,
            feasible: d.end !== null,
            constraints: d.end ? [] : [{ type: "No end date or forecast" }],
          },
        ]),
  );
  const scheduledById = new Map(schedule?.improvements.map((i) => [i.id, i]));
  const dateBasis = schedule
    ? "scenario"
    : data.plannedDates
      ? "enterprise"
      : null;
  const sections: ReportSection[] = [];
  const add = (
    id: string,
    title: string,
    note: string,
    columns: string[],
    values: ReportCell[][],
  ) => sections.push({ id, title, note, columns, rows: values });
  const knownTotal = annual.length
    ? sumMoney(annual.map((a) => a.total))
    : null;
  const targetCount = capabilities.filter(
    (c) =>
      c.target !== null &&
      c.years[options.horizon - 1]?.projected !== null &&
      c.years[options.horizon - 1]?.projected !== undefined &&
      c.years[options.horizon - 1].projected! >= c.target,
  ).length;
  const insufficient = capabilities.filter(
    (c) =>
      c.actual === null ||
      !c.outcomes.length ||
      c.unmapped > 0 ||
      c.outcomes.some((o) => !o.date),
  ).length;
  const objectives = (data.context?.objectives ?? [])
    .filter(
      (o) =>
        o.active &&
        (!options.scope || o.capabilityIds.some((id) => capIds.has(id))),
    )
    .map((o) => {
      const delivery = objectiveDelivery(
        o,
        data.planning ?? null,
        data.capturedAt.slice(0, 10),
        data.methods.values.fiscalStartMonth,
      );
      // Cancelled or deferred work no longer delivers the objective, as in its progress count.
      const work = delivery.direct
        .filter(
          (r) => !["cancelled", "deferred"].includes(String(r.values.status)),
        )
        .map((r) => workById.get(r.id));
      const undated = work.filter((i) => !i?.feasible || !i.end).length;
      const complete = work.length > 0 && undated === 0;
      const date = complete
        ? work
            .map((i) => i!.end!)
            .sort()
            .at(-1)!
        : null;
      const target = parsePeriod(
        o.targetPeriod,
        data.methods.values.fiscalStartMonth,
      )?.end;
      const constraints = [
        ...new Set(
          work.flatMap(
            (i) =>
              i?.constraints.map((c) => c.type) ?? ["Unavailable schedule"],
          ),
        ),
      ];
      const outlook =
        o.lifecycleStatus === "achieved"
          ? "Outcome confirmed"
          : o.lifecycleStatus === "deferred"
            ? "Deferred"
            : !o.desiredOutcome
              ? "No desired outcome recorded"
              : !work.length
                ? "No active improvements linked directly"
                : !dateBasis
                  ? "No delivery dates in this capture"
                  : !date
                    ? `${undated} of ${work.length} improvement${work.length === 1 ? "" : "s"} ${dateBasis === "scenario" ? "not scheduled in this scenario" : "without an end date or forecast"}`
                    : target && date > target
                      ? "At risk: after target date"
                      : date > end
                        ? "Beyond selected horizon"
                        : "Supporting delivery within horizon; outcome confirmation required";
      return {
        objective: o,
        delivery,
        date,
        target,
        constraints,
        outlook,
        basis: dateBasis,
      };
    });
  add(
    "executive-summary",
    "Program direction and decision context",
    "Assessed facts, target judgments and hypothetical scenario outcomes remain separate. Supporting delivery is not verified objective achievement.",
    ["Measure", "Selected context"],
    [
      [
        "Planning basis",
        financial
          ? `${financial.scenario.title}; ${financial.scenario.startYear}–${financial.scenario.startYear + options.horizon - 1}; fiscal month ${financial.scenario.fiscalStartMonth}; ${financial.scenario.currency}`
          : `Authoritative enterprise plan; ${options.year}–${options.year + options.horizon - 1}; calculated scenario not selected`,
      ],
      [
        "Current assessed / target maturity",
        `${model.summary.averageCurrent?.toFixed(2) ?? "Unknown"} / ${model.summary.averageTarget?.toFixed(2) ?? "Unknown"}`,
      ],
      [
        "Currently meeting / exceeding target",
        `${model.summary.meetsTarget} / ${model.summary.exceedsTarget}`,
      ],
      [
        "Projected at/above target / below / insufficient information",
        projection
          ? `${targetCount} / ${capabilities.filter((c) => c.target !== null && c.years[options.horizon - 1]?.projected !== null && c.years[options.horizon - 1].projected! < c.target).length} / ${insufficient} (information count can overlap)`
          : "Projection unavailable",
      ],
      [
        "Active objectives / achieved / in progress",
        `${objectives.length} / ${objectives.filter((o) => o.objective.lifecycleStatus === "achieved").length} / ${objectives.filter((o) => o.objective.lifecycleStatus === "in-progress").length}`,
      ],
      [
        "Supporting objective delivery within horizon",
        objectives.filter(
          (o) =>
            o.date &&
            o.date <= end &&
            o.objective.lifecycleStatus !== "deferred",
        ).length,
      ],
      ["Known funding requirement — Enterprise", knownTotal],
      [
        "Projected maturity at years 1 / 3 / 5",
        projection
          ? [0, 2, 4]
              .map(
                (i) =>
                  mean(
                    capabilities
                      .map((c) => c.years[i].projected)
                      .filter((n): n is number => n !== null),
                  )?.toFixed(2) ?? "Unknown",
              )
              .join(" / ")
          : "Unavailable",
      ],
      [
        "Objectives with late supporting delivery / constrained or incomplete basis",
        `${objectives.filter((o) => o.target && o.date && o.date > o.target).length} / ${objectives.filter((o) => !o.date || !o.objective.desiredOutcome).length}`,
      ],
      [
        "Unknown cost entries across fiscal periods",
        financial ? annual.reduce((s, a) => s + a.missing.length, 0) : null,
      ],
      [
        "Authorized at plan start / currently filled / vacant / scenario proposed positions",
        schedule
          ? `${schedule.staffing.authorized} / ${schedule.staffing.filled} / ${schedule.staffing.vacant} / ${schedule.staffing.proposed}`
          : "Open Workforce for authoritative staffing",
      ],
      ["Scenario assumptions", assumptionSummary],
      [
        "Excluded source improvements / known excluded effort / missing estimates",
        financial
          ? `${model.excludedImprovements.length} / ${round(model.excludedImprovements.reduce((s, i) => s + (i.hours ?? 0), 0))} hours / ${model.excludedImprovements.filter((i) => i.hours === null).length}`
          : "No scenario selection",
      ],
    ],
  );
  add(
    "forecast",
    model.maturityLabel,
    "Absolute expected maturity outcomes. Unknown baselines are excluded from program means; known baseline-only values remain included and are not a confident prediction of no advancement. Information limitations can overlap target status. Targets are current capability targets, not annual scenario target overrides.",
    [
      "Capability / owner",
      "Assessed",
      ...Array.from(
        { length: options.horizon },
        (_, i) => `Year ${i + 1} · ${annual[i]?.year ?? options.year + i}`,
      ),
      "Target / remaining gap",
      "Evidence",
    ],
    capabilities.map((c) => [
      { label: c.name, href: `/capabilities?topic=${c.id}` },
      c.actual,
      ...c.years.slice(0, options.horizon).map((y) => y.projected),
      `${c.target ?? "Unknown"} / ${c.years[options.horizon - 1]?.gap ?? "Unknown"}`,
      [
        c.actual === null ? "Not assessed" : null,
        !c.outcomes.length
          ? "No mappings; baseline only when assessed"
          : "Mapped, unverified",
        c.unmapped ? `${c.unmapped} unmapped improvements` : null,
        c.outcomes.some((o) => !o.date)
          ? "Outstanding prerequisites / schedule"
          : null,
      ]
        .filter(Boolean)
        .join("; "),
    ]),
  );
  add(
    "objectives-executive",
    "Strategic objective outlook",
    "Uses direct authoritative improvement relationships and completion dates from the selected scenario, otherwise the enterprise plan (committed date, else capacity forecast). Desired outcomes require owner confirmation; no completion percentage is inferred.",
    [
      "Objective / rationale / desired outcome",
      "Status / target",
      "Calculated delivery / outlook",
      "Supporting improvements / constraints",
    ],
    objectives.map((o) => [
      recordLink(
        `${o.objective.title}\n${o.objective.rationale}\nDesired outcome: ${o.objective.desiredOutcome || "Not supplied"}`,
        "/objectives",
      ),
      `${objectiveStatuses[o.objective.lifecycleStatus ?? "not-started"]}; ${o.target ?? "No target date"}; ${o.delivery.health}`,
      `${o.date ?? "Unavailable"}; ${o.outlook}`,
      `${o.delivery.direct.map((r) => r.values.title).join("; ") || "No direct delivery basis"}\n${o.constraints.join("; ")}\nKnown approved effort: ${o.delivery.knownHours} hours; ${o.delivery.missingHours} missing estimates`,
    ]),
  );
  add(
    "financial-outlook",
    "Annual financial outlook — Enterprise",
    "Existing reconciled annual ledger; unique shared expenses counted once. Known costs exclude unknown entries. Personnel includes vacancy budgets, not evidence of occupied capacity. Proposed costs and limits are scenario assumptions, not approval. Configured escalation and partial-period costs remain in the ledger.",
    [
      "Fiscal year",
      "Existing / additional personnel",
      "Existing / additional non-personnel",
      "Total known / limit / shortfall",
      "Unknown cost entries",
    ],
    annual.map((a) => {
      const money = (personnel: boolean, existing: boolean) =>
        sumMoney(
          a.details
            .filter((d) => d.personnel === personnel && d.existing === existing)
            .map((d) => d.total),
        );
      return [
        a.year,
        `Existing: ${moneyDisplay(money(true, true))}\nAdditional: ${moneyDisplay(money(true, false))}`,
        `Existing: ${moneyDisplay(money(false, true))}\nAdditional: ${moneyDisplay(money(false, false))}`,
        `Known: ${moneyDisplay(a.total)}\nLimit: ${a.budget === null ? "Unknown" : moneyDisplay(a.budget)}\nShortfall: ${a.budget === null ? "Unknown" : moneyDisplay(Prisma.Decimal.max(0, new Prisma.Decimal(a.total).minus(a.budget)).toFixed(2))}`,
        a.missing.length,
      ];
    }),
  );
  add(
    "strategic-delivery",
    "Major improvements and recorded accomplishments",
    "Source status and authoritative planned dates are distinct from feasible scenario delivery. Completed records are accomplishments only as recorded; expected maturity remains unverified until assessment. Direct objective links do not prove outcome achievement.",
    [
      "Improvement / rationale / outcome",
      "Recorded status / planned dates",
      "Calculated scenario delivery",
      "Expected maturity / prerequisites",
    ],
    scoped
      .filter(
        (r) =>
          r.kind === "initiative" &&
          (!financial ||
            financial.members.some(
              (m) => m.initiativeId === r.id && m.included,
            )),
      )
      .map((r) => {
        const scheduled = scheduledById.get(r.id);
        return [
          recordLink(
            `${r.values.title}\n${r.values.justification || "No business rationale supplied"}\n${r.values.outcomes || "No desired outcome supplied"}`,
            "/roadmap",
          ),
          `${r.values.status}; ${r.values.startDate ?? "Undated"}–${r.values.endDate ?? "Undated"}`,
          scheduled
            ? `${scheduled.start ?? "Unavailable"}–${scheduled.end ?? "Unavailable"}; ${scheduled.state}`
            : "Calculated scenario unavailable",
          `${r.values.expectedMaturity ?? "Not mapped"}; ${r.values.maturityRationale || "No maturity rationale supplied"}; prerequisites: ${
            ids(r.values.maturityPrerequisiteIds)
              .map((id) => rows.find((p) => p.id === id)?.values.title ?? id)
              .join("; ") || "None recorded"
          }`,
        ];
      }),
  );
  add(
    "financial-basis",
    "Financial timing and cost basis",
    "Reconciled lines retain their acquisition, recurring, renewal and personnel provenance. Amounts are period totals, not catalogue prices. Individual compensation stays hidden by default.",
    [
      "Fiscal year / expense",
      "Category / basis",
      "Existing or additional",
      "Known amount / currency",
    ],
    annual.flatMap((a) =>
      a.details.map((d) => [
        `${a.year} · ${d.personnel && !options.showCompensation ? "Personnel (individual detail hidden)" : d.title}`,
        `${d.category}; ${financial?.lines.find((l) => l.identity === d.identity)?.frequency ?? "Fiscal-period obligation"}; ${d.basis}`,
        d.existing ? "Existing" : "Additional scenario investment",
        d.personnel && !options.showCompensation
          ? "Hidden"
          : `${d.total ?? "Unknown"} ${d.currency}`,
      ]),
    ),
  );
  add(
    "resources-executive",
    "Capacity and unscheduled demand — Enterprise",
    "Position buckets are counted once; team effort draws from the same capacity. Scheduled utilization excludes unscheduled demand. Unmet hours are the allocator's full-horizon outstanding demand, not an annual staffing recommendation. External unknown capacity remains a dependency.",
    [
      "Fiscal year",
      "Average available FTE",
      "Productive / operational hours",
      "Strategic capacity / scheduled hours",
      "Unscheduled demand (plan allocator)",
    ],
    (schedule?.annual.slice(0, options.horizon) ?? []).map((a) => [
      a.year,
      round(a.fte),
      `${round(a.productive)} / ${round(a.operational)}`,
      `${round(a.strategic)} / ${round(a.allocated)}`,
      round(schedule!.improvements.reduce((s, i) => s + i.unmetHours, 0)),
    ]),
  );
  add(
    "resource-bottlenecks",
    "Position capacity and staffing assumptions — Enterprise",
    "Hours cover the selected horizon. Residual capacity may be negative when recurring operations exceed productive hours. Additional proposed positions require dated, funded scenario hiring; they do not automatically remove constraints.",
    [
      "Position / status",
      "Available dates / uncertainty",
      "Productive / operational",
      "Strategic / allocated / residual",
    ],
    (schedule?.resources ?? []).map((p) => {
      const months = p.months.slice(0, options.horizon * 12);
      const sum = (
        key: "productive" | "operational" | "allocated" | "remaining",
      ) => round(months.reduce((s, m) => s + m[key], 0));
      return [
        recordLink(`${p.title} · ${p.status}`, "/workforce"),
        `${p.availableFrom ?? "No occupied capacity"}–${p.availableThrough ?? "horizon end"}; ${p.uncertainty ?? "Entered scenario capacity assumptions"}`,
        `${sum("productive")} / ${sum("operational")}`,
        `${round(sum("productive") - sum("operational"))} / ${sum("allocated")} / ${sum("remaining")}`,
      ];
    }),
  );
  add(
    "resource-demand",
    "Strategic demand and outstanding work",
    "Requested effort is the authoritative entered estimate. Allocated and unmet hours come from the scenario's plan allocator, including scenario effort assumptions; they are not added again to position capacity totals. Missing estimates remain unknown.",
    [
      "Improvement",
      "Entered effort hours",
      "Responsible position / team",
      "Allocated / unmet hours (plan schedule)",
    ],
    (schedule?.improvements ?? [])
      .filter((i) => scoped.some((r) => r.id === i.id))
      .map((i) => {
        const row = rows.find((r) => r.id === i.id)!;
        const positions = [
          ...new Set([
            ...ids(row.values.positionIds),
            ...(row.teamEfforts ?? []).flatMap((e) =>
              e.positionId ? [e.positionId] : [],
            ),
          ]),
        ].map(
          (id) =>
            data.workforce?.positions.find((p) => p.id === id)?.title ?? id,
        );
        const teams = (row.teamEfforts ?? []).map((e) =>
          laborUnitLabel(
            e,
            data.workforce?.teams ?? [],
            data.workforce?.pillars ?? [],
          ),
        );
        return [
          recordLink(i.title, "/roadmap"),
          improvementLabor(improvementFromRow(row)).totalHours,
          [...new Set([...positions, ...teams])].join("; ") ||
            data.workforce?.teams?.find((t) => t.id === row.values.teamId)
              ?.name ||
            "Not assigned",
          `${round(i.allocations.reduce((s, a) => s + a.hours, 0))} / ${round(i.unmetHours)}; ${i.state}`,
        ];
      }),
  );
  add(
    "strategic-constraints",
    "Constraints and leadership considerations",
    "Calculated evidence for consideration, not an approval request or authored recommendation. Resolve the identified funding, staffing, dependency or information assumption in its source view; no decision is automatically recorded.",
    [
      "Improvement",
      "Calculated timing / outstanding demand",
      "Constraint / consideration",
      "Capabilities / objectives / maturity",
    ],
    (schedule?.improvements ?? [])
      .filter(
        (i) =>
          scoped.some((r) => r.id === i.id) &&
          (i.constraints.some((c) => c.type !== "funding") ||
            !i.feasible ||
            i.late ||
            (!!i.end && i.end > end)),
      )
      .map((i) => {
        const row = rows.find((r) => r.id === i.id)!;
        return [
          recordLink(i.title, "/roadmap"),
          `${i.start ?? "Unavailable"}–${i.end ?? "Unavailable"}; ${round(i.unmetHours)} unmet hours`,
          i.constraints.map((c) => `${c.type}: ${c.message}`).join("\n") ||
            "Beyond selected horizon; consider timing or priority",
          `${ids(row.values.capabilityIds)
            .map((id) => data.capabilities.find((c) => c.id === id)?.name ?? id)
            .join("; ")}\n${ids(row.values.objectiveIds)
            .map(
              (id) =>
                data.context?.objectives.find((o) => o.id === id)?.title ?? id,
            )
            .join(
              "; ",
            )}\nExpected maturity: ${row.values.expectedMaturity ?? "Not mapped"}; recognition: ${projection?.capabilities.flatMap((c) => c.outcomes).find((o) => o.improvementId === i.id)?.date ?? "Unavailable"}`,
        ];
      }),
  );
  add(
    "investment-outcomes",
    "Technology investments and strategic outcomes",
    "Catalogue estimates are context only; financial requirements above use the reconciled ledger. Maturity depends on linked improvements and all prerequisites, not the technology alone. Deferral consequences are user-authored.",
    [
      "Technology / rationale",
      "Catalogue one-time / recurring",
      "Supporting work / effort / timing",
      "Capabilities / objectives / deferral consequence",
    ],
    scoped
      .filter((r) => r.kind === "technology")
      .map((t) => {
        const cost = technologyCost(technologyFromRow(t));
        const linked = rows.filter(
          (r) =>
            r.kind === "initiative" &&
            ids(r.values.technologyIds).includes(t.id),
        );
        return [
          recordLink(
            `${t.values.title}\n${t.values.description || t.values.notes || "Rationale not supplied"}`,
            "/technology",
          ),
          `${cost.oneTime ?? "Unknown"} / ${cost.annual ?? "Unknown"} ${t.values.currency ?? model.currency}`,
          linked
            .map(
              (r) =>
                `${r.values.title}: ${improvementLabor(improvementFromRow(r)).totalHours ?? "Unknown"} hours; ${workById.get(r.id)?.end ?? "No feasible date"}; expected maturity ${r.values.expectedMaturity ?? "Not mapped"}`,
            )
            .join("\n"),
          linked
            .map(
              (r) =>
                `${ids(r.values.capabilityIds)
                  .map(
                    (id) =>
                      data.capabilities.find((c) => c.id === id)?.name ?? id,
                  )
                  .join(", ")}; ${ids(r.values.objectiveIds)
                  .map(
                    (id) =>
                      data.context?.objectives.find((o) => o.id === id)
                        ?.title ?? id,
                  )
                  .join(
                    ", ",
                  )}; ${r.values.deferral || "Deferral consequence not supplied"}`,
            )
            .join("\n"),
        ];
      }),
  );
  add(
    "excluded-demand",
    "Excluded improvement demand",
    "These source improvements are outside the selected portfolio. Their entered effort is not counted as allocated or unmet hours inside the allocator; it remains visible for leadership scope and deferral decisions. Unknown effort stays unknown.",
    ["Improvement", "Known entered effort hours", "Decision context"],
    model.excludedImprovements.map((i) => [
      recordLink(i.title, "/roadmap"),
      i.hours,
      "Excluded from this scenario; no scenario delivery or maturity benefit asserted",
    ]),
  );
  return {
    model,
    assumptionSummary,
    schedule,
    projection,
    capabilities,
    objectives,
    sections,
    end,
    knownTotal,
    targetCount,
    insufficient,
  };
}
export type ExecutiveReport = ReturnType<typeof executiveReport>;

export function presetSections(preset: StrategicPreset) {
  const common = ["executive-summary", "strategic-constraints"];
  if (preset === "staffing")
    return [
      ...common,
      "resources-executive",
      "resource-bottlenecks",
      "resource-demand",
      "excluded-demand",
      "positions",
      "objectives-executive",
    ];
  if (preset === "investment")
    return [
      ...common,
      "financial-outlook",
      "financial-basis",
      "investment-outcomes",
      "deficiencies",
    ];
  if (preset === "comparison") return [...common, "scenario-comparison"];
  if (preset === "summary")
    return [
      ...common,
      "objectives-executive",
      "strategic-delivery",
      "forecast",
      "financial-outlook",
      "resources-executive",
    ];
  return [
    ...common,
    "forecast",
    "objectives-executive",
    "strategic-delivery",
    "financial-outlook",
    "resources-executive",
    "resource-bottlenecks",
    "resource-demand",
    "excluded-demand",
    "investment-outcomes",
  ];
}

export function executiveComparison(
  baseline: ExecutiveReport,
  alternative: ExecutiveReport,
  horizon: number,
): ReportSection {
  const base = baseline.model.report.financial,
    alt = alternative.model.report.financial;
  const compatible =
    !!base &&
    !!alt &&
    base.scenario.startYear === alt.scenario.startYear &&
    base.scenario.fiscalStartMonth === alt.scenario.fiscalStartMonth &&
    base.scenario.currency === alt.scenario.currency &&
    base.annual.length === alt.annual.length &&
    horizon <= base.annual.length;
  const metrics = (r: ExecutiveReport): [string, string | number | null][] => [
    ["Known funding requirement", r.knownTotal],
    [
      "Excluded source improvements",
      r.model.report.financial ? r.model.excludedImprovements.length : null,
    ],
    [
      "Known excluded effort hours (not scheduled)",
      r.model.report.financial
        ? round(
            r.model.excludedImprovements.reduce(
              (s, i) => s + (i.hours ?? 0),
              0,
            ),
          )
        : null,
    ],
    [
      "Excluded improvements missing effort estimates",
      r.model.report.financial
        ? r.model.excludedImprovements.filter((i) => i.hours === null).length
        : null,
    ],

    [
      "Known personnel requirement",
      r.model.report.financial
        ? sumMoney(
            r.model.report.financial.annual
              .slice(0, horizon)
              .flatMap((a) =>
                a.details.filter((d) => d.personnel).map((d) => d.total),
              ),
          )
        : null,
    ],
    [
      "Known non-personnel requirement",
      r.model.report.financial
        ? sumMoney(
            r.model.report.financial.annual
              .slice(0, horizon)
              .flatMap((a) =>
                a.details.filter((d) => !d.personnel).map((d) => d.total),
              ),
          )
        : null,
    ],
    [
      "Known annual funding shortfalls (not netted across years)",
      r.model.report.financial &&
      r.model.report.financial.annual
        .slice(0, horizon)
        .every((a) => a.budget !== null)
        ? sumMoney(
            r.model.report.financial.annual
              .slice(0, horizon)
              .map((a) =>
                Prisma.Decimal.max(
                  0,
                  new Prisma.Decimal(a.total).minus(a.budget!),
                ).toFixed(2),
              ),
          )
        : null,
    ],
    [
      "Unknown cost entries across fiscal periods",
      r.model.report.financial
        ? r.model.report.financial.annual
            .slice(0, horizon)
            .reduce((s, a) => s + a.missing.length, 0)
        : null,
    ],
    [
      "Projected maturity",
      r.projection
        ? mean(
            r.capabilities
              .map((c) => c.years[horizon - 1]?.projected ?? null)
              .filter((n): n is number => n !== null),
          )
        : null,
    ],
    ["Capabilities at/above target", r.projection ? r.targetCount : null],
    ["Scenario proposed positions", r.schedule?.staffing.proposed ?? null],
    ["Final year available FTE", r.schedule?.annual[horizon - 1]?.fte ?? null],
    [
      "Filled positions (authoritative baseline)",
      r.schedule?.staffing.filled ?? null,
    ],
    [
      "Final year productive hours",
      r.schedule?.annual[horizon - 1]?.productive ?? null,
    ],
    [
      "Final year operational hours",
      r.schedule?.annual[horizon - 1]?.operational ?? null,
    ],
    [
      "Final year scheduled strategic hours",
      r.schedule?.annual[horizon - 1]?.allocated ?? null,
    ],
    [
      "Unscheduled demand hours (plan allocator)",
      r.schedule
        ? r.schedule.improvements.reduce((s, i) => s + i.unmetHours, 0)
        : null,
    ],
    [
      "Resource-constrained improvements",
      r.schedule
        ? r.schedule.improvements.filter((i) =>
            i.constraints.some(
              (c) => c.type === "capacity" || c.type === "external",
            ),
          ).length
        : null,
    ],
    [
      "Final year strategic hours",
      r.schedule?.annual[horizon - 1]?.strategic ?? null,
    ],
    [
      "Improvements completed by horizon",
      r.schedule?.annual[horizon - 1]?.completed ?? null,
    ],
    [
      "Unscheduled / deferred improvements",
      r.schedule?.improvements.filter((i) => !i.feasible).length ?? null,
    ],
    [
      "Supporting objective delivery by horizon",
      r.schedule
        ? r.objectives.filter(
            (o) =>
              o.date &&
              o.date <= r.end &&
              o.objective.lifecycleStatus !== "deferred",
          ).length
        : null,
    ],
  ];
  const b = metrics(baseline),
    a = metrics(alternative);
  return {
    id: "scenario-comparison",
    title: "Scenario trade-offs",
    note: `Baseline: ${base?.scenario.title ?? "None"}; alternative: ${alt?.scenario.title ?? "None"}. ${compatible ? "Same fiscal periods and currency; differences are alternative minus baseline." : "Periods or currencies differ / context unavailable: no numeric differences are asserted."} Hypothetical assumptions are not organizational approval.`,
    columns: ["Measure", "Baseline", "Alternative", "Difference"],
    rows: [
      ...b.map(([label, value], i): ReportCell[] => [
        label,
        value,
        a[i][1],
        compatible && value !== null && a[i][1] !== null
          ? new Prisma.Decimal(a[i][1]!).minus(value).toFixed(2)
          : "Not comparable",
      ]),
      [
        "Scenario assumptions",
        baseline.assumptionSummary,
        alternative.assumptionSummary,
        "User-authored hypothetical context",
      ],
      ...baseline.capabilities.map((c): ReportCell[] => {
        const before = c.years[horizon - 1]?.projected ?? null;
        const after =
          alternative.capabilities.find((a) => a.id === c.id)?.years[
            horizon - 1
          ]?.projected ?? null;
        return [
          `Capability projected maturity: ${c.name}`,
          before,
          after,
          compatible && before !== null && after !== null
            ? after - before
            : "Not comparable",
        ];
      }),
      ...(baseline.schedule?.improvements ?? [])
        .filter((i) =>
          alternative.schedule?.improvements.some(
            (a) => a.id === i.id && a.end !== i.end,
          ),
        )
        .map((i): ReportCell[] => {
          const other = alternative.schedule!.improvements.find(
            (a) => a.id === i.id,
          )!;
          return [
            `Enterprise delivery timing: ${i.title}`,
            i.end,
            other.end,
            compatible && i.end && other.end
              ? `${Math.round((Date.parse(other.end) - Date.parse(i.end)) / 86400000)} days (negative = earlier)`
              : "Feasibility/date unavailable",
          ];
        }),
    ],
  };
}
