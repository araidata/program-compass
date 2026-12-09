import {
  planningWorkforce,
  defaultPlanningBoundary,
} from "./planning-boundary";
import { laborResourceId } from "./labor";
import {
  improvementLabor,
  quarterOf,
  teamPlans,
  type ImprovementInput,
  type ImprovementPlan,
} from "./improvements";
import type { ResourceSchedule } from "./resource-schedule";
import { teamCapacity } from "./team-capacity";
import type { WorkforceData } from "./workforce";

/**
 * Team capacity aligned to the Roadmap timeline, month by month, so any
 * column (year or quarter) sums the same months the bars above it cover.
 * Nothing here changes a record; it only re-expresses existing figures.
 */
export type CapacityWork = { id: string; title: string; hours: number[] };
export type CapacityPosition = {
  id: string;
  title: string;
  available: (number | null)[];
  /** Null where work is assigned to the team rather than to a position. */
  planned: number[] | null;
};
export type CapacityLane = {
  id: string;
  name: string;
  /** Hours free for improvements each month; null where capacity is unknown. */
  available: (number | null)[];
  /** Improvement hours placed in each month. */
  planned: number[];
  work: CapacityWork[];
  positions: CapacityPosition[];
  /** Upkeep of finished improvements taken from free hours, per month. */
  recurring: number[];
  /** Improvement hours for this team that have no dates in the window. */
  undatedHours: number;
};
export type CapacityView = {
  /** First day of each month, ISO yyyy-mm-dd. */
  months: string[];
  lanes: CapacityLane[];
  /** How planned hours were placed, in plain words. */
  basis: string;
  hoursPerFte: number | null;
};

