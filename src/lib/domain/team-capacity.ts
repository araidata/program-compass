import type {
  BauView,
  PositionView,
  TeamEffortView,
  TeamView,
} from "./workforce";
import {
  isActivePosition,
  providesCapacity,
  isDeliveryPosition,
  type PositionStatus,
} from "./position-status";

/** Initiatives in these states place no further demand on a team. */
const closed = new Set(["completed", "cancelled", "deferred"]);

export type RoleCapacity = {
  positionId: string;
  title: string;
  status: PositionStatus;
  filled: boolean;
  fte: number;
  productiveHours: number;
  capacityKnown: boolean;
  capacityHours: number;
  bauHours: number;
  bauPct: number | null;
  availableHours: number;
};
export type TeamCapacity = {
  teamId: string;
  roles: RoleCapacity[];
  filledRoles: number;
  openRoles: number;
  filledFte: number;
  capacityHours: number;
  vacantHours: number;
  bauHours: number;
  bauPct: number | null;
  availableHours: number;
  initiativeHours: number;
  unscheduledHours: number;
  remainingHours: number;
  fteNeeded: number | null;
  missingCapacity: number;
  efforts: (TeamEffortView & { yearHours: number | null })[];
};

const day = 86400000;
/**
 * Hours of an effort falling in `year`, spread evenly across its inclusive date range.
 * Returns null when the effort has no usable dates, so it is reported as unscheduled.
 */
export function effortInYear(
  e: Pick<TeamEffortView, "hours" | "startDate" | "endDate">,
  year: number,
) {
  if (!e.startDate || !e.endDate) return null;
  const start = Date.parse(e.startDate),
    end = Date.parse(e.endDate) + day;
  if (!(end > start)) return null;
  const lo = Math.max(start, Date.UTC(year, 0, 1)),
    hi = Math.min(end, Date.UTC(year + 1, 0, 1));
  return hi <= lo ? 0 : (e.hours * (hi - lo)) / (end - start);
}

/** An effort with blank dates inherits its initiative's dates. */
export function effectiveEffortDates(
  e: Pick<TeamEffortView, "startDate" | "endDate">,
  initiative: { startDate: string | null; endDate: string | null },
) {
  return {
    startDate: e.startDate ?? initiative.startDate,
    endDate: e.endDate ?? initiative.endDate,
  };
}

/**
 * Team capacity for one year. Only Filled positions provide capacity; vacant,
 * approved-future, proposed and conditional positions are shown but never counted.
 * Available = capacity − BAU; remaining = available − scheduled initiative hours.
 */
export function teamCapacity(
  team: Pick<TeamView, "id">,
  input: {
    positions: PositionView[];
    bauWork: BauView[];
    efforts: TeamEffortView[];
    defaultProductiveHours: number | null;
  },
  year: number,
): TeamCapacity {
  const roles: RoleCapacity[] = input.positions
    .filter((p) => p.teamId === team.id && isActivePosition(p))
    .map((p) => {
      const filled = providesCapacity(p);
      const delivery = isDeliveryPosition(p);
      const productiveHours = delivery
        ? (p.productiveHours ?? input.defaultProductiveHours)
        : 0;
      const capacityHours = p.fte * (productiveHours ?? 0);
      const bauHours = input.bauWork
        .filter((b) => b.active && b.positionId === p.id)
        .reduce((s, b) => s + operationalHoursInYear(b, year), 0);
      return {
        positionId: p.id,
        title: p.title,
        status: p.status,
        filled,
        fte: p.fte,
        productiveHours: productiveHours ?? 0,
        capacityKnown: productiveHours !== null,
        capacityHours,
        bauHours,
        bauPct: capacityHours > 0 ? bauHours / capacityHours : null,
        availableHours: capacityHours - bauHours,
      };
    });
  const filled = roles.filter((r) => r.filled);
  const capacityHours = sum(filled.map((r) => r.capacityHours));
  const missingCapacity = filled.filter((r) => !r.capacityKnown).length;
  const bauHours =
    sum(roles.map((r) => r.bauHours)) +
    sum(
      input.bauWork
        .filter((b) => b.active && !b.positionId && b.teamId === team.id)
        .map((b) => operationalHoursInYear(b, year)),
    );
  const efforts = input.efforts
    .filter((e) => e.teamId === team.id && !closed.has(e.initiativeStatus))
    .map((e) => ({ ...e, yearHours: effortInYear(e, year) }));
  const initiativeHours = sum(efforts.map((e) => e.yearHours ?? 0));
  const unscheduledHours = sum(
    efforts.filter((e) => e.yearHours === null).map((e) => e.hours),
  );
  const availableHours = capacityHours - bauHours;
  const remainingHours = availableHours - initiativeHours;
  return {
    teamId: team.id,
    missingCapacity,
    roles,
    filledRoles: filled.length,
    openRoles: roles.length - filled.length,
    filledFte: sum(
      input.positions
        .filter(
          (p) =>
            p.teamId === team.id &&
            providesCapacity(p) &&
            isDeliveryPosition(p),
        )
        .map((p) => p.fte),
    ),
    capacityHours,
    vacantHours: sum(
      roles.filter((r) => !r.filled).map((r) => r.capacityHours),
    ),
    bauHours,
    bauPct: capacityHours > 0 ? bauHours / capacityHours : null,
    availableHours,
    initiativeHours,
    unscheduledHours,
    remainingHours,
    fteNeeded: missingCapacity
      ? null
      : additionalFte(
          Math.max(0, -remainingHours),
          input.defaultProductiveHours,
        ),
    efforts,
  };
}
function sum(values: number[]) {
  return values.reduce((s, v) => s + v, 0);
}

export function operationalHoursInYear(
  b: {
    hoursPerYear: number;
    startDate?: string | null;
    endDate?: string | null;
  },
  year: number,
) {
  return Array.from({ length: 12 }, (_, month) =>
    operationalHoursInMonth(b, Date.UTC(year, month, 1)),
  ).reduce((sum, hours) => sum + hours, 0);
}

/** Uniform monthly annualization; partial applicability uses inclusive calendar days within that month. */
export function operationalHoursInMonth(
  b: {
    hoursPerYear: number;
    startDate?: string | null;
    endDate?: string | null;
  },
  start: number,
) {
  const date = new Date(start);
  const end = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  const overlap = Math.max(
    0,
    Math.min(end, b.endDate ? Date.parse(b.endDate) + day : end) -
      Math.max(start, b.startDate ? Date.parse(b.startDate) : start),
  );
  return ((b.hoursPerYear / 12) * overlap) / (end - start);
}

/** BAU is already deducted from the shortage; do not deduct it again from new staffing capacity. */
export function additionalFte(
  shortfall: number,
  productiveHours: number | null,
) {
  return shortfall <= 0
    ? 0
    : productiveHours != null && productiveHours > 0
      ? shortfall / productiveHours
      : null;
}

/** Title of the single team-level BAU record that the team BAU share controls. */
export const TEAM_BAU_ALLOWANCE = "Team BAU allowance";

/**
 * Annual hours for a team's BAU allowance so that all of the team's BAU equals
 * `share` of its capacity. Other recorded BAU is kept; when it already exceeds the
 * target the allowance is zero.
 */
export function teamBauAllowance(
  cap: Pick<TeamCapacity, "capacityHours" | "bauHours">,
  currentAllowanceHours: number,
  share: number,
) {
  const other = cap.bauHours - currentAllowanceHours;
  const hours = cap.capacityHours * share - other;
  return hours > 0 ? Math.round(hours * 100) / 100 : 0;
}
