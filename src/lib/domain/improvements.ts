import { laborResourceId } from "./labor";
/**
 * Improvement planning: the single source of derived labor, cost, readiness,
 * capacity and schedule figures. UI components and loaders call these functions
 * and never recompute totals themselves.
 *
 * An Improvement is stored as an `Initiative` record; a deficiency is a
 * `PlanningIssue`; a technology requirement is a `Technology` record.
 */
import { z } from "zod";
import { additionalFte } from "./team-capacity";

/* ------------------------------------------------------------------ */
/* Vocabularies                                                        */
/* ------------------------------------------------------------------ */

export const improvementStatuses = [
  "proposed",
  "planned",
  "in-progress",
  "blocked",
  "completed",
  "deferred",
  "cancelled",
] as const;
export type ImprovementStatus = (typeof improvementStatuses)[number];
export const statusLabels: Record<string, string> = {
  proposed: "Proposed",
  planned: "Planned",
  "in-progress": "In progress",
  blocked: "Blocked",
  completed: "Completed",
  deferred: "Deferred",
  cancelled: "Cancelled",
};
/**
 * One status for the user: the investment decision is folded in. "Approved" is shown
 * only when the stored investment decision establishes approval; "Planned" alone
 * never implies it. Stored fields (status, investmentState) are unchanged.
 */
export const improvementStages = [
  "proposed",
  "planned",
  "approved",
  "in-progress",
  "blocked",
  "completed",
  "deferred",
  "cancelled",
] as const;
export const stageLabels: Record<string, string> = {
  ...statusLabels,
  approved: "Approved",
};
export function improvementStage(v: {
  status?: unknown;
  investmentState?: unknown;
}): string {
  const status = String(v.status ?? "proposed");
  return (status === "proposed" || status === "planned") &&
    v.investmentState === "approved"
    ? "approved"
    : status;
}
/** Stored fields for a chosen status; other statuses keep the investment decision. */
export function stagePatch(stage: string): {
  status: string;
  investmentState?: string;
} {
  if (stage === "approved")
    return { status: "planned", investmentState: "approved" };
  if (stage === "proposed" || stage === "planned")
    return { status: stage, investmentState: "proposed" };
  return { status: stage };
}
/**
 * Committed dates bind the schedule only for committed work: in progress, completed,
 * or approved. Dates on proposed or planned work are kept but treated as desired.
 */
export function committedWork(v: {
  status?: unknown;
  investmentState?: unknown;
}) {
  return ["approved", "in-progress", "completed"].includes(improvementStage(v));
}

/** Statuses that place no further implementation demand on teams. */
export const closedStatuses = new Set(["completed", "deferred", "cancelled"]);

/** Existing initiative convention: 5 is the highest priority. */
export const priorityLabels: Record<number, string> = {
  5: "Critical",
  4: "High",
  3: "Moderate",
  2: "Low",
  1: "Very low",
};
/** Capability planning priority → improvement priority used when creating rows. */
export function priorityFromCapability(
  value: string | null | undefined,
): number | null {
  return (
    { Critical: 5, High: 4, Moderate: 3, Low: 2 }[String(value ?? "")] ?? null
  );
}
/** Sort key: unset priority ranks below 1. */
export const priorityRank = (p: unknown) =>
  p === null || p === undefined || p === "" ? 0 : Number(p);

export const deficiencyStatuses = [
  "open",
  "in-progress",
  "resolved",
  "deferred",
] as const;
export const deficiencyStatusLabels: Record<string, string> = {
  open: "Open",
  "in-progress": "Remediation under way",
  resolved: "Resolved",
  deferred: "Risk accepted",
};
export const deficiencyRisks = [
  "Critical",
  "High",
  "Moderate",
  "Low",
  "Not Assessed",
] as const;

/* ------------------------------------------------------------------ */
/* Periods (fiscal quarters and years)                                 */
/* ------------------------------------------------------------------ */

/**
 * Quarters are fiscal: "Q1 2027" is the first quarter of FY2027, and FY2027 ends
 * in calendar 2027. With a January fiscal start these equal calendar quarters.
 * Quarter indexes are absolute (`fy * 4 + quarter - 1`) so they compare directly.
 */
export type Period = {
  label: string;
  start: string;
  end: string;
  startQ: number;
  endQ: number;
};

const pad = (n: number) => String(n).padStart(2, "0");
function monthStart(year: number, month0: number) {
  const y = year + Math.floor(month0 / 12);
  const m = ((month0 % 12) + 12) % 12;
  return { y, m };
}
function iso(year: number, month0: number, day = 1) {
  const { y, m } = monthStart(year, month0);
  return `${y}-${pad(m + 1)}-${pad(day)}`;
}
function lastDay(year: number, month0: number) {
  const { y, m } = monthStart(year, month0);
  return new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
}
/** First month (0-based, relative to calendar `fy`) of fiscal year `fy`. */
/** Calendar year in which fiscal year `fy` (labelled by its ending year) begins. */
export const fiscalCalendarYear = (fy: number, fiscalStartMonth: number) =>
  fiscalStartMonth === 1 ? fy : fy - 1;
