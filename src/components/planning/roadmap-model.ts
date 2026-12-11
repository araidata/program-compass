import { enterpriseCapacity } from "@/lib/domain/capacity-strip";
import type { Methods } from "@/lib/domain/methods";
import type { WorkforceData } from "@/lib/domain/workforce";
import { laborResourceId } from "@/lib/domain/labor";
import { improvementTiming } from "@/lib/domain/improvement-plan";
import {
  forecastLabels,
  fiscalCalendarYear,
  improvementFromRow,
  parsePeriod,
  improvementLabor,
  quarterLabel,
  statusLabels,
  type Forecast,
  type ImprovementPlan,
} from "@/lib/domain/improvements";
import {
  withInheritedPriority,
  planningAccountability,
  type PlanningData,
  type PlanningRow,
} from "@/lib/domain/planning";
import {
  improvementPillar,
  roadmapFill,
  shortTitle,
  type RoadmapFill,
} from "@/lib/domain/roadmap-layout";
import type { PillarId } from "@/lib/pillars";
import {
  summarizeConstraints,
  type ScheduledImprovement,
} from "@/lib/domain/resource-schedule";

/** One improvement as every roadmap view presents it. */
export type RoadmapItem = {
  row: PlanningRow;
  title: string;
  short: string;
  start: string | null;
  end: string | null;
  basis: string;
  fill: RoadmapFill;
  status: string;
  statusLabel: string;
  pillar: PillarId | null;
  dependencyIds: string[];
  priority: number | null;
  hours: number | null;
  teams: string[];
  teamIds?: string[];
  responsibleTeamId?: string | null;
  responsibleTeamLabel?: string | null;
  capabilities: { id: string; label: string; uplift: number }[];
  forecast: Forecast | undefined;
  forecastText: string;
  flags: string[];
  late: boolean;
  /** Completion is unconfirmed; legacy captures may retain a requested window. */
  unscheduled?: boolean;
  conditional?: boolean;
  /** Actual monthly reservations; gaps and missing finishes are not delivery dates. */
  allocationMonths?: { start: string; end: string; hours: number }[];
  allocatedHours?: number;
  unplacedHours?: number;
  /** Unit whose free time this work is still waiting for. */
  waitingFor?: string;
  oneTimeCost: number | null;
  recurringCost: number | null;
  currency: string;
};

export const pillarColor = (id: PillarId | null) =>
  id && ["secops", "sae", "grc"].includes(id)
    ? `var(--pillar-${id})`
    : "var(--neutral)";

const teamLabel = (label: string) => label.split(" · ").pop() ?? label;
const num = (v: unknown) =>
  v === null || v === undefined || v === "" || Number.isNaN(Number(v))
    ? null
    : Number(v);

