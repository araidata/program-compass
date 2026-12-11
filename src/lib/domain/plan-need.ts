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

/** Whole-plan lower bounds: every allocated and unallocated hour stays in its saved pool.
 * Spare capacity is netted by pool; blocked work is not automatically equated to hires.
 * Timing, named-role constraints and unknown collaborators still require schedule validation. */
export function planResourceRequirements(schedule: ResourceSchedule) {
  const years = schedule.months.length / 12;
  const pools = new Map<
    string,
    {
      teamId: string | null;
      implementationHours: number;
      scheduledHours: number;
      unscheduledHours: number;
      ongoingHoursPerMonth: number;
    }
  >();
  const pool = (teamId: string | null) => {
    const key = teamId ?? "";
    let value = pools.get(key);
    if (!value) {
      value = {
        teamId,
        implementationHours: 0,
        scheduledHours: 0,
        unscheduledHours: 0,
        ongoingHoursPerMonth: 0,
      };
      pools.set(key, value);
    }
    return value;
  };
  const positionTeam = new Map(schedule.resources.map((r) => [r.id, r.teamId]));
  for (const resource of schedule.resources) pool(resource.teamId);
  for (const teamId of Object.keys(
    schedule.requirements?.baselineOperational ?? {},
  ))
    pool(teamId || null);
  for (const improvement of schedule.improvements) {
    if (["completed", "deferred"].includes(improvement.state)) continue;
    for (const a of improvement.allocations) {
      const p = pool(positionTeam.get(a.positionId) ?? null);
      p.implementationHours += a.hours;
      p.scheduledHours += a.hours;
    }
    const lines = improvement.unallocated ?? [];
    for (const line of lines) {
      const p = pool(line.teamId);
      p.implementationHours += line.hours;
      p.unscheduledHours += line.hours;
    }
    const residual = Math.max(
      0,
      improvement.unmetHours - lines.reduce((n, l) => n + l.hours, 0),
    );
    if (residual > 1e-7) {
      const missing = pool(null);
      missing.implementationHours += residual;
      missing.unscheduledHours += residual;
    }
  }
  for (const operation of schedule.requirements?.operations ?? [])
    pool(operation.teamId).ongoingHoursPerMonth += operation.hoursPerMonth;
  for (const operation of schedule.unvalidatedOperations ?? [])
    pool(operation.teamId);
  const teams = [...pools.values()]
    .filter(
      (p) =>
        p.implementationHours > 1e-7 ||
        p.ongoingHoursPerMonth > 1e-7 ||
        (schedule.unvalidatedOperations ?? []).some(
          (o) => o.teamId === p.teamId && o.hours > 0,
        ) ||
        (schedule.requirements?.baselineOperational[p.teamId ?? ""] ?? []).some(
          (h) => h > 0,
        ),
    )
    .map((p) => {
      const resources = schedule.resources.filter((r) => r.teamId === p.teamId);
      const managed =
        !!p.teamId &&
        (schedule.requirements?.resourceKinds[p.teamId] === "managed" ||
          (resources.length > 0 &&
            schedule.requirements?.resourceKinds[p.teamId] !== "external"));
      const capacityKnown =
        managed && resources.every((r) => r.productiveHours !== null);
      const productiveHours = resources.reduce(
        (n, r) => n + r.months.reduce((s, m) => s + m.productive, 0),
        0,
      );
      const baseline =
        schedule.requirements?.baselineOperational[p.teamId ?? ""] ?? [];
      const annualBaseline = baseline.slice(-12).reduce((n, h) => n + h, 0);
      const annualProductive = resources.reduce(
        (n, r) => n + r.months.slice(-12).reduce((s, m) => s + m.productive, 0),
        0,
      );
      // Reservations include BAU/completed commitments and operations after delivery.
      // Pending operations remain demand even though they could not be reserved.
      const pending = (schedule.unvalidatedOperations ?? []).filter(
        (o) => o.teamId === p.teamId,
      );
      const operationalHours =
        resources.reduce(
          (n, r) => n + r.months.reduce((s, m) => s + m.operational, 0),
          0,
        ) +
        (resources.length ? 0 : baseline.reduce((n, h) => n + h, 0)) +
        pending.reduce((n, o) => n + o.hours, 0);
      const peakMonthlyShortfall = Math.max(
        0,
        ...schedule.months.map(
          (_, i) =>
            resources.reduce(
              (n, r) =>
                n +
                r.months[i].allocated +
                r.months[i].operational -
                r.months[i].productive,
              0,
            ) +
            (resources.length ? 0 : (baseline[i] ?? 0)) +
            pending
              .filter((o) => o.month === i)
              .reduce((n, o) => n + o.hours, 0),
        ),
      );
      const additionalHours = capacityKnown
        ? Math.max(
            0,
            p.implementationHours + operationalHours - productiveHours,
          )
        : null;
      const sustainingHours = capacityKnown
        ? Math.max(
            0,
            p.ongoingHoursPerMonth * 12 + annualBaseline - annualProductive,
          )
        : null;
      const denominator = schedule.defaultProductiveHours;
      const additionalFte =
        additionalHours === 0 && peakMonthlyShortfall === 0
          ? 0
          : additionalHours !== null && denominator && denominator > 0
            ? Math.max(
                additionalHours / (denominator * years),
                peakMonthlyShortfall / (denominator / 12),
              )
            : null;
      const sustainingFte =
        sustainingHours === 0
          ? 0
          : sustainingHours !== null && denominator && denominator > 0
            ? sustainingHours / denominator
            : null;
      return {
        ...p,
        operationalHours,
        unmetOperationalHours:
          (resources.length ? 0 : baseline.reduce((n, h) => n + h, 0)) +
          pending.reduce((n, o) => n + o.hours, 0),
        peakMonthlyShortfall: capacityKnown ? peakMonthlyShortfall : null,
        sustainingHours,
        sustainingFte,
        sustainingPositions:
          sustainingFte === null
            ? null
            : Math.ceil(Math.max(0, sustainingFte - 1e-9)),
        managed,
        capacityKnown,
        productiveHours: capacityKnown ? productiveHours : null,
        additionalHours,
        additionalFte,
        minimumPositions:
          additionalFte === null
            ? null
            : Math.ceil(Math.max(0, additionalFte - 1e-9)),
      };
    });
  return {
    years,
    teams,
    implementationHours: teams.reduce((n, t) => n + t.implementationHours, 0),
    scheduledHours: teams.reduce((n, t) => n + t.scheduledHours, 0),
    unscheduledHours: teams.reduce((n, t) => n + t.unscheduledHours, 0),
    ongoingHoursPerMonth: teams.reduce((n, t) => n + t.ongoingHoursPerMonth, 0),
    additionalFte: teams.reduce((n, t) => n + (t.additionalFte ?? 0), 0),
    sustainingFte: teams.reduce((n, t) => n + (t.sustainingFte ?? 0), 0),
    sustainingPositions: teams.reduce(
      (n, t) => n + (t.sustainingPositions ?? 0),
      0,
    ),
    unmetOperationalHours: teams.reduce(
      (n, t) => n + t.unmetOperationalHours,
      0,
    ),
    deliveryValidated:
      !schedule.improvements.some(
        (i) =>
          !["completed", "deferred"].includes(i.state) &&
          (i.state !== "scheduled" || !i.end || i.conditional || !i.feasible),
      ) &&
      !(schedule.unvalidatedOperations ?? []).some((o) => o.hours > 1e-7) &&
      !teams.some((t) => t.unmetOperationalHours > 1e-7),
    complete:
      teams.every((t) => t.additionalFte !== null) &&
      !schedule.improvements.some((i) =>
        i.constraints.some(
          (c) => c.type === "estimate" || c.type === "invalid",
        ),
      ),
    minimumPositions: teams.reduce((n, t) => n + (t.minimumPositions ?? 0), 0),
  };
}