/** First day (ISO) of fiscal year `fy`, labelled by its ending year. */
export const fiscalYearStartIso = (fy: number, fiscalStartMonth: number) =>
  `${fiscalCalendarYear(fy, fiscalStartMonth)}-${String(fiscalStartMonth).padStart(2, "0")}-01`;
/** Absolute month index (year × 12 + month0) of the first month of fiscal year `fy`. */
export const fiscalYearFirstMonth = (fy: number, fiscalStartMonth: number) =>
  fiscalCalendarYear(fy, fiscalStartMonth) * 12 + fiscalStartMonth - 1;
function fyStart(fy: number, fiscalStartMonth: number) {
  return fiscalStartMonth === 1
    ? { year: fy, month0: 0 }
    : { year: fy - 1, month0: fiscalStartMonth - 1 };
}
export function quarterPeriod(index: number, fiscalStartMonth = 1): Period {
  const fy = Math.floor(index / 4);
  const q = index - fy * 4;
  const s = fyStart(fy, fiscalStartMonth);
  const m0 = s.month0 + q * 3;
  const endM = m0 + 2;
  return {
    label: `Q${q + 1} ${fy}`,
    start: iso(s.year, m0),
    end: iso(s.year, endM, lastDay(s.year, endM)),
    startQ: index,
    endQ: index,
  };
}
export function fiscalYearPeriod(fy: number, fiscalStartMonth = 1): Period {
  const first = quarterPeriod(fy * 4, fiscalStartMonth);
  const last = quarterPeriod(fy * 4 + 3, fiscalStartMonth);
  return {
    label: `FY${fy}`,
    start: first.start,
    end: last.end,
    startQ: fy * 4,
    endQ: fy * 4 + 3,
  };
}
/** Absolute fiscal quarter index containing an ISO date. */
export function quarterOf(date: string, fiscalStartMonth = 1) {
  const year = Number(date.slice(0, 4));
  const month0 = Number(date.slice(5, 7)) - 1;
  const offset = (month0 - (fiscalStartMonth - 1) + 12) % 12;
  const fy =
    fiscalStartMonth === 1 || month0 < fiscalStartMonth - 1 ? year : year + 1;
  return fy * 4 + Math.floor(offset / 3);
}
/** Fiscal year containing an ISO date, labelled by its ending year (Oct 2026 starts FY2027). */
export const fiscalYearOf = (date: string, fiscalStartMonth = 1) =>
  Math.floor(quarterOf(date, fiscalStartMonth) / 4);
export const quarterLabel = (index: number) =>
  `Q${(index % 4) + 1} ${Math.floor(index / 4)}`;

/** Accepts "Q1 2027", "Q1 FY2027", "2027 Q1", "FY2028", "FY 2028" or an ISO date. */
export function parsePeriod(
  text: string | null | undefined,
  fiscalStartMonth = 1,
): Period | null {
  const value = String(text ?? "")
    .trim()
    .toUpperCase();
  if (!value) return null;
  let m = value.match(/^Q([1-4])\s*(?:FY\s*)?(\d{4})$/);
  if (!m) {
    const alt = value.match(/^(?:FY\s*)?(\d{4})\s*Q([1-4])$/);
    if (alt) m = [alt[0], alt[2], alt[1]] as RegExpMatchArray;
  }
  if (m)
    return quarterPeriod(Number(m[2]) * 4 + Number(m[1]) - 1, fiscalStartMonth);
  const fy = value.match(/^FY\s*(\d{4})$/);
  if (fy) return fiscalYearPeriod(Number(fy[1]), fiscalStartMonth);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const q = quarterOf(value, fiscalStartMonth);
    return { ...quarterPeriod(q, fiscalStartMonth), end: value };
  }
  return null;
}
export function normalizePeriod(
  text: string | null | undefined,
  fiscalStartMonth = 1,
) {
  const p = parsePeriod(text, fiscalStartMonth);
  return p && !/^\d{4}-/.test(String(text).trim()) ? p.label : null;
}
/**
 * Selectable periods from the current quarter: quarters through the next
 * fiscal year, then whole fiscal years.
 */
