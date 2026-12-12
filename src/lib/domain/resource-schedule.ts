import { planResourceRequirements } from "./plan-need";
import { laborResourceId, laborUnitLabel } from "./labor";
import type { WorkforceData } from "./workforce";
import type { PlanningRow } from "./planning";
import {
  improvementFromRow,
  improvementLabor,
  improvementOperations,
  parsePeriod,
  priorityRank,
  committedWork,
  fiscalCalendarYear,
} from "./improvements";
import { schedulingAssumptions } from "./scenario-assumptions";
import type { z } from "zod";
import { operationalHoursInMonth } from "./team-capacity";
import { isDeliveryPosition } from "./position-status";
import { optimizeResourceSchedule } from "./schedule-optimization";

export type ScheduleConstraint = {
  type:
    | "capacity"
    | "funding"
    | "dependency"
    | "estimate"
    | "external"
    | "assignment"
    | "commitment"
    | "target"
    | "invalid"
    | "horizon";
  message: string;
  hours?: number;
};
export type ScheduledImprovement = {
  id: string;
  title: string;
  state: "scheduled" | "unscheduled" | "deferred" | "completed";
  requestedStart: string | null;
  targetEnd: string | null;
  earliestStart: string | null;
  start: string | null;
  end: string | null;
  /** Calculated managed work; overall delivery can still await collaborators. */
  internalStart?: string | null;
  internalEnd?: string | null;
  internalScheduled?: boolean;
  /** Forecast dates depend on unconfirmed supporting resources. */
  conditional?: boolean;
  durationMonths: number | null;
  fixed: boolean;
  constraints: ScheduleConstraint[];
  allocations: { positionId: string; month: number; hours: number }[];
  unmetHours: number;
  /** Missing labor remains visible without presenting dependencies as hires. */
  unallocated?: {
    teamId: string | null;
    hours: number;
    reason: "capacity" | "external" | "assignment" | "blocked";
  }[];
  late: boolean;
  feasible: boolean;
  /** Set when a start gate found no month in which this work could begin. */
  waitingFor?: string;
};
export type ResourceMonth = {
  productive: number;
  operational: number;
  allocated: number;
  remaining: number;
  fte: number;
};
export type ScheduleResource = {
  id: string;
  title: string;
  teamId: string | null;
  status: string;
  productiveHours: number | null;
  availableFrom: string | null;
  availableThrough: string | null;
  uncertainty: string | null;
  months: ResourceMonth[];
};
export type ResourceSchedule = {
  version: 1;
  optimization?: {
    evaluated: number;
    limit: number;
    status: "not-needed" | "feasible" | "budget-exhausted" | "unresolved";
  };
  start: string;
  end: string;
  months: string[];
  defaultProductiveHours: number | null;
  resources: ScheduleResource[];
  improvements: ScheduledImprovement[];
  resourceRequirements?: ReturnType<typeof planResourceRequirements>;
  requirements?: {
    operations: { teamId: string | null; hoursPerMonth: number }[];
    baselineOperational: Record<string, number[]>;
    resourceKinds: Record<string, "managed" | "external">;
  };
  unvalidatedOperations?: {
    improvementId: string;
    teamId: string | null;
    month: number;
    hours: number;
    reason?: "external" | "assignment" | "pending";
  }[];
};
export type FundingGate = {
  from: string | null;
  until?: string | null;
  message?: string;
};
const day = 86400000;
const iso = (n: number) => new Date(n).toISOString().slice(0, 10);
const nextDay = (date: string) => iso(Date.parse(date) + day);
const maxDate = (...dates: (string | null | undefined)[]) =>
  dates
    .filter((d): d is string => !!d)
    .sort()
    .at(-1)!;

/** Operational savings reduce recorded work, never manufacture productive hours. */
function applyOperations(
  pool: ScheduleResource[],
  month: number,
  hours: number,
  allowOverload = true,
) {
  if (hours < 0) {
    let savings = -hours;
    for (const p of pool) {
      const bucket = p.months[month],
        take = Math.min(savings, Math.max(0, bucket.operational));
      bucket.operational -= take;
      bucket.remaining += take;
      savings -= take;
    }
    return 0;
  }
  let left = hours;
  for (const p of pool) {
    const bucket = p.months[month],
      take = Math.min(left, Math.max(0, bucket.remaining));
    bucket.operational += take;
    bucket.remaining -= take;
    left -= take;
  }
  if (left > 0 && pool[0] && allowOverload) {
    pool[0].months[month].operational += left;
    pool[0].months[month].remaining -= left;
    left = 0;
  }
  return left;
}

/** Monthly strategic allocation, independent resource streams, stable priority and IDs.
 * Pooled team demand consumes the same residual position buckets as named demand.
 * Dependencies finish before the next monthly period. No task sequencing is inferred.
 */