export function buildRoadmapItems(
  rows: PlanningRow[],
  plan: ImprovementPlan,
  data: PlanningData,
  flagList: (row: PlanningRow) => string[],
): RoadmapItem[] {
  const teams = new Map(
    [
      ...(data.options.teams ?? data.options.functions),
      ...(data.options.pillars ?? []).map((p) => ({
        id: `pillar:${p.id}`,
        label: `${p.label} (pillar positions)`,
      })),
    ].map((t) => [t.id, teamLabel(t.label)]),
  );
  const caps = new Map(data.options.capabilities.map((c) => [c.id, c.label]));
  // Priority entered on the improvement, else inherited from linked objectives.
  const inherited = new Map(
    withInheritedPriority({ ...data, rows }).map((r) => [
      r.id,
      r.values.priority,
    ]),
  );
  return rows
    .filter((r) => r.kind === "initiative")
    .map((row) => {
      const improvement = improvementFromRow(row);
      const forecast = plan.forecasts[row.id];
      const { start, end, basis } = improvementTiming(
        improvement,
        forecast,
        plan.fiscalStartMonth,
        row.values,
      );
      const status = String(row.values.status ?? "proposed");
      const capabilityIds = (row.values.capabilityIds as string[]) ?? [];
      const dependencyIds = (row.values.dependencyIds as string[]) ?? [];
      const flags = flagList(row).filter(
        (flag) => !/maturity|fund|approv|committed|past|overdue/i.test(flag),
      );
      const teamIds = row.teamEfforts?.length
        ? row.teamEfforts.flatMap((e) =>
            laborResourceId(e) ? [laborResourceId(e)!] : [],
          )
        : row.values.teamId
          ? [String(row.values.teamId)]
          : [];
      const responsibleTeamId = row.values.teamId
        ? String(row.values.teamId)
        : null;
      return {
        row,
        title: String(row.values.title ?? "Untitled initiative"),
        short: shortTitle(String(row.values.title ?? "Untitled initiative")),
        start,
        end,
        basis,
        fill: roadmapFill(status, row.values.investmentState, basis),
        status,
        statusLabel: statusLabels[status] ?? status,
        dependencyIds,
        pillar: improvementPillar(
          responsibleTeamId ? [responsibleTeamId] : [],
          [
            ...(data.options.teams ?? []).map((t) => ({
              ...t,
              pillar: t.pillarId
                ? data.options.pillars?.find((p) => p.id === t.pillarId)?.key
                : t.pillar,
            })),
            ...(data.options.pillars ?? []).map((p) => ({
              id: `pillar:${p.id}`,
              label: p.label,
              pillar: p.key,
            })),
          ],
          capabilityIds,
          data.options.capabilities,
        ),
        priority:
          inherited.get(row.id) === null || inherited.get(row.id) === undefined
            ? null
            : Number(inherited.get(row.id)),
        hours: row.teamEfforts?.length
          ? improvementLabor(improvement).totalHours
          : num(row.values.effortHours),
        teamIds: [...new Set(teamIds)],
        teams: [...new Set(teamIds)].map((id) => teams.get(id) ?? "Team"),
        responsibleTeamId,
        responsibleTeamLabel: responsibleTeamId
          ? (teams.get(responsibleTeamId) ?? "Unknown team")
          : null,
        capabilities: capabilityIds.map((id) => ({
          id,
          label: caps.get(id) ?? "Unknown domain",
          uplift: row.uplifts?.find((u) => u.capabilityId === id)?.uplift ?? 0,
        })),
        forecast,
        forecastText:
          forecast?.endQ != null
            ? quarterLabel(forecast.endQ)
            : forecast
              ? forecastLabels[forecast.state]
              : "Unavailable",
        flags,
        late:
          flags.some((f) => f.startsWith("Past")) || forecast?.state === "late",
        oneTimeCost: num(row.values.oneTimeCost),
        recurringCost: num(row.values.recurringCost),
        currency: String(row.values.currency ?? "USD"),
      };
    });
}

export const monthYear = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export const dateRange = (item: Pick<RoadmapItem, "start" | "end">) =>
  item.start && item.end
    ? `${monthYear(item.start)} – ${monthYear(item.end)}`
    : "Not scheduled";

export const currencyFormat = (value: number, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: value >= 100_000 ? "compact" : "standard",
    maximumFractionDigits: value >= 100_000 ? 1 : 0,
  }).format(value);

/** Explain work outside the plotted window without implying dates are the blocker. */
export function roadmapScheduleReason(item: RoadmapItem, window: string) {
  const outside =
    item.start && item.end ? `Outside ${window} · ${dateRange(item)}` : "";
  if (outside && !item.unscheduled) return outside;
  const reasons = item.forecast?.reasons.length
    ? item.forecast.reasons
    : item.flags;
  const reason = reasons.length
    ? [...new Set(reasons)].join(" ")
    : item.forecastText || "Schedule not yet calculated";
  return outside ? `${reason} ${outside}` : reason;
}

/** Replace enterprise timing with a scenario's calculated schedule. Work the scenario
 * could not schedule keeps its requested window, drawn as paused and flagged; work the
 * scenario does not include has no dates and goes to the tray. */
