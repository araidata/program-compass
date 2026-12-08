/**
 * Position Status is the single source of truth for whether a position is
 * authorized, occupied or only planned. Every headcount, capacity, cost and
 * projection rule reads it through the helpers below.
 */
export const positionStatuses = [
  "filled",
  "vacant",
  "approved_future",
  "proposed",
  "conditional",
  "eliminated",
] as const;
export type PositionStatus = (typeof positionStatuses)[number];

/** Matches the Badge tones in components/ui/badge. */
export type StatusTone =
  "positive" | "caution" | "accent" | "neutral" | "muted";

export const positionStatusMeta: Record<
  PositionStatus,
  { label: string; description: string; tone: StatusTone }
> = {
  filled: {
    label: "Filled",
    description: "An authorized position that is currently occupied.",
    tone: "positive",
  },
  vacant: {
    label: "Vacant",
    description: "An authorized position that is currently unoccupied.",
    tone: "caution",
  },
  approved_future: {
    label: "Approved – Future",
    description: "An approved position that has not yet been implemented.",
    tone: "accent",
  },
  proposed: {
    label: "Proposed",
    description:
      "A position being requested or considered but not yet approved.",
    tone: "neutral",
  },
  conditional: {
    label: "Conditional",
    description:
      "A potential future position dependent on funding, workload, risk, or other conditions.",
    tone: "muted",
  },
  eliminated: {
    label: "Eliminated",
    description: "A discontinued position.",
    tone: "muted",
  },
};

export const statusLabel = (s: PositionStatus) => positionStatusMeta[s].label;

/** Planning fields shown in the slide-out for each status, in display order. */
export type StatusField =
  | "anticipatedFillDate"
  | "effectiveDate"
  | "startYear"
  | "justification"
  | "triggerCondition";
export const statusFields: Record<PositionStatus, StatusField[]> = {
  filled: [],
  vacant: ["anticipatedFillDate"],
  approved_future: ["effectiveDate", "anticipatedFillDate"],
  proposed: ["startYear", "justification"],
  conditional: ["startYear", "triggerCondition"],
  eliminated: ["effectiveDate"],
};

export type StatusInput = {
  status: PositionStatus;
  effectiveDate?: string | null;
  anticipatedFillDate?: string | null;
  startYear?: number | null;
};

const year = (date: string | null | undefined) =>
  date ? Number(date.slice(0, 4)) : null;

/** Counts toward current authorized headcount and authorized budget on `asOf`. */
export function isAuthorized(p: StatusInput, asOf: string) {
  if (p.status === "filled" || p.status === "vacant") return true;
  if (p.status === "approved_future")
    return !!p.effectiveDate && p.effectiveDate <= asOf;
  return false;
}

/** Only an occupied position supplies current resource hours. */
export const providesCapacity = (p: Pick<StatusInput, "status">) =>
  p.status === "filled";

/** CISO participates in normal capacity/BAU planning; other executives and directors remain excluded. */
export const isDeliveryPosition = (p: { title: string }) =>
  !/\b(?:CIO|CPO|director)\b|\bchief (?:information|privacy) officer\b/i.test(
    p.title,
  );

/** Not discontinued: still appears in team rosters and the reporting structure. */
export const isActivePosition = (p: Pick<StatusInput, "status">) =>
  p.status !== "eliminated";

export type ProjectionClass = "authorized" | "projected" | "conditional";

/**
 * How a position contributes to a future plan year, or null when it does not.
 * Proposed and conditional positions need a target year to be placed.
 */
export function projectionFor(
  p: StatusInput,
  planYear: number,
): ProjectionClass | null {
  switch (p.status) {
    case "filled":
    case "vacant":
      return "authorized";
    case "approved_future": {
      const from = year(p.effectiveDate) ?? year(p.anticipatedFillDate);
      return from === null || planYear >= from ? "authorized" : null;
    }
    case "proposed":
      return p.startYear != null && planYear >= p.startYear
        ? "projected"
        : null;
    case "conditional":
      return p.startYear != null && planYear >= p.startYear
        ? "conditional"
        : null;
    case "eliminated": {
      const until = year(p.effectiveDate);
      return until !== null && planYear < until ? "authorized" : null;
    }
  }
}