/** One line per distinct constraint; monthly repeats become a count and total hours. */
export function summarizeConstraints(constraints: ScheduleConstraint[]) {
  const groups = new Map<
    string,
    { type: ScheduleConstraint["type"]; count: number; hours: number }
  >();
  for (const c of constraints) {
    const g = groups.get(c.message) ?? { type: c.type, count: 0, hours: 0 };
    g.count += 1;
    g.hours += c.hours ?? 0;
    groups.set(c.message, g);
  }
  const fmt = (n: number) =>
    n.toLocaleString("en-US", { maximumFractionDigits: 1 });
  return [...groups].map(([message, g]) => ({
    type: g.type,
    message:
      g.count > 1
        ? `${message.replace(/\.$/, "")} in ${g.count} months${g.hours ? `: ${fmt(g.hours)} h in total, about ${fmt(g.hours / g.count)} h a month` : ""}.`
        : g.hours
          ? `${message} (${fmt(g.hours)} h)`
          : message,
  }));
}

export type ResourceScheduleInput = {
  startYear: number;
  horizonYears?: number;
  fiscalStartMonth: number;
  workforce: WorkforceData;
  rows: PlanningRow[];
  selectedIds: string[];
  /** Unstarted, uncommitted work begins no earlier than this month start (ISO). */
  notBefore?: string;
  members: {
    initiativeId?: string | null;
    positionId?: string | null;
    included: boolean;
    startDate?: string | null;
    endDate?: string | null;
  }[];
  assumptions: z.infer<typeof schedulingAssumptions>;
  funding: Record<string, FundingGate>;
  resourceFunding?: Record<string, FundingGate>;
  resourceKinds?: Record<string, "managed" | "external">;
  collaboratorPositions?: { id: string; title: string }[];
  /** Team-level strategic forecast with pooled BAU and full recurring demand. */
  strategic?: boolean;
  /** Strategic objective rank; initiative priority still breaks ties. */
  objectivePriorities?: Record<string, number>;
  /** Initiatives sharing an objective reserve capacity together, in initiative order. */
  objectiveGroups?: Record<string, string>;
  /** Unstarted work begins only in a month when every gated team it needs has
   * free time. Teams outside the gate never hold a start back. */
  startGate?: { label: string; teamIds: readonly string[] };
  /** Calculation-only controls; never persisted as scenario or source changes. */
  optimization?:
    | false
    | {
        maxCandidates?: number;
        maxRepairs?: number;
        mandatoryPriorities?: boolean;
      };
};

/** Free hours a gated team needs before work may start: about one day. */
const START_GATE_HOURS = 8;

export function resourceSchedule(
  input: ResourceScheduleInput,
): ResourceSchedule {
  return input.optimization === false
    ? allocateResourceSchedule(input)
    : optimizeResourceSchedule(input, allocateResourceSchedule);
}

