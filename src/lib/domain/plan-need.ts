import type { ResourceSchedule } from "./resource-schedule";

export type TeamNeed = { teamId: string | null; hours: number; fte: number };
export type YearNeed = {
  year: number;
  hours: number;
  fte: number;
  teams: TeamNeed[];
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
  const productive = schedule.defaultProductiveHours || 1;
  const yearOf = (monthIndex: number) => Math.floor(monthIndex / 12);
  const monthOf = (date: string | null) => {
    if (!date) return null;
    const i = schedule.months.findIndex(
      (m) => m.slice(0, 7) > date.slice(0, 7),
    );
    return i < 0 ? schedule.months.length : i;
  };
  const teamOf = new Map(schedule.resources.map((r) => [r.id, r.teamId]));
  const need = Array.from({ length: years }, () => new Map<string, number>());
  const add = (y: number, team: string | null, hours: number) => {
    if (y < 0 || y >= years || hours <= 0) return;
    const key = team ?? "";
    need[y].set(key, (need[y].get(key) ?? 0) + hours);
  };
  for (const imp of schedule.improvements) {
    if (imp.state === "deferred" || imp.state === "completed") continue;
    const target = monthOf(imp.targetEnd);
    if (target === null) continue;
    const y = yearOf(Math.max(0, target - 1));
    for (const a of imp.allocations)
      if (a.month >= target) add(y, teamOf.get(a.positionId) ?? null, a.hours);
    add(y, null, imp.unmetHours);
  }
  for (const r of schedule.resources)
    r.months.forEach((m, i) => add(yearOf(i), r.teamId, -m.remaining));
  return need.map((teams, i) => {
    const list = [...teams.entries()]
      .map(([teamId, hours]) => ({
        teamId: teamId || null,
        hours,
        fte: hours / productive,
      }))
      .sort((a, b) => b.hours - a.hours);
    const hours = list.reduce((s, t) => s + t.hours, 0);
    return { year: startYear + i, hours, fte: hours / productive, teams: list };
  });
}