export function periodOptions(fromQ: number, years = 6) {
  const firstFy = Math.floor(fromQ / 4);
  const out: string[] = [];
  for (let fy = firstFy; fy < firstFy + years; fy++) {
    if (fy < firstFy + 2)
      for (let q = Math.max(fy * 4, fromQ); q < fy * 4 + 4; q++)
        out.push(quarterLabel(q));
    out.push(`FY${fy}`);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Labor                                                               */
/* ------------------------------------------------------------------ */

export type LaborLine = { teamId: string | null; role: string; hours: number };
export type LaborBasis = "breakdown" | "team" | "hours-only" | "none";
export type Labor = {
  lines: LaborLine[];
  basis: LaborBasis;
  /** Null means not estimated, which is different from zero. */
  totalHours: number | null;
  /** True only when every line names a role. */
  rolesDetermined: boolean;
};
export type LaborSource = {
  teamId?: string | null;
  effortHours?: number | null;
  teamEfforts?: {
    teamId: string | null;
    pillarId?: string | null;
    role?: string;
    hours: number;
    recurringHoursPerMonth?: number | null;
  }[];
};
/** Detailed monthly demand replaces the legacy owner summary, including zero. */
export function improvementOperations(
  source: LaborSource & { recurringHoursPerMonth?: number | null },
) {
  const efforts = source.teamEfforts ?? [];
  const lines = efforts.some((e) => e.recurringHoursPerMonth != null)
    ? efforts
        .filter((e) => e.recurringHoursPerMonth != null)
        .map((e) => ({
          teamId: laborResourceId(e),
          hours: e.recurringHoursPerMonth!,
        }))
    : source.recurringHoursPerMonth == null
      ? []
      : [
          {
            teamId: source.teamId ?? null,
            hours: source.recurringHoursPerMonth,
          },
        ];
  const totals = new Map<string | null, number>();
  for (const line of lines)
    totals.set(line.teamId, (totals.get(line.teamId) ?? 0) + line.hours);
  return [...totals].map(([teamId, hours]) => ({ teamId, hours }));
}
/**
 * A detailed breakdown replaces the summary estimate; the two are never added.
 * A team-level estimate is used as-is without inventing role allocations.
 */
export function improvementLabor(source: LaborSource): Labor {
  const efforts = source.teamEfforts ?? [];
  if (efforts.length) {
    const lines = efforts.map((e) => ({
      teamId: laborResourceId(e),
      role: e.role ?? "",
      hours: e.hours,
    }));
    return {
      lines,
      basis: "breakdown",
      totalHours: lines.reduce((s, l) => s + l.hours, 0),
      rolesDetermined: lines.every((l) => l.role.trim() !== ""),
    };
  }
  const hours = source.effortHours ?? null;
  if (hours == null)
    return {
      lines: [],
      basis: "none",
      totalHours: null,
      rolesDetermined: false,
    };
  const teamId = source.teamId ?? null;
  return {
    lines: [{ teamId, role: "", hours }],
    basis: teamId ? "team" : "hours-only",
    totalHours: hours,
    rolesDetermined: false,
  };
}

/* ------------------------------------------------------------------ */
/* Technology costs                                                    */
/* ------------------------------------------------------------------ */

const money = z.number().finite().min(0).max(1e12).nullable();
export const productOptionInput = z
  .object({
    name: z.string().trim().min(1).max(150),
    oneTimeCost: money.default(null),
    annualCost: money.default(null),
    notes: z.string().trim().max(1000).default(""),
  })
  .strict();
export type ProductOption = z.infer<typeof productOptionInput>;
export const productOptionsInput = z
  .array(productOptionInput)
  .max(20)
  .refine(
    (v) => new Set(v.map((o) => o.name.toLowerCase())).size === v.length,
    "Product option names must be unique",
  );
export function readProductOptions(value: unknown): ProductOption[] {
  const parsed = productOptionsInput.safeParse(value ?? []);
  return parsed.success ? parsed.data : [];
}

export type TechnologyCostSource = {
  state?: unknown;
  implementationCost?: unknown;
  annualLicenseCost?: unknown;
  annualOperatingCost?: unknown;
  productOptions?: unknown;
  selectedOption?: unknown;
};
export type TechnologyCost = {
  oneTime: number | null;
  annual: number | null;
  basis: "existing" | "selected-option" | "estimate";
  /** Name of the product whose costs are used, when one is selected. */
  product: string | null;
};
const num = (v: unknown) =>
  v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v);
/**
 * New spending a technology adds to the plan. Existing technology is already
 * in the baseline and adds nothing. Competing product options are never summed:
 * the selected option replaces the requirement-level estimate.
 */
export function technologyCost(t: TechnologyCostSource): TechnologyCost {
  if (t.state === "existing")
    return { oneTime: 0, annual: 0, basis: "existing", product: null };
  const options = readProductOptions(t.productOptions);
  const chosen = options.find(
    (o) => typeof t.selectedOption === "string" && o.name === t.selectedOption,
  );
  if (chosen)
    return {
      oneTime: chosen.oneTimeCost,
      annual: chosen.annualCost,
      basis: "selected-option",
      product: chosen.name,
    };
  const license = num(t.annualLicenseCost);
  const operating = num(t.annualOperatingCost);
  return {
    oneTime: num(t.implementationCost),
    annual:
      license == null && operating == null
        ? null
        : (license ?? 0) + (operating ?? 0),
    basis: "estimate",
    product: null,
  };
}

/* ------------------------------------------------------------------ */
/* Investment                                                          */
/* ------------------------------------------------------------------ */

/** Known total plus the number of unknown contributors; unknown never becomes zero. */
export type Amount = { known: number; unknown: number };
const addAmount = (a: Amount, v: number | null): Amount =>
  v == null ? { ...a, unknown: a.unknown + 1 } : { ...a, known: a.known + v };
export const formatAmount = (
  a: Amount,
  format: (n: number) => string,
  none = "None",
) =>
  a.unknown && !a.known
    ? "Undetermined"
    : a.unknown
      ? `${format(a.known)} + undetermined`
      : a.known
        ? format(a.known)
        : none;

export type ImprovementInput = {
  id: string;
  title: string;
  status: string;
  priority: number | null;
  teamId: string | null;
  effortHours: number | null;
  teamEfforts?: {
    teamId: string | null;
    pillarId?: string | null;
    role?: string;
    hours: number;
    recurringHoursPerMonth?: number | null;
  }[];
  oneTimeCost: number | null;
  recurringCost: number | null;
  recurringHoursPerMonth: number | null;
  targetPeriod: string | null;
  startDate: string | null;
  endDate: string | null;
  dependencyIds: string[];
  technologyIds: string[];
  capabilityIds: string[];
  enhancementCapabilityIds?: string[];
  issueIds: string[];
};
export type TechnologyInput = TechnologyCostSource & {
  id: string;
  title: string;
};

/**
 * One-time and annual investment for a set of improvements. A technology shared
 * by several improvements is counted once. Improvement-level costs (services,
 * contractors) are counted when recorded; a blank improvement cost is not a gap
 * unless the improvement has no technology and no cost at all.
 */
export function investment(
  improvements: ImprovementInput[],
  technologies: TechnologyInput[],
) {
  let oneTime: Amount = { known: 0, unknown: 0 };
  let annual: Amount = { known: 0, unknown: 0 };
  const seen = new Set<string>();
  for (const imp of improvements) {
    if (imp.status === "cancelled") continue;
    if (imp.oneTimeCost != null) oneTime = addAmount(oneTime, imp.oneTimeCost);
    if (imp.recurringCost != null)
      annual = addAmount(annual, imp.recurringCost);
    for (const id of imp.technologyIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      const t = technologies.find((x) => x.id === id);
      if (!t) continue;
      const cost = technologyCost(t);
      oneTime = addAmount(oneTime, cost.oneTime);
      annual = addAmount(annual, cost.annual);
    }
  }
  return { oneTime, annual };
}

/* ------------------------------------------------------------------ */
/* Readiness                                                           */
/* ------------------------------------------------------------------ */

export type Readiness = "conceptual" | "estimated" | "ready";
export const readinessLabels: Record<Readiness, string> = {
  conceptual: "Conceptual",
  estimated: "Estimated",
  ready: "Ready for scheduling",
};
/** Derived from what has been entered; the user never sets it. */
export function readiness(
  imp: ImprovementInput,
  technologies: TechnologyInput[],
) {
  const labor = improvementLabor(imp);
  const missing: string[] = [];
  if (labor.totalHours == null) missing.push("Labor hours");
  if (!imp.teamId && labor.basis !== "breakdown")
    missing.push("Responsible team");
  if (labor.lines.some((l) => !l.teamId)) missing.push("Team for labor");
  if (!imp.targetPeriod && !imp.endDate) missing.push("Target period");
  const unknownTech = imp.technologyIds
    .map((id) => technologies.find((t) => t.id === id))
    .filter((t): t is TechnologyInput => !!t)
    .filter((t) => {
      const c = technologyCost(t);
      return c.oneTime == null || c.annual == null;
    });
  if (unknownTech.length) missing.push("Technology cost");
  const estimated =
    labor.totalHours != null && (!!imp.targetPeriod || !!imp.endDate);
  const level: Readiness = !estimated
    ? "conceptual"
    : missing.length === 0
      ? "ready"
      : "estimated";
  return { level, missing, labor };
}

/* ------------------------------------------------------------------ */
/* Scheduling                                                          */
/* ------------------------------------------------------------------ */

export type ForecastState =
  | "completed"
  | "closed"
  | "scheduled"
  | "late"
  | "blocked"
  | "missing-estimate"
  | "unassigned"
  | "unknown-capacity"
  | "dependency"
  | "beyond-horizon";
export const forecastLabels: Record<ForecastState, string> = {
  completed: "Completed",
  closed: "Not scheduled",
  scheduled: "On track",
  late: "Misses target",
  blocked: "Blocked",
  "missing-estimate": "Needs labor estimate",
  unassigned: "Needs a team",
  "unknown-capacity": "Capacity unknown",
  dependency: "Waiting on prerequisite",
  "beyond-horizon": "Beyond planning horizon",
};
export type Forecast = {
  state: ForecastState;
  startQ: number | null;
  endQ: number | null;
  desiredEndQ: number | null;
  /** Forecast end minus desired end, in quarters; positive is late. */
  varianceQuarters: number | null;
  reasons: string[];
};
export type ScheduleInput = {
  improvements: ImprovementInput[];
  /** Annual hours each team can give to improvements; null or ≤0 = unknown. */
  teamCapacity: Record<string, number | null>;
  teamNames?: Record<string, string>;
  /** First quarter that can receive work (normally the current quarter). */
  startQ: number;
  horizonQuarters?: number;
  fiscalStartMonth?: number;
};
export type Schedule = {
  forecasts: Record<string, Forecast>;
  /** Allocated improvement hours per team per quarter offset from startQ. */
  allocated: Record<string, number[]>;
  quarterCapacity: Record<string, number>;
  startQ: number;
  horizonQuarters: number;
};

/**
 * Transparent quarterly allocation. Improvements are taken in priority order
 * (highest first, then desired completion, then title), prerequisites first. Each labor line
 * consumes its team's remaining quarterly improvement capacity from the
 * earliest allowed quarter. Nothing is scheduled against capacity that does not
 * exist; desired periods are never changed. In-progress work is scheduled at its
 * full estimate because progress is not tracked.
 */
export function forecastSchedule(input: ScheduleInput): Schedule {
  const horizon = input.horizonQuarters ?? 20;
  const fsm = input.fiscalStartMonth ?? 1;
  const name = (id: string | null) =>
    (id && input.teamNames?.[id]) || "Unassigned";
  const quarterCapacity: Record<string, number> = {};
  for (const [team, hours] of Object.entries(input.teamCapacity))
    if (hours != null && hours > 0) quarterCapacity[team] = hours / 4;
  const allocated: Record<string, number[]> = {};
  const used = (team: string) =>
    (allocated[team] ??= Array.from({ length: horizon }, () => 0));
  const forecasts: Record<string, Forecast> = {};
  const byId = new Map(input.improvements.map((i) => [i.id, i]));
  const desired = (imp: ImprovementInput) => {
    const p = parsePeriod(imp.targetPeriod ?? imp.endDate, fsm);
    return p ? p.endQ : null;
  };
  const order = [...input.improvements].sort(
    (a, b) =>
      priorityRank(b.priority) - priorityRank(a.priority) ||
      (desired(a) ?? Infinity) - (desired(b) ?? Infinity) ||
      a.title.localeCompare(b.title),
  );
  const pending = new Set(order.map((i) => i.id));
  const set = (imp: ImprovementInput, f: Omit<Forecast, "desiredEndQ">) => {
    forecasts[imp.id] = { ...f, desiredEndQ: desired(imp) };
    pending.delete(imp.id);
  };
  const none = { startQ: null, endQ: null, varianceQuarters: null };

  while (pending.size) {
    const next = order.find(
      (i) =>
        pending.has(i.id) &&
        i.dependencyIds.every((d) => !pending.has(d) || !byId.has(d)),
    );
    if (!next) {
      // Remaining improvements depend on each other in a cycle.
      for (const id of pending) {
        const imp = byId.get(id)!;
        set(imp, {
          ...none,
          state: "dependency",
          reasons: ["Prerequisites form a cycle"],
        });
      }
      break;
    }
    const imp = next;
    const labor = improvementLabor(imp);
    if (imp.status === "completed") {
      set(imp, { ...none, state: "completed", reasons: [] });
      continue;
    }
    if (closedStatuses.has(imp.status)) {
      set(imp, {
        ...none,
        state: "closed",
        reasons: [`Status is ${statusLabels[imp.status]}`],
      });
      continue;
    }
    if (imp.status === "blocked") {
      set(imp, { ...none, state: "blocked", reasons: ["Status is Blocked"] });
      continue;
    }
    if (labor.totalHours == null) {
      set(imp, {
        ...none,
        state: "missing-estimate",
        reasons: ["No labor estimate"],
      });
      continue;
    }
    if (labor.lines.some((l) => !l.teamId)) {
      set(imp, {
        ...none,
        state: "unassigned",
        reasons: ["Labor has no responsible team"],
      });
      continue;
    }
    const unknownTeams = [
      ...new Set(
        labor.lines
          .filter((l) => l.hours > 0 && !quarterCapacity[l.teamId!])
          .map((l) => name(l.teamId)),
      ),
    ];
    if (unknownTeams.length) {
      set(imp, {
        ...none,
        state: "unknown-capacity",
        reasons: unknownTeams.map(
          (t) => `${t} has no known initiative capacity`,
        ),
      });
      continue;
    }
    let earliest = input.startQ;
    const waiting: string[] = [];
    for (const dep of imp.dependencyIds) {
      const f = forecasts[dep];
      if (!f) continue;
      if (f.state === "completed") continue;
      if (f.endQ == null) waiting.push(byId.get(dep)?.title ?? "prerequisite");
      else earliest = Math.max(earliest, f.endQ + 1);
    }
    if (waiting.length) {
      set(imp, {
        ...none,
        state: "dependency",
        reasons: waiting.map((t) => `Prerequisite "${t}" cannot be forecast`),
      });
      continue;
    }
    // Allocate on a copy so a failed improvement leaves no partial demand.
    const trial: Record<string, number[]> = {};
    const trialUse = (team: string) => (trial[team] ??= [...used(team)]);
    let first: number | null = null;
    let last = -1;
    let fits = true;
    for (const line of labor.lines) {
      let remaining = line.hours;
      const cap = quarterCapacity[line.teamId!];
      const row = trialUse(line.teamId!);
      for (
        let q = earliest - input.startQ;
        remaining > 1e-9 && q < horizon;
        q++
      ) {
        const take = Math.min(remaining, cap - row[q]);
        if (take <= 1e-9) continue;
        row[q] += take;
        remaining -= take;
        first = first == null ? q : Math.min(first, q);
        last = Math.max(last, q);
      }
      if (remaining > 1e-9) fits = false;
    }
    if (!fits) {
      set(imp, {
        ...none,
        state: "beyond-horizon",
        reasons: [
          `Not enough team capacity within ${horizon / 4} years at current staffing`,
        ],
      });
      continue;
    }
    for (const [team, row] of Object.entries(trial)) allocated[team] = row;
    const startQ = first == null ? earliest : first + input.startQ;
    const endQ = last < 0 ? earliest : last + input.startQ;
    const target = desired(imp);
    const variance = target == null ? null : endQ - target;
    const reasons: string[] = [];
    if (imp.status === "in-progress")
      reasons.push("Scheduled at the full estimate; progress is not tracked");
    if (variance != null && variance > 0)
      reasons.push(
        `Forecast ${quarterLabel(endQ)} is ${variance} quarter${variance === 1 ? "" : "s"} after the desired ${quarterLabel(target!)}`,
      );
    set(imp, {
      state: variance != null && variance > 0 ? "late" : "scheduled",
      startQ,
      endQ,
      varianceQuarters: variance,
      reasons,
    });
  }
  return {
    forecasts,
    allocated,
    quarterCapacity,
    startQ: input.startQ,
    horizonQuarters: horizon,
  };
}

/* ------------------------------------------------------------------ */
/* Team demand, recurring workload and staffing                        */
/* ------------------------------------------------------------------ */

export type TeamCapacityInput = {
  id: string;
  name: string;
  /** Filled capacity minus BAU; null when the team has no known capacity. */
  availableHours: number | null;
  /** Filled FTE providing that capacity. */
  filledFte: number;
};
export type TeamYear = {
  fy: number;
  /** Improvement hours whose desired completion (or dates) fall in this year. */
  demand: number;
  /** Available improvement hours after recurring workload from completed improvements. */
  available: number | null;
  recurring: number;
  shortfall: number;
  /** Additional filled FTE at the configured productive hours; existing BAU is deducted once. */
  fteNeeded: number | null;
};
export type TeamPlan = {
  id: string;
  name: string;
  availableHours: number | null;
  hoursPerFte: number | null;
  totalDemand: number;
  unscheduledDemand: number;
  roles: { role: string; hours: number }[];
  undeterminedRoleHours: number;
  years: TeamYear[];
};

/** Month in which an improvement becomes operational, for recurring workload. */
function operationalQuarter(
  imp: ImprovementInput,
  forecast: Forecast | undefined,
  fsm: number,
) {
  if (imp.status === "completed") return -Infinity;
  // Operational work follows the same committed-date precedence as the Roadmap.
  if (imp.endDate) return quarterOf(imp.endDate, fsm) + 1;
  if (forecast?.endQ != null) return forecast.endQ + 1;
  const p = parsePeriod(imp.targetPeriod ?? imp.endDate, fsm);
  return p ? p.endQ + 1 : null;
}

export function teamPlans(input: {
  improvements: ImprovementInput[];
  teams: (Pick<TeamCapacityInput, "id" | "name" | "availableHours"> & {
    filledFte?: number;
  })[];
  forecasts: Record<string, Forecast>;
  firstFy: number;
  years?: number;
  fiscalStartMonth?: number;
  defaultHoursPerFte: number | null;
}): TeamPlan[] {
  const fsm = input.fiscalStartMonth ?? 1;
  const years = input.years ?? 5;
  return input.teams.map((team) => {
    const hoursPerFte = input.defaultHoursPerFte;
    const yearRows = Array.from({ length: years }, (_, i) => ({
      fy: input.firstFy + i,
      demand: 0,
      recurring: 0,
    }));
    let unscheduled = 0;
    let total = 0;
    const roles = new Map<string, number>();
    let undetermined = 0;
    for (const imp of input.improvements) {
      if (closedStatuses.has(imp.status)) continue;
      const lines = improvementLabor(imp).lines.filter(
        (l) => l.teamId === team.id,
      );
      const hours = lines.reduce((s, l) => s + l.hours, 0);
      if (hours) {
        total += hours;
        for (const l of lines)
          if (l.role) roles.set(l.role, (roles.get(l.role) ?? 0) + l.hours);
          else undetermined += l.hours;
        const p = parsePeriod(imp.targetPeriod ?? imp.endDate, fsm);
        if (!p) unscheduled += hours;
        else {
          // Spread across the desired period's fiscal years.
          const fys: number[] = [];
          for (
            let fy = Math.floor(p.startQ / 4);
            fy <= Math.floor(p.endQ / 4);
            fy++
          )
            fys.push(fy);
          for (const fy of fys) {
            const row = yearRows.find((r) => r.fy === fy);
            if (row) row.demand += hours / fys.length;
            else if (fy < input.firstFy && yearRows[0])
              yearRows[0].demand += hours / fys.length;
          }
        }
      }
    }
    for (const imp of input.improvements) {
      const monthly = improvementOperations(imp)
        .filter((l) => l.teamId === team.id)
        .reduce((s, l) => s + l.hours, 0);
      if (!monthly || imp.status === "deferred" || imp.status === "cancelled")
        continue;
      const opQ = operationalQuarter(imp, input.forecasts[imp.id], fsm);
      if (opQ == null) continue;
      for (const row of yearRows) {
        const quarters = Math.max(
          0,
          Math.min(4, row.fy * 4 + 4 - Math.max(opQ, row.fy * 4)),
        );
        row.recurring += monthly * 3 * quarters;
      }
    }
    return {
      id: team.id,
      name: team.name,
      availableHours: team.availableHours,
      hoursPerFte,
      totalDemand: total,
      unscheduledDemand: unscheduled,
      roles: [...roles].map(([role, hours]) => ({ role, hours })),
      undeterminedRoleHours: undetermined,
      years: yearRows.map((r) => {
        const available =
          team.availableHours == null
            ? null
            : team.availableHours - r.recurring;
        const shortfall =
          available == null ? 0 : Math.max(0, r.demand - available);
        return {
          ...r,
          available,
          shortfall,
          fteNeeded:
            available == null ? null : additionalFte(shortfall, hoursPerFte),
        };
      }),
    };
  });
}

/** Selected labor hours alongside unchanged enterprise capacity and shortfall. */
export function selectedTeamDemand(
  plan: Pick<
    ImprovementPlan,
    | "teams"
    | "forecasts"
    | "firstFy"
    | "fiscalStartMonth"
    | "defaultHoursPerFte"
  >,
  improvements: ImprovementInput[],
): TeamPlan[] {
  const selected = teamPlans({
    improvements,
    teams: plan.teams,
    forecasts: plan.forecasts,
    firstFy: plan.firstFy,
    years: plan.teams[0]?.years.length ?? 5,
    fiscalStartMonth: plan.fiscalStartMonth,
    defaultHoursPerFte: plan.defaultHoursPerFte,
  });
  return selected
    .filter((t) => t.totalDemand > 0)
    .map((t) => {
      const total = plan.teams.find((team) => team.id === t.id)!;
      return {
        ...total,
        totalDemand: t.totalDemand,
        unscheduledDemand: t.unscheduledDemand,
        roles: t.roles,
        undeterminedRoleHours: t.undeterminedRoleHours,
        years: total.years.map((year) => ({
          ...year,
          demand: t.years.find((y) => y.fy === year.fy)?.demand ?? 0,
        })),
      };
    });
}

/* ------------------------------------------------------------------ */
/* Capability summary                                                  */
/* ------------------------------------------------------------------ */

export type CapabilitySummary = {
  improvementCount: number;
  completed: number;
  totalHours: number;
  unestimated: number;
  oneTime: Amount;
  annual: Amount;
  recurringHoursPerMonth: number;
  desiredEndQ: number | null;
  forecastEndQ: number | null;
  /** Required improvements that cannot be forecast. */
  unforecast: number;
  varianceQuarters: number | null;
  readyForReassessment: boolean;
};
export function capabilitySummary(input: {
  capabilityId: string;
  targetPeriod: string | null;
  targetDate: string | null;
  gap: number | null;
  improvements: ImprovementInput[];
  technologies: TechnologyInput[];
  forecasts: Record<string, Forecast>;
  fiscalStartMonth?: number;
}): CapabilitySummary {
  const fsm = input.fiscalStartMonth ?? 1;
  const linked = input.improvements.filter(
    (i) =>
      i.capabilityIds.includes(input.capabilityId) && i.status !== "cancelled",
  );
  const active = linked.filter((i) => i.status !== "deferred");
  const required = active.filter(
    (i) => !(i.enhancementCapabilityIds ?? []).includes(input.capabilityId),
  );
  let totalHours = 0;
  let unestimated = 0;
  let recurring = 0;
  for (const i of active) {
    const l = improvementLabor(i);
    if (l.totalHours == null) unestimated++;
    else totalHours += l.totalHours;
    recurring += improvementOperations(i).reduce((sum, l) => sum + l.hours, 0);
  }
  const { oneTime, annual } = investment(active, input.technologies);
  const open = required.filter((i) => i.status !== "completed");
  const ends = open.map((i) => input.forecasts[i.id]?.endQ ?? null);
  const unforecast = ends.filter((e) => e == null).length;
  const forecastEndQ =
    open.length && !unforecast ? Math.max(...(ends as number[])) : null;
  const desired = parsePeriod(input.targetPeriod ?? input.targetDate, fsm);
  const desiredEndQ = desired ? desired.endQ : null;
  return {
    improvementCount: active.length,
    completed: active.filter((i) => i.status === "completed").length,
    totalHours,
    unestimated,
    oneTime,
    annual,
    recurringHoursPerMonth: recurring,
    desiredEndQ,
    forecastEndQ,
    unforecast,
    varianceQuarters:
      forecastEndQ != null && desiredEndQ != null
        ? forecastEndQ - desiredEndQ
        : null,
    readyForReassessment:
      (input.gap ?? 0) > 0 && required.length > 0 && open.length === 0,
  };
}

/* ------------------------------------------------------------------ */
/* Paste parsing                                                       */
/* ------------------------------------------------------------------ */

/**
 * Rows pasted from a spreadsheet: tab-separated columns, one row per line.
 * A first row whose cells look like headers is skipped.
 */
export function parsePastedRows(text: string): string[][] {
  const rows = text
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.split("\t").map((c) => c.trim()))
    .filter((cells) => cells.some((c) => c));
  if (
    rows.length > 1 &&
    /^(initiative|improvement|deficiency|name|title|description)$/i.test(
      rows[0][0] ?? "",
    )
  )
    rows.shift();
  return rows;
}
export function parseHours(text: string | undefined): number | null {
  if (!text) return null;
  const n = Number(text.replace(/[, h]/gi, ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
}
export function parsePriority(text: string | undefined): number | null {
  const v = String(text ?? "")
    .trim()
    .toLowerCase();
  if (!v) return null;
  const n = Number(v);
  if (Number.isInteger(n) && n >= 1 && n <= 5) return n;
  const found = Object.entries(priorityLabels).find(
    ([, label]) =>
      label.toLowerCase() === v || (v === "medium" && label === "Moderate"),
  );
  return found ? Number(found[0]) : null;
}

/* ------------------------------------------------------------------ */
/* Row adapters                                                        */
/* ------------------------------------------------------------------ */

type RowLike = {
  id: string;
  values: Record<string, unknown>;
  teamEfforts?: {
    teamId: string | null;
    pillarId?: string | null;
    role?: string;
    hours: number;
    recurringHoursPerMonth?: number | null;
  }[];
};
const list = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
const numOrNull = (v: unknown) =>
  v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v);
const strOrNull = (v: unknown) =>
  typeof v === "string" && v.trim() ? v : null;
/** Planning row (kind "initiative") → calculation input. */
export function improvementFromRow(row: RowLike): ImprovementInput {
  const v = row.values;
  return {
    id: row.id,
    title: String(v.title ?? ""),
    status: String(v.status ?? "proposed"),
    priority: numOrNull(v.priority),
    teamId: strOrNull(v.teamId),
    effortHours: numOrNull(v.effortHours),
    teamEfforts: row.teamEfforts ?? [],
    oneTimeCost: numOrNull(v.oneTimeCost),
    recurringCost: numOrNull(v.recurringCost),
    recurringHoursPerMonth: numOrNull(v.recurringHoursPerMonth),
    targetPeriod: strOrNull(v.targetPeriod),
    startDate: strOrNull(v.startDate),
    endDate: strOrNull(v.endDate),
    dependencyIds: list(v.dependencyIds),
    technologyIds: list(v.technologyIds),
    capabilityIds: list(v.capabilityIds),
    enhancementCapabilityIds: list(v.enhancementCapabilityIds),
    issueIds: list(v.issueIds),
  };
}
export function technologyFromRow(row: RowLike): TechnologyInput {
  return { id: row.id, title: String(row.values.title ?? ""), ...row.values };
}

/** Everything the planning views need, computed once on the server. */
export type ImprovementPlan = {
  fiscalStartMonth: number;
  currentQ: number;
  firstFy: number;
  defaultHoursPerFte: number | null;
  forecasts: Record<string, Forecast>;
  readiness: Record<string, { level: Readiness; missing: string[] }>;
  teams: (TeamPlan & {
    quarterCapacity: number | null;
    allocated: number[];
  })[];
  unassignedHours: number;
  missingEstimates: number;
};