/** The native monthly allocator: every candidate gets fresh reservation buckets. */
function allocateResourceSchedule(
  input: ResourceScheduleInput,
  allocationOrder?: readonly string[],
): ResourceSchedule {
  const { workforce, assumptions } = input;
  const unvalidatedOperations: NonNullable<
    ResourceSchedule["unvalidatedOperations"]
  > = [];
  const monthCount = (input.horizonYears ?? 5) * 12;
  const starts = Array.from({ length: monthCount + 1 }, (_, m) =>
    Date.UTC(
      fiscalCalendarYear(input.startYear, input.fiscalStartMonth),
      input.fiscalStartMonth - 1 + m,
      1,
    ),
  );
  const months = starts.slice(0, monthCount).map(iso),
    horizonEnd = iso(starts[monthCount] - day);
  // Last day of each month, formatted once: the placement loops compare
  // against it for every month of every initiative.
  const monthEnds = starts.slice(1).map((start) => iso(start - day));
  // The same few dates are read for every position, month and requirement;
  // read each once per calculation. Nothing outlives this call.
  const parsed = new Map<string, number>();
  const dateMs = (date: string) => {
    let value = parsed.get(date);
    if (value === undefined) parsed.set(date, (value = Date.parse(date)));
    return value;
  };
  const following = new Map<string, number>();
  const dayAfterMs = (date: string) => {
    let value = following.get(date);
    if (value === undefined)
      following.set(date, (value = Date.parse(nextDay(date))));
    return value;
  };
  const defaultProductiveHours =
    assumptions.productiveHours ?? workforce.defaultProductiveHours ?? null;
  // Active BAU per position, in its original order, looked up per month below.
  const activeBau = new Map<string, NonNullable<typeof workforce.bauWork>>();
  for (const b of workforce.bauWork ?? [])
    if (b.active && b.positionId)
      activeBau.set(b.positionId, [...(activeBau.get(b.positionId) ?? []), b]);
  const resources: ScheduleResource[] = workforce.positions
    .filter(
      (p) =>
        p.status !== "eliminated" &&
        (isDeliveryPosition(p) ||
          (workforce.bauWork ?? []).some(
            (b) => b.active && b.positionId === p.id,
          )),
    )
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((p) => {
      const member = input.members.find((m) => m.positionId === p.id);
      const resourceGate = input.resourceFunding?.[p.id];
      // Authorized vacancies are always in the plan but supply hours only from their
      // anticipated hiring date; other hires need an included scenario start.
      const authorizedFill =
        p.status === "vacant"
          ? (p.anticipatedFillDate ?? null)
          : p.status === "approved_future"
            ? (p.effectiveDate ?? p.anticipatedFillDate ?? null)
            : null;
      const hire =
        member?.included && member.startDate
          ? member.startDate
          : p.status === "vacant" || p.status === "approved_future"
            ? member?.included === false
              ? null
              : authorizedFill
            : null;
      const available =
        p.status === "filled"
          ? member?.included !== false
          : !!hire && resourceGate?.from !== null;
      const from =
        p.status === "filled"
          ? (member?.startDate ?? months[0])
          : (hire ?? horizonEnd);
      const hours =
        p.productiveHours === 0
          ? 0
          : (assumptions.positionHours[p.id] ??
            assumptions.productiveHours ??
            p.productiveHours ??
            workforce.defaultProductiveHours ??
            null);
      return {
        id: p.id,
        title: p.title,
        teamId: laborResourceId(p),
        status: p.status,
        productiveHours: hours,
        availableFrom: available ? from : null,
        availableThrough: member?.endDate ?? null,
        uncertainty:
          hours === null
            ? "Productive hours are unknown; configure the position or default before confirming capacity."
            : resourceGate?.from === null
              ? (resourceGate.message ??
                "Scenario staffing funding is unverified")
              : (p.status === "vacant" || p.status === "approved_future") &&
                  !hire
                ? "No anticipated fill date in Workforce; this vacancy supplies no hours."
                : p.status !== "filled" && member?.included && !member.startDate
                  ? "A selected proposed position requires a scenario hiring date."
                  : null,
        months: months.map((_, m) => {
          const lo = Math.max(starts[m], dateMs(from)),
            hi = Math.min(
              starts[m + 1],
              member?.endDate ? dayAfterMs(member.endDate) : starts[monthCount],
            );
          const fraction = available
            ? Math.max(0, hi - lo) / (starts[m + 1] - starts[m])
            : 0;
          const productive = ((p.fte * (hours ?? 0)) / 12) * fraction;
          // BAU belongs to the role, including vacant roles: unmet operational demand is visible.
          const operational =
            (activeBau.get(p.id) ?? []).reduce(
              (sum, b) => sum + operationalHoursInMonth(b, starts[m]),
              0,
            ) * assumptions.operationalMultiplier;
          return {
            productive,
            operational,
            allocated: 0,
            remaining: productive - operational,
            fte: p.fte * fraction,
          };
        }),
      };
    });
  // Pooled BAU remains demand even before the first position is staffed.
  const pooledBaseline: Record<string, number[]> = {};
  for (const work of workforce.bauWork ?? []) {
    if (!work.active || !work.teamId || work.positionId) continue;
    const pool = resources.filter((r) => r.teamId === work.teamId);
    const series = (pooledBaseline[work.teamId] ??= months.map(() => 0));
    for (let m = 0; m < monthCount; m++) {
      const hours =
        operationalHoursInMonth(work, starts[m]) *
        assumptions.operationalMultiplier;
      if (pool.length) applyOperations(pool, m, hours);
      else series[m] += hours;
    }
  }
  const byId = new Map(
    input.rows
      .filter((r) => r.kind === "initiative")
      .toSorted((a, b) => a.id.localeCompare(b.id))
      .map((r) => [r.id, r]),
  );
  const results = new Map<string, ScheduledImprovement>(),
    visiting = new Set<string>();
  const selected = new Set(input.selectedIds);
  const overrides = assumptions.improvements;
  const desiredEnd = (r: PlanningRow) =>
    (typeof r.values.endDate === "string" ? r.values.endDate : null) ??
    parsePeriod(
      typeof r.values.targetPeriod === "string" ? r.values.targetPeriod : null,
      input.fiscalStartMonth,
    )?.end ??
    "9999";
  const order = new Map(allocationOrder?.map((id, index) => [id, index]));
  const ordered = [...byId.values()]
    .filter((r) => selected.has(r.id))
    .sort((a, b) => {
      const committed = (r: PlanningRow) =>
        r.values.status === "in-progress" ||
        (committedWork(r.values) &&
          !!r.values.startDate &&
          !!r.values.endDate) ||
        overrides[r.id]?.fixed === true;
      return (
        Number(committed(b)) - Number(committed(a)) ||
        (allocationOrder
          ? (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity)
          : 0) ||
        (input.objectivePriorities
          ? (input.objectivePriorities[b.id] ??
              priorityRank(b.values.priority)) -
            (input.objectivePriorities[a.id] ?? priorityRank(a.values.priority))
          : 0) ||
        (input.objectiveGroups
          ? (input.objectiveGroups[a.id] ?? "~").localeCompare(
              input.objectiveGroups[b.id] ?? "~",
            )
          : 0) ||
        priorityRank(overrides[b.id]?.priority ?? b.values.priority) -
          priorityRank(overrides[a.id]?.priority ?? a.values.priority) ||
        // Equal priority: the earlier intended or desired completion goes first.
        desiredEnd(a).localeCompare(desiredEnd(b)) ||
        a.id.localeCompare(b.id)
      );
    });
  function schedule(id: string): ScheduledImprovement {
    const existing = results.get(id);
    if (existing) return existing;
    const row = byId.get(id)!;
    const imp = improvementFromRow(row),
      override = overrides[id];
    const member = input.members.find((m) => m.initiativeId === id);
    const fixed =
      override?.fixed === true ||
      (committedWork(row.values) && !!imp.startDate && !!imp.endDate);
    const r: ScheduledImprovement = {
      id,
      title: imp.title,
      state: "unscheduled",
      requestedStart: member?.startDate ?? imp.startDate,
      targetEnd:
        member?.endDate ??
        imp.endDate ??
        parsePeriod(imp.targetPeriod, input.fiscalStartMonth)?.end ??
        null,
      earliestStart: null,
      start: null,
      end: null,
      durationMonths: null,
      fixed,
      constraints: [],
      allocations: [],
      unmetHours: 0,
      unallocated: [],
      late: false,
      feasible: false,
    };
    const add = (
      type: ScheduleConstraint["type"],
      message: string,
      hours?: number,
    ) =>
      r.constraints.push({
        type,
        message,
        ...(hours == null ? {} : { hours }),
      });
    if (visiting.has(id)) {
      add(
        "invalid",
        "Circular initiative dependency; no feasible schedule calculated.",
      );
      return r;
    }
    if (imp.status === "completed") {
      r.state = "completed";
      r.start = imp.startDate;
      r.end = imp.endDate;
      r.feasible = true;
      results.set(id, r);
      return r;
    }
    if (override?.deferred || ["deferred", "cancelled"].includes(imp.status)) {
      r.state = "deferred";
      results.set(id, r);
      return r;
    }
    visiting.add(id);
    let earliest = maxDate(
      months[0],
      r.requestedStart,
      override?.earliestStart,
      fixed || imp.status === "in-progress" ? null : input.notBefore,
    );
    let blocked = false;
    for (const depId of [...imp.dependencyIds].sort()) {
      const dep = byId.get(depId);
      if (!dep || (!selected.has(depId) && dep.values.status !== "completed")) {
        add(
          "dependency",
          `Required initiative ${dep?.values.title ?? "not found"} is omitted or missing.`,
        );
        blocked = true;
        continue;
      }
      const d = schedule(depId);
      if (!d.end || (!d.feasible && !(input.strategic && d.conditional))) {
        add(
          d.constraints.some((c) => c.type === "invalid")
            ? "invalid"
            : "dependency",
          `Waits on ${d.title}, which is not scheduled to finish within the horizon.`,
        );
        blocked = true;
      } else {
        if (d.conditional) {
          r.conditional = true;
          add(
            "external",
            `Forecast depends on confirming resources for ${d.title}.`,
          );
        }
        const endMonth = months.findIndex(
          (date, m) => date <= d.end! && monthEnds[m] >= d.end!,
        );
        earliest = maxDate(
          earliest,
          endMonth >= 0 ? iso(starts[endMonth + 1]) : nextDay(d.end),
        );
      }
    }
    visiting.delete(id);
    const gate = input.funding[id];
    if (gate) {
      if (!gate.from) {
        add(
          "dependency",
          gate.message ?? "Required investment is unavailable.",
        );
        blocked = true;
      } else {
        earliest = maxDate(earliest, gate.from);
        if (gate.message) add("dependency", gate.message);
      }
    }
    r.earliestStart = earliest;
    const labor = improvementLabor(imp);
    const lines = row.teamEfforts?.length
      ? row.teamEfforts.map((e) => ({
          teamId: laborResourceId(e),
          positionId: e.positionId ?? null,
          hours: e.hours,
          // Per-line dates are a commitment; uncommitted work is placed by capacity.
          startDate: committedWork(row.values) ? e.startDate : null,
        }))
      : labor.lines.map((e) => ({ ...e, positionId: null, startDate: null }));
    if (labor.totalHours == null) {
      add("estimate", "Implementation effort has not been estimated.");
      blocked = true;
    }
    if (imp.status === "blocked") {
      add(
        "dependency",
        "Source initiative is blocked; resolve its recorded blockers before scheduling.",
      );
      blocked = true;
    }
    const requirements = lines
      .map((line) => {
        const pool = resources.filter((p) =>
          line.positionId && !input.strategic
            ? p.id === line.positionId && p.teamId === line.teamId
            : !!line.teamId && p.teamId === line.teamId,
        );
        const kind = line.teamId
          ? (input.resourceKinds?.[line.teamId] ??
            assumptions.teamKinds[line.teamId])
          : null;
        const external =
          !!line.teamId &&
          (kind === "external" ||
            kind === "vendor" ||
            (!pool.length && kind !== "managed") ||
            (input.strategic &&
              pool.length > 0 &&
              pool.every((p) => p.productiveHours === null)));
        const assignment = !line.teamId || (!pool.length && !external);
        const label = line.teamId?.startsWith("pillar:")
          ? laborUnitLabel(
              { pillarId: line.teamId.slice(7) },
              [],
              workforce.pillars,
            )
          : laborUnitLabel({ teamId: line.teamId }, workforce.teams ?? []);
        if (external)
          add(
            "external",
            `${kind === "vendor" ? "Vendor" : label}: participation needs coordination; external completion is not confirmed.`,
          );
        else if (assignment)
          add(
            "assignment",
            line.teamId
              ? `${label}: assign an internal delivery position.`
              : "Assign an internal delivery team or position.",
          );
        for (const p of pool)
          if (p.uncertainty && line.positionId) {
            add(
              input.resourceFunding?.[p.id]?.from === null
                ? "funding"
                : "capacity",
              `${p.title}: ${p.uncertainty}`,
            );
            blocked = true;
          }
        return {
          pool: external || assignment ? [] : pool,
          teamId: line.teamId,
          external,
          assignment,
          from: line.startDate,
          hours: line.hours * (override?.effortMultiplier ?? 1),
        };
      })
      .sort((a, b) => a.pool.length - b.pool.length);
    r.unmetHours = requirements.reduce((sum, l) => sum + l.hours, 0);
    const explicitPositions = (
      (row.values.positionIds as string[]) ?? []
    ).filter((pid) => !row.teamEfforts?.some((e) => e.positionId === pid));
    for (const pid of explicitPositions.filter(
      (pid) =>
        !input.strategic ||
        input.collaboratorPositions?.some((p) => p.id === pid),
    ))
      if (input.collaboratorPositions?.some((p) => p.id === pid)) {
        add(
          "external",
          `${input.collaboratorPositions.find((p) => p.id === pid)!.title}: participation needs coordination; external completion is not confirmed.`,
        );
      } else if (
        !resources.some(
          (p) => p.id === pid && p.months.some((m) => m.productive > 0),
        )
      ) {
        add(
          "capacity",
          `Required position ${workforce.positions.find((p) => p.id === pid)?.title ?? "Unassigned role"} has no available staffing assumption.`,
        );
        blocked = true;
      } else {
        earliest = maxDate(
          earliest,
          resources.find((p) => p.id === pid)?.availableFrom,
        );
      }
    r.earliestStart = earliest;
    if (r.targetEnd && r.requestedStart && r.targetEnd < r.requestedStart) {
      add("invalid", "Requested completion precedes requested start.");
      blocked = true;
    }
    if (fixed && (!r.requestedStart || !r.targetEnd)) {
      add(
        "invalid",
        "A fixed commitment requires both start and completion dates.",
      );
      blocked = true;
    }
    if (blocked) {
      r.unallocated = requirements.map((l) => ({
        teamId: l.teamId,
        hours: l.hours,
        reason: l.external
          ? "external"
          : l.assignment
            ? "assignment"
            : "blocked",
      }));
      if (fixed)
        add(
          "commitment",
          "Fixed commitment cannot be validated against its dependencies, funding or estimates.",
        );
      results.set(id, r);
      return r;
    }
    if (
      fixed &&
      (maxDate(r.requestedStart, months[0]) < earliest ||
        (gate?.until && r.targetEnd! > gate.until))
    ) {
      add(
        "commitment",
        `Fixed window conflicts with earliest eligible start ${earliest} or verified funding coverage.`,
      );
      r.unallocated = requirements.map((l) => ({
        teamId: l.teamId,
        hours: l.hours,
        reason: "blocked" as const,
      }));
      results.set(id, r);
      return r;
    }
    // A committed window that closes before the horizon opens has no month to use;
    // say so instead of reporting a capacity shortfall.
    if (fixed && r.targetEnd! < months[0]) {
      add(
        "horizon",
        `Committed finish ${r.targetEnd} is before the plan starts (${months[0]}). Mark it completed or move its dates into the plan.`,
      );
      r.unallocated = requirements.map((l) => ({
        teamId: l.teamId,
        hours: l.hours,
        reason: "blocked" as const,
      }));
      results.set(id, r);
      return r;
    }
    // Optional start gate: hold the whole initiative, including other teams'
    // work, until every gated team it needs has time. Started work is exempt.
    if (input.startGate && !fixed && imp.status !== "in-progress") {
      const gated = requirements.filter(
        (l) =>
          !!l.teamId &&
          !l.external &&
          l.hours > 1e-6 &&
          input.startGate!.teamIds.includes(l.teamId),
      );
      const needs = [...new Set(gated.map((l) => l.teamId))].map((teamId) => {
        const teamLines = gated.filter((l) => l.teamId === teamId);
        return {
          teamId,
          pool: teamLines[0].pool,
          hours: teamLines.reduce((sum, l) => sum + l.hours, 0),
        };
      });
      const ready = (need: (typeof needs)[number], m: number) =>
        need.pool.reduce(
          (sum, p) => sum + Math.max(0, p.months[m].remaining),
          0,
        ) >=
        Math.min(need.hours, START_GATE_HOURS) - 1e-6;
      const open = months
        .map((_, m) => m)
        .filter(
          (m) =>
            monthEnds[m] >= earliest &&
            (!gate?.until || months[m] <= gate.until),
        );
      const first = open.find((m) => needs.every((need) => ready(need, m)));
      if (needs.length && first === undefined) {
        // Name the teams with no time at all; otherwise no month suits them all.
        const never = needs.filter((need) => !open.some((m) => ready(need, m)));
        const short = new Set(
          (never.length ? never : needs).map((need) => need.teamId),
        );
        r.waitingFor = input.startGate.label;
        add(
          "capacity",
          `${input.startGate.label} has no time to start this within the planning horizon.`,
        );
        r.unallocated = requirements.map((l) => ({
          teamId: l.teamId,
          hours: l.hours,
          reason: l.external
            ? "external"
            : l.assignment
              ? "assignment"
              : short.has(l.teamId)
                ? "capacity"
                : "blocked",
        }));
        results.set(id, r);
        return r;
      }
      if (needs.length) {
        earliest = maxDate(earliest, months[first!]);
        r.earliestStart = earliest;
      }
    }
    const eligible = months
      .map((_, m) => m)
      .filter(
        (m) =>
          monthEnds[m] >= earliest &&
          (!gate?.until || months[m] <= gate.until) &&
          (!fixed || months[m] <= r.targetEnd!),
      );
    for (const requirement of requirements) {
      if (requirement.external || requirement.assignment) {
        r.unallocated!.push({
          teamId: requirement.teamId,
          hours: requirement.hours,
          reason: requirement.external ? "external" : "assignment",
        });
        continue;
      }
      let left = requirement.hours;
      const totalWeight = eligible.reduce(
        (sum, m) =>
          sum +
          Math.max(
            0,
            Math.min(
              starts[m + 1],
              fixed ? dayAfterMs(r.targetEnd!) : starts[m + 1],
            ) - Math.max(starts[m], dateMs(earliest)),
          ) /
            (starts[m + 1] - starts[m]),
        0,
      );
      for (const m of eligible) {
        if (left <= 1e-7) break;
        const fraction =
          Math.max(
            0,
            Math.min(
              starts[m + 1],
              fixed ? dayAfterMs(r.targetEnd!) : starts[m + 1],
            ) - Math.max(starts[m], dateMs(earliest)),
          ) /
          (starts[m + 1] - starts[m]);
        let wanted =
          fixed && totalWeight > 0
            ? (requirement.hours * fraction) / totalWeight
            : left;
        for (const p of requirement.pool) {
          const bucket = p.months[m];
          const availableLo = Math.max(
            starts[m],
            p.availableFrom ? dateMs(p.availableFrom) : starts[m + 1],
          );
          const availableHi = Math.min(
            starts[m + 1],
            p.availableThrough ? dayAfterMs(p.availableThrough) : starts[m + 1],
          );
          const allowedLo = Math.max(
            availableLo,
            dateMs(earliest),
            requirement.from ? dateMs(requirement.from) : starts[m],
          );
          const allowedHi = Math.min(
            availableHi,
            fixed ? dayAfterMs(r.targetEnd!) : availableHi,
            gate?.until ? dayAfterMs(gate.until) : availableHi,
          );
          const share =
            availableHi > availableLo
              ? Math.max(0, allowedHi - allowedLo) / (availableHi - availableLo)
              : 0;
          const take = Math.min(wanted, Math.max(0, bucket.remaining) * share);
          if (take > 1e-7) {
            r.allocations.push({ positionId: p.id, month: m, hours: take });
            bucket.allocated += take;
            bucket.remaining -= take;
            wanted -= take;
            left -= take;
          }
        }
        // Fixed demand is recorded even when it exceeds staffed capacity; it is never called feasible.
        if (fixed && wanted > 1e-7 && requirement.pool[0]) {
          const p = requirement.pool[0],
            bucket = p.months[m];
          r.allocations.push({ positionId: p.id, month: m, hours: wanted });
          bucket.allocated += wanted;
          bucket.remaining -= wanted;
          left -= wanted;
          add(
            "commitment",
            `${p.title}: fixed commitment exceeds monthly capacity.`,
            wanted,
          );
        }
      }
      if (left > 1e-6) {
        r.unallocated!.push({
          teamId: requirement.teamId,
          hours: left,
          reason: "capacity",
        });
        add(
          "capacity",
          `Insufficient ${requirement.pool.map((p) => p.title).join(" / ")} capacity within the planning horizon.`,
          left,
        );
      }
    }
    const allocated = r.allocations.reduce((sum, a) => sum + a.hours, 0);
    r.unmetHours = Math.max(0, r.unmetHours - allocated);
    const allocationMonths = r.allocations.map((a) => a.month);
    const first = allocationMonths.length
        ? Math.min(...allocationMonths)
        : null,
      last = allocationMonths.length ? Math.max(...allocationMonths) : null;
    const firstResourceDate =
      first == null
        ? null
        : r.allocations
            .filter((a) => a.month === first)
            .map(
              (a) =>
                resources.find((p) => p.id === a.positionId)?.availableFrom,
            )
            .filter((d): d is string => !!d)
            .sort()[0];
    r.start =
      first == null
        ? labor.totalHours === 0
          ? earliest
          : null
        : maxDate(months[first], earliest, firstResourceDate);
    r.internalStart = r.start;
    const managedUnmet = r.unallocated!.some(
      (l) => l.reason === "capacity" && l.hours > 1e-6,
    );
    r.internalScheduled =
      !managedUnmet && (r.allocations.length > 0 || labor.totalHours === 0);
    r.internalEnd = r.internalScheduled
      ? fixed
        ? r.targetEnd
        : last == null
          ? r.start
          : monthEnds[last]
      : null;
    if (
      input.strategic &&
      r.internalEnd &&
      !r.unallocated!.some((l) => l.reason !== "external" && l.hours > 1e-6) &&
      r.constraints.some((c) => c.type === "external")
    )
      r.conditional = true;
    r.end =
      input.strategic &&
      r.conditional &&
      r.internalEnd &&
      !r.unallocated!.some((l) => l.reason !== "external" && l.hours > 1e-6)
        ? r.internalEnd
        : r.unmetHours > 1e-6 ||
            r.constraints.some(
              (c) => c.type === "external" || c.type === "assignment",
            )
          ? null
          : r.internalEnd;
    const hasManagedWork = requirements.some(
      (l) => !l.external && !l.assignment && l.hours > 1e-6,
    );
    if (!r.end && !r.internalScheduled && hasManagedWork)
      add("horizon", "Internal work does not fit within the planning horizon.");
    r.state = r.end ? "scheduled" : "unscheduled";
    r.feasible =
      !!r.end &&
      !r.conditional &&
      !r.constraints.some((c) =>
        ["commitment", "invalid", "external", "assignment"].includes(c.type),
      );
    r.durationMonths =
      r.end && first != null && last != null ? last - first + 1 : null;
    r.late = !!r.targetEnd && (!r.end || r.end > r.targetEnd);
    if (r.late && (r.end || (!r.internalScheduled && hasManagedWork)))
      add(
        "target",
        `Requested completion ${r.targetEnd} is not achievable${r.end ? `; projected ${r.end}` : " within the horizon"}.`,
      );
    // Existing recurring improvement operation begins after completion, once per team.
    if (r.end && r.end > horizonEnd) {
      r.end = null;
      r.feasible = false;
      r.state = "unscheduled";
      add(
        "horizon",
        "Earliest eligible start is outside the planning horizon.",
      );
    }
    // Where implementation has internal dates but collaboration still prevents
    // delivery, ongoing demand is conditional. Keep it visible without assuming
    // a service start or crediting unverified modernization savings.
    const operations = improvementOperations(imp);
    if (!r.end && r.internalEnd) {
      for (const operation of operations.filter((l) => l.hours > 0)) {
        const owner = operation.teamId;
        const reason = !owner
          ? "assignment"
          : input.resourceKinds?.[owner] === "external"
            ? "external"
            : "pending";
        for (let m = 0; m < monthCount; m++)
          if (months[m] > r.internalEnd)
            unvalidatedOperations.push({
              improvementId: id,
              teamId: owner,
              month: m,
              hours: operation.hours * assumptions.operationalMultiplier,
              reason,
            });
      }
    }
    const completion = r.end;
    let operatingFailure = false;
    if (completion)
      for (const operation of operations.filter(
        (l) =>
          l.hours !== 0 && !(input.strategic && r.conditional && l.hours < 0),
      )) {
        const teamId = operation.teamId;
        const pool = teamId ? resources.filter((p) => p.teamId === teamId) : [];
        const needed = operation.hours * assumptions.operationalMultiplier;
        if (!pool.length) {
          if (needed > 0)
            for (let m = 0; m < monthCount; m++)
              if (months[m] > completion)
                unvalidatedOperations.push({
                  improvementId: id,
                  teamId,
                  month: m,
                  hours: needed,
                  reason:
                    teamId && input.resourceKinds?.[teamId] !== "managed"
                      ? "external"
                      : "assignment",
                });
          add(
            teamId && input.resourceKinds?.[teamId] !== "managed"
              ? "external"
              : "assignment",
            "Assign an operating owner for ongoing work or savings.",
          );
          operatingFailure = true;
          continue;
        }
        let shortfall = 0;
        for (let m = 0; m < monthCount; m++)
          if (months[m] > completion) {
            // New operations cannot displace implementation already reserved.
            // Keep unmet demand explicit, rather than creating negative capacity.
            const unmet = applyOperations(pool, m, needed, false);
            if (unmet > 1e-6) {
              shortfall = Math.max(shortfall, unmet);
              unvalidatedOperations.push({
                improvementId: id,
                teamId,
                month: m,
                hours: unmet,
                reason: "pending",
              });
            }
          }
        if (shortfall > 1e-6) {
          add(
            "capacity",
            "Ongoing operations after go-live exceed the team's remaining monthly capacity.",
            shortfall,
          );
          operatingFailure = true;
        }
      }
    if (operatingFailure && input.strategic) {
      // Implementation has finished; operating capacity still needs confirmation.
      // Keep its forecast date without claiming supported ongoing delivery.
      r.conditional = true;
      r.feasible = false;
    } else if (operatingFailure) {
      r.end = null;
      r.feasible = false;
      r.state = "unscheduled";
      r.late = !!r.targetEnd;
    }
    results.set(id, r);
    return r;
  }
  // Completed work's ongoing operations are deducted before discretionary work.
  for (const row of byId.values())
    if (row.values.status === "completed") {
      for (const operation of improvementOperations(improvementFromRow(row))) {
        const teamId = operation.teamId;
        const pool = teamId ? resources.filter((p) => p.teamId === teamId) : [];
        const hours = operation.hours * assumptions.operationalMultiplier;
        for (let m = 0; m < monthCount; m++) {
          if (pool.length) applyOperations(pool, m, hours);
          else if (hours > 0)
            unvalidatedOperations.push({
              improvementId: row.id,
              teamId,
              month: m,
              hours,
              reason:
                teamId && input.resourceKinds?.[teamId] !== "managed"
                  ? "external"
                  : "assignment",
            });
        }
      }
    }
  const baselineOperational: Record<string, number[]> = { ...pooledBaseline };
  for (const resource of resources) {
    const key = resource.teamId ?? "";
    const series = (baselineOperational[key] ??= months.map(() => 0));
    resource.months.forEach((m, i) => (series[i] += m.operational));
  }
  if (input.strategic) {
    // Redistribute existing BAU without copying it onto simulated positions.
    for (const team of new Set(resources.map((r) => r.teamId))) {
      const pool = resources.filter((r) => r.teamId === team);
      for (let m = 0; m < monthCount; m++) {
        const total = pool.reduce((n, r) => n + r.months[m].operational, 0);
        for (const r of pool) {
          r.months[m].operational = 0;
          r.months[m].remaining = r.months[m].productive;
        }
        applyOperations(pool, m, total);
      }
    }
  }
  for (const row of ordered) schedule(row.id);
  const result: ResourceSchedule = {
    version: 1,
    start: months[0],
    end: horizonEnd,
    months,
    defaultProductiveHours,
    resources,
    unvalidatedOperations,
    requirements: {
      baselineOperational,
      resourceKinds: {
        ...Object.fromEntries(
          Object.keys(pooledBaseline).map((id) => [id, "managed" as const]),
        ),
        ...input.resourceKinds,
      },
      operations: [...byId.values()]
        .filter(
          (row) =>
            selected.has(row.id) &&
            !["completed", "cancelled", "deferred"].includes(
              String(row.values.status),
            ),
        )
        .flatMap((row) =>
          improvementOperations(improvementFromRow(row))
            .filter((line) => line.hours > 0)
            .map((line) => ({
              teamId: line.teamId,
              hoursPerMonth: line.hours * assumptions.operationalMultiplier,
            })),
        ),
    },
    improvements: [...results.values()]
      .filter((i) => selected.has(i.id))
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
  result.resourceRequirements = planResourceRequirements(result);
  return result;
}
