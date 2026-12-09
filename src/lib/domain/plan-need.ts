import type { ResourceSchedule } from "./resource-schedule";

export type TeamNeed = {
  teamId: string | null;
  hours: number;
  fte: number | null;
};
export type YearNeed = {
  year: number;
  hours: number;
  fte: number | null;
  teams: TeamNeed[];
  /** Work awaiting ownership, dependency or availability validation; never hires. */
  unvalidatedHours: number;
  externalHours: number;
};

/**
 * Staffing a plan needs to meet its target dates, by fiscal year and team. Hours
 * count when they fall after an improvement's target date (or are never placed),
 * attributed to the year of that target, plus any overload beyond available hours.
 * FTE = hours ÷ default productive hours per FTE. Derived only from the schedule.
 */
export function staffingNeed(
  schedule: ResourceSchedule,
  startYear: number,
  years = Math.ceil(schedule.months.length / 12),
): YearNeed[] {
  const productive = schedule.defaultProductiveHours;
  const yearOf = (monthIndex: number) => Math.floor(monthIndex / 12);
  const monthOf = (date: string | null) => {
    if (!date) return null;
    const i = schedule.months.findIndex(
      (m) => m.slice(0, 7) > date.slice(0, 7),
    );
    return i < 0 ? schedule.months.length : i;
  };
  const teamOf = new Map(schedule.resources.map((r) => [r.id, r.teamId]));
  const unknownTeams = new Set(
    schedule.resources
      .filter((r) => r.productiveHours === null)
      .map((r) => r.teamId),
  );
  const need = Array.from({ length: years }, () => new Map<string, number>());
  const unvalidated = Array.from({ length: years }, () => ({
    hours: 0,
    external: 0,
  }));
  const lateByMonth = new Map<string, number>();
  const add = (y: number, team: string | null, hours: number) => {
    if (y < 0 || y >= years || hours <= 0) return;
    const key = team ?? "";
    need[y].set(key, (need[y].get(key) ?? 0) + hours);
  };
  for (const imp of schedule.improvements) {
    if (imp.state === "deferred" || imp.state === "completed") continue;
    const target = monthOf(imp.targetEnd);
    const y = target === null ? 0 : yearOf(Math.max(0, target - 1));
    for (const a of imp.allocations)
      if (target !== null && a.month >= target) {
        add(y, teamOf.get(a.positionId) ?? null, a.hours);
        const key = `${a.positionId}:${a.month}`;
        lateByMonth.set(key, (lateByMonth.get(key) ?? 0) + a.hours);
      }
    // Older captures lack attribution. Keep their unknown effort visible, without
    // reconstructing ownership or inferring staffing from an external constraint.
    const attributed = imp.unallocated ?? [];
    const remainder = Math.max(
      0,
      imp.unmetHours - attributed.reduce((sum, l) => sum + l.hours, 0),
    );
    for (const line of [
      ...attributed,
      { teamId: null, hours: remainder, reason: "blocked" },
    ]) {
      if (
        line.reason === "capacity" &&
        line.teamId &&
        target !== null &&
        !unknownTeams.has(line.teamId)
      )
        add(y, line.teamId, line.hours);
      else if (y >= 0 && y < years) {
        unvalidated[y].hours += line.hours;
        if (line.reason === "external") unvalidated[y].external += line.hours;
      }
    }
  }
  for (const r of schedule.resources)
    // Unstaffed service owners are external/unknown demand, never implied hires.
    r.months.forEach((m, i) => {
      if (r.productiveHours === null) {
        unvalidated[yearOf(i)].hours += Math.max(0, -m.remaining);
        return;
      }
      add(
        yearOf(i),
        r.teamId,
        Math.max(0, -m.remaining - (lateByMonth.get(`${r.id}:${i}`) ?? 0)),
      );
    });
  for (const operation of schedule.unvalidatedOperations ?? []) {
    const y = yearOf(operation.month);
    if (y >= 0 && y < years) {
      unvalidated[y].hours += operation.hours;
      if (!operation.reason || operation.reason === "external")
        unvalidated[y].external += operation.hours;
    }
  }
  return need.map((teams, i) => {
    const list = [...teams.entries()]
      .map(([teamId, hours]) => ({
        teamId: teamId || null,
        hours,
        fte: productive != null && productive > 0 ? hours / productive : null,
      }))
      .sort((a, b) => b.hours - a.hours);
    const hours = list.reduce((s, t) => s + t.hours, 0);
    return {
      year: startYear + i,
      hours,
      fte:
        hours === 0 && unknownTeams.size === 0
          ? 0
          : productive != null && productive > 0
            ? hours / productive
            : null,
      teams: list,
      unvalidatedHours: unvalidated[i].hours,
      externalHours: unvalidated[i].external,
    };
  });
}
