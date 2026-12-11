import {
  committedWork,
  improvementFromRow,
  improvementLabor,
  improvementOperations,
  priorityRank,
} from "./improvements";
import { laborResourceId } from "./labor";
import { planResourceRequirements } from "./plan-need";
import { operationalHoursInMonth } from "./team-capacity";
import type {
  ResourceSchedule,
  ResourceScheduleInput,
} from "./resource-schedule";

type Allocate = (
  input: ResourceScheduleInput,
  order?: readonly string[],
) => ResourceSchedule;
const EPS = 1e-6;
const compare = (a: number[], b: number[]) => {
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > EPS) return a[i] - b[i];
  }
  return 0;
};

/** Reuse the allocator, never patch its results or transfer reservations between runs.
 * Priorities select the initial order and break outcome ties; only explicit mandatory
 * ordering disables alternative sequences. A failed bounded search is not a proof.
 */
export function optimizeResourceSchedule(
  input: ResourceScheduleInput,
  allocate: Allocate,
): ResourceSchedule {
  const options = input.optimization || {};
  const bounded = (value: number | undefined, fallback: number, max: number) =>
    Number.isFinite(value)
      ? Math.max(1, Math.min(max, Math.floor(value!)))
      : fallback;
  const limit = bounded(options.maxCandidates, 128, 256);
  const initialLimit = Math.min(limit, 64);
  const repairs =
    options.maxRepairs === 0 ? 0 : bounded(options.maxRepairs, 8, 16);
  const selected = new Set(input.selectedIds);
  const rows = input.rows
    .filter((r) => r.kind === "initiative" && selected.has(r.id))
    .toSorted((a, b) => a.id.localeCompare(b.id));
  const source = new Map(input.rows.map((r) => [r.id, r]));
  // Full-plan staffing requirements retain all future work. Feasibility of a
  // delivered subset must charge only services with an actual forecast finish.
  const operatingShortfalls = (s: ResourceSchedule) => {
    const last = new Date(s.months.at(-1)!);
    const future = Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + 1, 1);
    const demand = new Map<string | null, number>();
    const supply = new Map<string | null, number>();
    for (const r of s.resources) {
      const position = input.workforce.positions.find((p) => p.id === r.id)!;
      supply.set(
        r.teamId,
        (supply.get(r.teamId) ?? 0) +
          operationalHoursInMonth(
            {
              hoursPerYear: r.availableFrom
                ? position.fte * (r.productiveHours ?? 0)
                : 0,
              startDate: r.availableFrom,
              endDate: r.availableThrough,
            },
            future,
          ),
      );
      const bau = (input.workforce.bauWork ?? [])
        .filter((b) => b.active && b.positionId === r.id)
        .reduce((n, b) => n + operationalHoursInMonth(b, future), 0);
      demand.set(
        r.teamId,
        (demand.get(r.teamId) ?? 0) +
          bau * input.assumptions.operationalMultiplier,
      );
    }
    for (const b of input.workforce.bauWork ?? []) {
      if (b.active && b.teamId && !b.positionId)
        demand.set(
          b.teamId,
          (demand.get(b.teamId) ?? 0) +
            operationalHoursInMonth(b, future) *
              input.assumptions.operationalMultiplier,
        );
    }
    const delivered = new Map(
      s.improvements
        .filter((i) => i.end && i.state === "scheduled")
        .map((i) => [i.id, i]),
    );
    for (const row of input.rows.filter(
      (r) =>
        r.kind === "initiative" &&
        (r.values.status === "completed" || delivered.has(r.id)),
    ))
      for (const o of improvementOperations(improvementFromRow(row))) {
        if (
          input.strategic &&
          o.hours < 0 &&
          delivered.get(row.id)?.conditional
        )
          continue;
        demand.set(
          o.teamId,
          (demand.get(o.teamId) ?? 0) +
            o.hours * input.assumptions.operationalMultiplier,
        );
      }
    return new Map(
      [...demand].map(([team, hours]) => [
        team,
        Math.max(0, hours - (supply.get(team) ?? 0)),
      ]),
    );
  };
  const assessOperations = (s: ResourceSchedule) => {
    const sustaining = operatingShortfalls(s);
    let changed = false;
    for (const i of s.improvements) {
      if (!i.end || i.conditional || i.state !== "scheduled") continue;
      const shortfall = improvementOperations(
        improvementFromRow(source.get(i.id)!),
      )
        .filter((o) => o.hours > 0)
        .reduce((n, o) => Math.max(n, sustaining.get(o.teamId) ?? 0), 0);
      if (shortfall > EPS) {
        i.conditional = true;
        i.feasible = false;
        i.constraints.push({
          type: "capacity",
          message:
            "Forecast-delivered ongoing operations exceed sustainable staffing capacity.",
          hours: shortfall,
        });
        changed = true;
      }
    }
    for (let pass = 0; pass < rows.length; pass++) {
      const conditional = new Set(
        s.improvements.filter((i) => i.conditional).map((i) => i.id),
      );
      let propagated = false;
      for (const i of s.improvements) {
        if (!i.end || i.conditional || i.state !== "scheduled") continue;
        if (
          ((source.get(i.id)?.values.dependencyIds as string[]) ?? []).some(
            (id) => conditional.has(id),
          )
        ) {
          i.conditional = true;
          i.feasible = false;
          i.constraints.push({
            type: "capacity",
            message:
              "Forecast depends on confirming sustainable operations for a prerequisite.",
          });
          propagated = changed = true;
        }
      }
      if (!propagated) break;
    }
    if (changed) s.resourceRequirements = planResourceRequirements(s);
  };
  const flexible = new Set(
    rows
      .filter((r) => {
        const imp = improvementFromRow(r);
        return (
          !["completed", "cancelled", "deferred"].includes(imp.status) &&
          !input.assumptions.improvements[r.id]?.fixed &&
          !(committedWork(r.values) && imp.startDate && imp.endDate) &&
          r.values.status !== "in-progress"
        );
      })
      .map((r) => r.id),
  );
  const score = (s: ResourceSchedule) => {
    const byId = new Map(s.improvements.map((i) => [i.id, i]));
    let violations = s.resources.reduce(
      (n, r) => n + r.months.filter((m) => m.remaining < -EPS).length,
      0,
    );
    let placed = 0,
      completed = 0,
      conditional = 0,
      outside = 0,
      preference = 0;
    let end = s.start;
    const active = s.improvements.filter(
      (i) => !["completed", "deferred"].includes(i.state),
    );
    for (const i of active) {
      const row = source.get(i.id)!;
      violations += i.constraints.filter((c) =>
        ["commitment", "invalid"].includes(c.type),
      ).length;
      if (i.start) {
        for (const dep of (row.values.dependencyIds as string[]) ?? []) {
          const d = byId.get(dep);
          const finish =
            d?.end ??
            (source.get(dep)?.values.status === "completed"
              ? (source.get(dep)?.values.endDate as string | null)
              : null);
          if (!finish || i.start <= finish) violations++;
        }
      }
      placed += i.allocations.reduce((n, a) => n + a.hours, 0);
      if (i.end && i.state === "scheduled" && i.feasible && !i.conditional)
        completed++;
      if (i.conditional) conditional++;
      if (i.end && i.end > s.end) outside++;
      if (i.end && i.end > end) end = i.end;
      const month = i.end
        ? s.months.filter((m) => m <= i.end!).length
        : s.months.length + 1;
      preference +=
        month *
        ((input.objectivePriorities?.[i.id] ?? 0) * 6 +
          priorityRank(
            input.assumptions.improvements[i.id]?.priority ??
              row.values.priority,
          ));
    }
    const pending = (s.unvalidatedOperations ?? []).reduce(
      (n, o) => n + Math.max(0, o.hours),
      0,
    );
    const sustainable = [...operatingShortfalls(s).values()].every(
      (h) => h <= EPS,
    );
    const feasible =
      violations === 0 &&
      active.every((i) => i.state === "scheduled" && i.end && i.feasible) &&
      conditional === 0 &&
      pending <= EPS &&
      outside === 0 &&
      sustainable;
    return [
      violations,
      feasible ? 0 : 1,
      -completed,
      -placed,
      conditional,
      pending,
      outside,
      Date.parse(end),
      preference,
    ];
  };
  let best = allocate(input);
  assessOperations(best);
  let bestScore = score(best);
  let bestOrder: readonly string[] | undefined;
  let evaluated = 1;
  const finish = (
    status: NonNullable<ResourceSchedule["optimization"]>["status"],
  ) => {
    // Extend the best portfolio by promoting unfinished prerequisite chains.
    // Keep every confirmed delivery from the initial search; never trade those
    // commitments for a larger but different portfolio. Orders are derived from
    // this input, not a saved reference schedule.
    if (
      bestScore[1] !== 0 &&
      !options.mandatoryPriorities &&
      evaluated < limit
    ) {
      const confirmed = (s: ResourceSchedule) =>
        new Set(
          s.improvements
            .filter((i) => i.end && i.feasible && !i.conditional)
            .map((i) => i.id),
        );
      const retained = confirmed(best);
      const order = bestOrder ?? rows.map((r) => r.id);
      const targets = rows.filter((r) => !retained.has(r.id));
      for (const target of targets) {
        if (evaluated >= limit || bestScore[1] === 0) break;
        search(
          [target.id, ...order.filter((id) => id !== target.id)],
          retained,
          limit,
        );
      }
      status =
        bestScore[1] === 0
          ? "feasible"
          : evaluated >= limit
            ? "budget-exhausted"
            : "unresolved";
    }
    best.optimization = { evaluated, limit, status };
    return best;
  };
  if (bestScore[1] === 0) return finish("not-needed");

  const search = (
    order?: readonly string[],
    retained?: ReadonlySet<string>,
    budget = initialLimit,
  ) => {
    let current = order ? allocate(input, order) : best;
    if (order) evaluated++;
    assessOperations(current);
    const consider = () => {
      if (
        retained &&
        (current.improvements.some(
          (i) =>
            i.conditional || (retained.has(i.id) && (!i.end || !i.feasible)),
        ) ||
          (current.unvalidatedOperations ?? []).some((o) => o.hours > EPS))
      )
        return;
      const candidateScore = score(current);
      if (compare(candidateScore, bestScore) < 0) {
        best = current;
        bestScore = candidateScore;
        bestOrder = order;
      }
    };
    consider();
    const earliest = new Map<string, string>();
    for (let pass = 0; pass < repairs && evaluated < budget; pass++) {
      let changed = false;
      for (const operation of current.unvalidatedOperations ?? []) {
        if (
          operation.reason !== "pending" ||
          !flexible.has(operation.improvementId)
        )
          continue;
        const initiative = current.improvements.find(
          (i) => i.id === operation.improvementId,
        );
        if (
          initiative?.constraints.some((c) =>
            ["external", "assignment"].includes(c.type),
          )
        )
          continue;
        const team = current.resourceRequirements?.teams.find(
          (t) => t.teamId === operation.teamId,
        );
        // Delaying go-live cannot cure a sustained shortage; never hide it at the
        // horizon boundary. External and unassigned demand also stay unresolved.
        if (
          !team?.capacityKnown ||
          (operatingShortfalls(current).get(operation.teamId) ?? 0) > EPS
        )
          continue;
        const date = current.months[operation.month];
        const original =
          input.assumptions.improvements[operation.improvementId]
            ?.earliestStart;
        if (date > (earliest.get(operation.improvementId) ?? original ?? "")) {
          earliest.set(operation.improvementId, date);
          changed = true;
        }
      }
      if (!changed) break;
      const improvements = { ...input.assumptions.improvements };
      for (const [id, date] of earliest)
        improvements[id] = {
          ...improvements[id],
          earliestStart: date,
        };
      current = allocate(
        { ...input, assumptions: { ...input.assumptions, improvements } },
        order,
      );
      evaluated++;
      assessOperations(current);
      consider();
      if (bestScore[1] === 0) return;
    }
  };
  search();
  if (bestScore[1] === 0) return finish("feasible");

  if (!options.mandatoryPriorities) {
    const successors = new Map(rows.map((r) => [r.id, [] as string[]]));
    for (const r of rows)
      for (const dep of (r.values.dependencyIds as string[]) ?? [])
        successors.get(dep)?.push(r.id);
    const depths = new Map<string, number>();
    const depth = (id: string, visiting = new Set<string>()): number => {
      if (visiting.has(id)) return 0;
      if (depths.has(id)) return depths.get(id)!;
      const next = new Set(visiting).add(id);
      const value = Math.max(
        0,
        ...(successors.get(id) ?? []).map((s) => 1 + depth(s, next)),
      );
      depths.set(id, value);
      return value;
    };
    const features = rows.map((r) => {
      const imp = improvementFromRow(r);
      return {
        id: r.id,
        depth: depth(r.id),
        labor: r.teamEfforts?.length
          ? r.teamEfforts.map((l) => ({
              teamId: laborResourceId(l),
              hours: l.hours,
            }))
          : improvementLabor(imp).lines,
        operations: improvementOperations(imp),
      };
    });
    // Scarce pools first. Alternate orders prioritize implementation and long
    // prerequisite chains, while deferring work that starts a large run rate.
    const pools = [...(best.resourceRequirements?.teams ?? [])]
      .filter((t) => t.managed && t.implementationHours > EPS)
      .sort((a, b) => {
        const pressure = (t: typeof a) =>
          (t.implementationHours +
            t.ongoingHoursPerMonth * best.months.length) /
          Math.max(1, t.productiveHours ?? 0);
        return (
          pressure(b) - pressure(a) ||
          (a.teamId ?? "").localeCompare(b.teamId ?? "")
        );
      });
    const free = (team: (typeof pools)[number]) =>
      Math.max(
        1,
        ((team.productiveHours ?? 0) -
          (
            best.requirements?.baselineOperational[team.teamId ?? ""] ?? []
          ).reduce((n, h) => n + h, 0)) /
          best.months.length,
      );
    // If implementation alone exceeds saved supply, favor finishing smaller
    // prerequisite chains instead of fragmenting every initiative across years.
    // This is still a bounded search, never an assertion that its result is optimal.
    if (
      pools.some(
        (t) =>
          t.capacityKnown &&
          t.implementationHours > free(t) * best.months.length + EPS,
      )
    ) {
      const scarce = pools
        .toSorted(
          (a, b) =>
            b.implementationHours / free(b) - a.implementationHours / free(a) ||
            (a.teamId ?? "").localeCompare(b.teamId ?? ""),
        )
        .slice(0, 2);
      const standardMonth = Math.max(
        1,
        (best.defaultProductiveHours ?? 0) / 12,
      );
      for (const chainWeight of [0, 0.05, 0.1]) {
        for (const operatingWeight of [4, 8, 12]) {
          if (evaluated >= initialLimit) return finish("budget-exhausted");
          const value = (f: (typeof features)[number]) =>
            -scarce.reduce(
              (n, t) =>
                n +
                f.labor
                  .filter((l) => l.teamId === t.teamId)
                  .reduce((n, l) => n + l.hours, 0) /
                  free(t),
              0,
            ) -
            (0.1 * f.labor.reduce((n, l) => n + l.hours, 0)) / standardMonth -
            (operatingWeight *
              f.operations.reduce((n, o) => n + Math.max(0, o.hours), 0)) /
              standardMonth +
            chainWeight * f.depth;
          search(
            features
              .toSorted(
                (a, b) => value(b) - value(a) || a.id.localeCompare(b.id),
              )
              .map((f) => f.id),
          );
          if (bestScore[1] === 0) return finish("feasible");
        }
      }
    }
    for (const pool of pools) {
      for (const chainWeight of [120, 0, 240]) {
        if (evaluated >= initialLimit) return finish("budget-exhausted");
        const value = (f: (typeof features)[number]) =>
          f.labor
            .filter((l) => l.teamId === pool.teamId)
            .reduce((n, l) => n + l.hours, 0) -
          100 *
            f.operations
              .filter((o) => o.teamId === pool.teamId)
              .reduce((n, o) => n + o.hours, 0) +
          chainWeight * f.depth;
        const order = features
          .toSorted((a, b) => value(b) - value(a) || a.id.localeCompare(b.id))
          .map((f) => f.id);
        search(order);
        if (bestScore[1] === 0) return finish("feasible");
      }
    }
  }
  return finish(evaluated >= limit ? "budget-exhausted" : "unresolved");
}