export function scenarioRoadmapItems(
  items: RoadmapItem[],
  improvements: ScheduledImprovement[],
  months?: readonly string[],
): RoadmapItem[] {
  const byId = new Map(improvements.map((i) => [i.id, i]));
  return items.map((item) => {
    const s = byId.get(item.row.id);
    if (!s)
      return {
        ...item,
        start: null,
        end: null,
        fill: roadmapFill(item.status),
        basis: "Not in this scenario",
        forecast: undefined,
        forecastText: "Not in this scenario",
        flags: ["Not included in this scenario"],
        late: false,
        unscheduled: true,
      };
    const unscheduled =
      s.state !== "completed" && s.state !== "deferred" && (!s.start || !s.end);
    const reserved = new Map<number, number>();
    for (const a of s.allocations)
      reserved.set(a.month, (reserved.get(a.month) ?? 0) + a.hours);
    const allocationMonths = months
      ? [...reserved]
          .sort(([a], [b]) => a - b)
          .flatMap(([index, hours]) => {
            const month = months[index];
            if (!month || hours <= 1e-6) return [];
            const date = new Date(month);
            const end = new Date(
              Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
            )
              .toISOString()
              .slice(0, 10);
            return [
              {
                start: s.start && s.start > month ? s.start : month,
                end: s.end && s.end < end ? s.end : end,
                hours,
              },
            ];
          })
      : undefined;
    const allocatedHours = s.allocations.reduce((n, a) => n + a.hours, 0);
    return {
      ...item,
      start:
        s.start ??
        s.internalStart ??
        (unscheduled && !months
          ? (s.requestedStart ??
            (item.row.values.startDate as string | null) ??
            null)
          : null),
      end:
        s.end ??
        s.internalEnd ??
        (unscheduled && !months
          ? (s.targetEnd ?? (item.row.values.endDate as string | null) ?? null)
          : null),
      fill: roadmapFill(item.status),
      basis: unscheduled
        ? allocationMonths
          ? allocationMonths.length
            ? "Partial allocation"
            : "Allocation pending"
          : s.internalEnd
            ? "Internal work schedule"
            : "Planned window"
        : "Scenario schedule",
      forecast: undefined,
      // Calculated finish alongside the intended or desired completion.
      forecastText:
        unscheduled && allocationMonths
          ? `${allocatedHours.toLocaleString(undefined, { maximumFractionDigits: 1 })} h allocated · ${s.unmetHours.toLocaleString(undefined, { maximumFractionDigits: 1 })} h unplaced · finish unconfirmed`
          : s.conditional
            ? `Conditional finish ${s.end} · confirm resource availability or operating capacity`
            : unscheduled
              ? s.internalEnd
                ? `Internal work through ${monthYear(s.internalEnd)} · external coordination required`
                : "Internal schedule pending"
              : s.end
                ? `Finish ${s.end}${s.targetEnd ? `; target ${s.targetEnd}${s.late ? " (late)" : ""}` : ""}`
                : (statusLabels[s.state] ?? s.state),
      flags: [
        ...(s.conditional
          ? [
              "Conditional forecast · resource or operating capacity unconfirmed",
            ]
          : []),
        ...(unscheduled && !s.internalStart
          ? ["Internal schedule pending"]
          : []),
        ...summarizeConstraints(s.constraints)
          .filter((c) => c.type !== "commitment" && c.type !== "funding")
          .map((c) => c.message),
      ],
      late: s.late,
      unscheduled,
      conditional: s.conditional,
      allocationMonths,
      allocatedHours,
      unplacedHours: s.unmetHours,
      waitingFor: s.waitingFor,
    };
  });
}

export type ObjectiveLane = {
  key: string;
  label: string;
  /** End of the objective's target period. */
  targetEnd: string | null;
  targetLabel: string | null;
  /** Last finish among the active linked improvements, once every one has a date. */
  completion: string | null;
  undated: number;
  late: boolean;
  items: RoadmapItem[];
};

const INACTIVE = ["cancelled", "deferred"];

/** One lane per active objective (by target date) holding its directly linked
 * improvements, then a lane for improvements that serve no objective. */
export function objectiveLanes(
  items: RoadmapItem[],
  objectives: PlanningData["options"]["objectives"],
  fiscalStartMonth = 1,
): ObjectiveLane[] {
  const linkedTo = (item: RoadmapItem) =>
    (item.row.values.objectiveIds as string[] | undefined) ?? [];
  const lanes = objectives
    .filter((o) => o.active !== false)
    .map((o) => {
      const laneItems = items.filter((i) => linkedTo(i).includes(o.id));
      const active = laneItems.filter((i) => !INACTIVE.includes(i.status));
      const undated = active.filter(
        (i) => !i.end || i.unscheduled || i.conditional,
      ).length;
      const completion =
        active.length && !undated
          ? active
              .map((i) => i.end!.slice(0, 10))
              .sort()
              .at(-1)!
          : null;
      const targetEnd =
        parsePeriod(o.targetPeriod ?? null, fiscalStartMonth)?.end ?? null;
      return {
        key: o.id,
        label: o.label,
        targetEnd,
        targetLabel: o.targetPeriod || null,
        completion,
        undated,
        late: !!(completion && targetEnd && completion > targetEnd),
        items: laneItems,
      };
    })
    .sort(
      (a, b) =>
        (a.targetEnd ?? "9999").localeCompare(b.targetEnd ?? "9999") ||
        a.label.localeCompare(b.label),
    );
  const ids = new Set(lanes.map((l) => l.key));
  const unlinked = items.filter((i) => !linkedTo(i).some((id) => ids.has(id)));
  return unlinked.length
    ? [
        ...lanes,
        {
          key: "none",
          label: "No objective",
          targetEnd: null,
          targetLabel: null,
          completion: null,
          undated: 0,
          late: false,
          items: unlinked,
        },
      ]
    : lanes;
}