/**
 * First date a position's cost belongs in the five-year plan, or null when it
 * cannot be scheduled yet. `horizonStart` is the plan's first day.
 */
export function costStart(p: StatusInput, horizonStart: string) {
  switch (p.status) {
    case "filled":
    case "vacant":
      return horizonStart;
    case "approved_future": {
      const from =
        p.effectiveDate ??
        p.anticipatedFillDate ??
        (p.startYear ? `${p.startYear}-01-01` : null);
      return !from || from < horizonStart ? horizonStart : from;
    }
    case "proposed":
    case "conditional":
      return p.startYear ? `${p.startYear}-01-01` : null;
    case "eliminated":
      return p.effectiveDate && p.effectiveDate > horizonStart
        ? horizonStart
        : null;
  }
}

export type PersonnelCost = {
  /** Filled + vacant + approved positions in effect: the authorized personnel budget. */
  authorized: number;
  /** Filled positions only: actual occupied-position cost. */
  occupied: number;
  /** Authorized but unoccupied: vacancy cost inside the authorized budget. */
  vacant: number;
  /** Approved not yet in effect plus proposed: projected future cost. */
  projected: number;
  /** Conditional positions, kept apart from every base figure. */
  conditional: number;
  /** Positions in each group whose loaded cost is unknown. */
  unknown: Record<
    "authorized" | "occupied" | "projected" | "conditional",
    number
  >;
};

/** Personnel cost split by what the status says about authorization and occupancy. */
export function personnelCosts(
  positions: (StatusInput & { annualCost: number | null })[],
  asOf: string,
): PersonnelCost {
  const r: PersonnelCost = {
    authorized: 0,
    occupied: 0,
    vacant: 0,
    projected: 0,
    conditional: 0,
    unknown: { authorized: 0, occupied: 0, projected: 0, conditional: 0 },
  };
  for (const p of positions) {
    const cost = p.annualCost;
    const tally = (
      key: "authorized" | "occupied" | "projected" | "conditional",
    ) => {
      if (cost == null) r.unknown[key]++;
      else r[key] += cost;
    };
    if (isAuthorized(p, asOf)) {
      tally("authorized");
      if (p.status === "filled") tally("occupied");
      else if (cost != null) r.vacant += cost;
    } else if (p.status === "approved_future" || p.status === "proposed")
      tally("projected");
    else if (p.status === "conditional") tally("conditional");
  }
  return r;
}

/** Current headcount view: authorized FTE, filled FTE and planned FTE. */
export function headcount(
  positions: (StatusInput & { fte: number })[],
  asOf: string,
) {
  const sum = (f: (p: StatusInput) => boolean) =>
    positions.filter(f).reduce((s, p) => s + p.fte, 0);
  return {
    authorizedFte: sum((p) => isAuthorized(p, asOf)),
    filledFte: sum((p) => p.status === "filled"),
    vacantFte: sum((p) => isAuthorized(p, asOf) && p.status !== "filled"),
    futureFte: sum(
      (p) => p.status === "approved_future" && !isAuthorized(p, asOf),
    ),
    proposedFte: sum((p) => p.status === "proposed"),
    conditionalFte: sum((p) => p.status === "conditional"),
  };
}

/** Headcount (FTE) by plan year for each projection class. */
export function headcountProjection(
  positions: (StatusInput & { fte: number })[],
  years: number[],
) {
  return years.map((y) => {
    const row = { year: y, authorized: 0, projected: 0, conditional: 0 };
    for (const p of positions) {
      const c = projectionFor(p, y);
      if (c) row[c] += p.fte;
    }
    return row;
  });
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
export const today = () => iso(new Date());