const day = 86400000;
const iso = (n: number) => new Date(n).toISOString().slice(0, 10);
const time = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`);
const closed = new Set(["completed", "cancelled", "deferred"]);

export function horizonMonths(
  startYear: number,
  fiscalStartMonth: number,
  count = 60,
) {
  return Array.from({ length: count }, (_, m) =>
    iso(Date.UTC(startYear, fiscalStartMonth - 1 + m, 1)),
  );
}

/** Hours spread evenly by day across an inclusive date range, per month. */
export function spreadAcrossMonths(
  hours: number,
  start: string,
  end: string,
  months: string[],
) {
  const s = time(start);
  const e = time(end) + day;
  const out = months.map(() => 0);
  if (!(e > s) || !hours) return out;
  months.forEach((m, i) => {
    const lo = Math.max(s, time(m));
    const next = months[i + 1]
      ? time(months[i + 1])
      : Date.UTC(
          Number(m.slice(0, 4)),
          Number(m.slice(5, 7)), // next month (0-based + 1)
          1,
        );
    const hi = Math.min(e, next);
    if (hi > lo) out[i] = (hours * (hi - lo)) / (e - s);
  });
  return out;
}

const firstMonth = (series: number[]) => {
  const i = series.findIndex((v) => v > 0);
  return i < 0 ? Infinity : i;
};
const add = (a: number[], b: number[]) => a.map((v, i) => v + (b[i] ?? 0));
const teamLabel = (label: string) => label.split(" · ").pop() ?? label;

/**
 * Enterprise view: planned hours follow each bar's dates (committed, then
 * forecast, then desired). Free hours are each team's improvement capacity
 * for the fiscal year (filled positions × productive hours − operational
 * work − recurring workload), the same figure the demand table uses.
 */
export function enterpriseCapacity(input: {
  items: {
    id: string;
    title: string;
    start: string | null;
    end: string | null;
    improvement: ImprovementInput;
  }[];
  improvements: ImprovementInput[];
  plan: Pick<
    ImprovementPlan,
    | "teams"
    | "forecasts"
    | "fiscalStartMonth"
    | "defaultHoursPerFte"
    | "firstFy"
  >;
  /** Supplies the positions behind each team's free hours. */
  workforce?:
    | (Pick<WorkforceData, "positions" | "bauWork" | "defaultProductiveHours"> &
        Partial<
          Pick<
            WorkforceData,
            "pillars" | "teams" | "departments" | "configuration"
          >
        >)
    | null;
  startYear: number;
  /** Month the timeline's first column starts; fiscal years still follow the plan. */
  timelineStartMonth?: number;
  horizonYears?: number;
}): CapacityView {
  const sourceWorkforce = input.workforce
    ? {
        ...input.workforce,
        pillars: input.workforce.pillars ?? [],
        ownership: [],
      }
    : null;
  const workforce = sourceWorkforce
    ? planningWorkforce(
        sourceWorkforce,
        defaultPlanningBoundary(sourceWorkforce),
      )
    : null;
  const fsm = input.plan.fiscalStartMonth;
  const months = horizonMonths(
    input.startYear,
    input.timelineStartMonth ?? fsm,
    (input.horizonYears ?? 5) * 12,
  );
  const firstFy = Math.floor(quarterOf(months[0], fsm) / 4);
  const yearly = teamPlans({
    improvements: input.improvements,
    teams: input.plan.teams,
    forecasts: input.plan.forecasts,
    firstFy,
    years: input.horizonYears ?? 5,
    fiscalStartMonth: fsm,
    defaultHoursPerFte: input.plan.defaultHoursPerFte,
  });
  const lanes = input.plan.teams.map((team) => {
    const years = yearly.find((t) => t.id === team.id)?.years ?? [];
    const yearOf = (m: string) =>
      years.find((y) => y.fy === Math.floor(quarterOf(m, fsm) / 4));
    const available = months.map((m) => {
      const free = yearOf(m)?.available;
      return free == null ? null : free / 12;
    });
    const recurring = months.map((m) => (yearOf(m)?.recurring ?? 0) / 12);
    // Same base year and rule as the team figure: filled positions only.
    const positions: CapacityPosition[] = workforce
      ? teamCapacity(
          team,
          {
            positions: workforce.positions.map((p) => ({
              ...p,
              teamId: laborResourceId(p),
            })),
            bauWork: workforce.bauWork ?? [],
            efforts: [],
            defaultProductiveHours: workforce.defaultProductiveHours ?? null,
          },
          input.plan.firstFy,
        )
          .roles.filter((r) => r.filled)
          .map((r) => ({
            id: r.positionId,
            title: r.title,
            available: months.map(() => r.availableHours / 12),
            planned: null,
          }))
      : [];
    const work: CapacityWork[] = [];
    let undatedHours = 0;
    for (const item of input.items) {
      if (closed.has(item.improvement.status)) continue;
      const hours = improvementLabor(item.improvement)
        .lines.filter((l) => l.teamId === team.id)
        .reduce((s, l) => s + l.hours, 0);
      if (!hours) continue;
      if (!item.start || !item.end) {
        undatedHours += hours;
        continue;
      }
      const series = spreadAcrossMonths(hours, item.start, item.end, months);
      if (series.some((v) => v > 0))
        work.push({ id: item.id, title: item.title, hours: series });
    }
    return {
      id: team.id,
      name: teamLabel(team.name),
      available,
      planned: work.reduce(
        (s, w) => add(s, w.hours),
        months.map(() => 0),
      ),
      work: work.sort((a, b) => firstMonth(a.hours) - firstMonth(b.hours)),
      positions,
      recurring,
      undatedHours,
    };
  });
  return {
    months,
    lanes,
    basis:
      "Planned hours follow the bar dates above. Free hours are filled positions × productive hours, less operational and recurring work.",
    hoursPerFte: input.plan.defaultHoursPerFte,
  };
}

/** Scenario view: the calculated schedule's own monthly allocations. */
export function scheduleCapacity(
  schedule: Pick<
    ResourceSchedule,
    "months" | "resources" | "improvements" | "defaultProductiveHours"
  >,
  teamName: (teamId: string | null) => string,
): CapacityView {
  const { months } = schedule;
  const zero = () => months.map(() => 0);
  const laneOf = new Map(schedule.resources.map((r) => [r.id, r.teamId]));
  const ids = [...new Set(schedule.resources.map((r) => r.teamId))];
  const lanes = ids.map((teamId) => {
    const members = schedule.resources.filter((r) => r.teamId === teamId);
    const positions = members.map((r) => ({
      id: r.id,
      title: r.title,
      available: r.months.map((m) =>
        r.productiveHours === null ? null : m.productive - m.operational,
      ),
      planned: r.months.map((m) => m.allocated),
    }));
    const work = schedule.improvements
      .map((i) => {
        const hours = zero();
        for (const a of i.allocations)
          if (laneOf.get(a.positionId) === teamId && a.month < months.length)
            hours[a.month] += a.hours;
        return { id: i.id, title: i.title, hours };
      })
      .filter((w) => w.hours.some((v) => v > 0));
    return {
      id: teamId ?? "unassigned",
      name: teamName(teamId),
      available: months.map((_, i) =>
        positions.some((p) => p.available[i] === null)
          ? null
          : positions.reduce((sum, p) => sum + (p.available[i] ?? 0), 0),
      ),
      planned: positions.reduce((s, p) => add(s, p.planned), zero()),
      work: work.sort((a, b) => firstMonth(a.hours) - firstMonth(b.hours)),
      positions,
      recurring: zero(),
      undatedHours: 0,
    };
  });
  return {
    months,
    lanes,
    basis:
      "Planned hours are this scenario's calculated allocations. Free hours are productive hours less operational work.",
    hoursPerFte: schedule.defaultProductiveHours,
  };
}

/** Sums a monthly series over a column; unknown if any month is unknown. */
export function columnTotal(
  series: (number | null)[],
  months: string[],
  from: number,
  to: number,
) {
  let total = 0;
  let seen = false;
  for (let i = 0; i < months.length; i++) {
    const t = time(months[i]);
    if (t < from || t >= to) continue;
    seen = true;
    const v = series[i];
    if (v == null) return null;
    total += v;
  }
  return seen ? total : null;
}

export type Load = "idle" | "light" | "steady" | "full" | "over" | "unknown";
/** Planned share of free hours, with a tone that never relies on colour alone. */
export function loadOf(planned: number, available: number | null) {
  if (available == null) return { pct: null, load: "unknown" as Load };
  if (available <= 0)
    return planned > 0
      ? { pct: null, load: "over" as Load }
      : { pct: null, load: "idle" as Load };
  const pct = planned / available;
  const load: Load =
    planned === 0
      ? "idle"
      : pct > 1.15
        ? "over"
        : pct > 1
          ? "full"
          : pct > 0.85
            ? "steady"
            : "light";
  return { pct, load };
}

export type CapacityShortfall = {
  id: string;
  name: string;
  /** Planned improvement hours above free hours in the worst fiscal year. */
  hours: number;
  fte: number | null;
  /** Ending-year fiscal label of that year, e.g. "FY2028". */
  year: string;
};

/** Teams whose planned improvement hours exceed their free hours in some fiscal
 * year of the view, worst first. Years with unknown capacity are skipped, never
 * treated as a shortfall. Fiscal years are consecutive 12-month blocks from the
 * view's first month and take the calendar year in which they end. */
export function capacityShortfalls(view: CapacityView): CapacityShortfall[] {
  const years: { from: number; to: number; label: string }[] = [];
  for (let i = 0; i + 12 <= view.months.length; i += 12)
    years.push({
      from: time(view.months[i]),
      to: time(view.months[i + 11]) + 28 * day,
      label: `FY${view.months[i + 11].slice(0, 4)}`,
    });
  return view.lanes
    .flatMap((lane) => {
      let worst: { hours: number; year: string } | null = null;
      for (const y of years) {
        const free = columnTotal(lane.available, view.months, y.from, y.to);
        if (free == null) continue;
        const short =
          (columnTotal(lane.planned, view.months, y.from, y.to) ?? 0) - free;
        if (short > 0.5 && (!worst || short > worst.hours))
          worst = { hours: short, year: y.label };
      }
      return worst
        ? [
            {
              id: lane.id,
              name: lane.name,
              hours: worst.hours,
              fte: view.hoursPerFte ? worst.hours / view.hoursPerFte : null,
              year: worst.year,
            },
          ]
        : [];
    })
    .sort((a, b) => b.hours - a.hours);
}