const INACTIVE_STATES = ["cancelled", "deferred"];
const dayMs = 86400000;
const at = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

/** Ending-year fiscal year of a date: with an October start, Nov 2026 is FY2027. */
export function fiscalYearOf(iso: string, fiscalStartMonth = 1) {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  return fiscalStartMonth > 1 && month >= fiscalStartMonth ? year + 1 : year;
}

/** Whole months by which a finish overruns its target; 0 when on time. */
export function monthsLate(finish: string, target: string) {
  if (finish <= target) return 0;
  return Math.max(1, Math.round((at(finish) - at(target)) / (30.44 * dayMs)));
}

/** Earliest start and latest finish among dated, active work. */
export function workSpan(items: RoadmapItem[]) {
  const dated = items.filter(
    (i) => i.start && i.end && !INACTIVE_STATES.includes(i.status),
  );
  if (!dated.length) return null;
  return {
    start: dated.map((i) => i.start!.slice(0, 10)).sort()[0],
    end: dated
      .map((i) => i.end!.slice(0, 10))
      .sort()
      .at(-1)!,
  };
}

/** Share of the work already delivered, weighted by estimated hours: completed
 * work counts in full, work in progress by the elapsed share of its window, and
 * everything else not at all. Unestimated items weigh as one average item. */
export function deliveredShare(items: RoadmapItem[], today: string) {
  const active = items.filter((i) => !INACTIVE_STATES.includes(i.status));
  if (!active.length) return 0;
  const known = active.filter((i) => i.hours && i.hours > 0);
  const average = known.length
    ? known.reduce((s, i) => s + i.hours!, 0) / known.length
    : 1;
  let total = 0;
  let done = 0;
  for (const i of active) {
    const weight = i.hours && i.hours > 0 ? i.hours : average;
    total += weight;
    if (i.status === "completed") done += weight;
    else if (i.status === "in-progress" && i.start && i.end) {
      const span = at(i.end) - at(i.start);
      const elapsed = span > 0 ? (at(today) - at(i.start)) / span : 0;
      done += weight * Math.min(1, Math.max(0, elapsed));
    }
  }
  return total ? done / total : 0;
}

/** Shared by the live workspace and the recorded Roadmap projection. */
export function planningRecordFlags(
  r: PlanningRow,
  data: PlanningData,
  today: string,
) {
  const found: string[] = [];
  if (
    r.kind === "issue" &&
    ["open", "in-progress"].includes(String(r.values.status)) &&
    typeof r.values.dueDate === "string" &&
    r.values.dueDate < today
  )
    found.push("Overdue");
  if (!planningAccountability(r.values, data.options.positions))
    found.push("No owner");
  if (r.kind === "initiative") {
    if (!r.values.startDate || !r.values.endDate)
      found.push("No implementation dates");
    for (const id of (r.values.dependencyIds as string[] | undefined) ?? []) {
      const dep = data.rows.find((d) => d.id === id);
      if (dep && dep.values.status !== "completed")
        found.push(`Prerequisite outstanding: ${dep.values.title}`);
      if (
        dep &&
        (!dep.values.endDate ||
          !r.values.startDate ||
          String(dep.values.endDate) > String(r.values.startDate))
      )
        found.push(`Dependency timing unresolved: ${dep.values.title}`);
    }
  }
  return found;
}

export function captureRoadmapResults(
  planning: PlanningData,
  workforce: WorkforceData | null,
  plan: ImprovementPlan,
  methods: Methods,
  today: string,
) {
  const items = buildRoadmapItems(planning.rows, plan, planning, (row) =>
    planningRecordFlags(row, planning, today),
  );
  const capacityItems = items.map((i) => ({
    id: i.row.id,
    title: i.short,
    start: i.start,
    end: i.end,
    improvement: improvementFromRow(i.row),
  }));
  return {
    items: Object.fromEntries(
      items.map(({ row, ...result }) => [row.id, result] as const),
    ),
    capacity: enterpriseCapacity({
      items: capacityItems,
      improvements: capacityItems.map((i) => i.improvement),
      plan,
      workforce,
      startYear: fiscalCalendarYear(
        methods.values.planStartYear,
        methods.values.fiscalStartMonth,
      ),
      timelineStartMonth: methods.values.fiscalStartMonth,
    }),
  };
}
