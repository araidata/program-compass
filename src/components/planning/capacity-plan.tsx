"use client";
import { useState } from "react";
import { ArrowRight, Minus, Plus, RotateCcw } from "lucide-react";
import Link from "next/link";
import { Segmented } from "@/components/ui/segmented";
import { Tooltip } from "@/components/ui/tooltip";
import { compactNumber } from "@/lib/domain/roadmap-layout";
import { laborResourceId } from "@/lib/domain/labor";
import { resourceInScope } from "@/lib/domain/context";
import {
  defaultPlanningBoundary,
  planningWorkforce,
} from "@/lib/domain/planning-boundary";
import {
  deliveryOutcome,
  headcountTemplates,
  teamPressure,
  type AddedHeadcount,
  type DeliveryOutcome,
} from "@/lib/domain/priority-schedule";
import type {
  ResourceSchedule,
  ScheduledImprovement,
} from "@/lib/domain/resource-schedule";
import type { PlanningData } from "@/lib/domain/planning";
import type { WorkforceData } from "@/lib/domain/workforce";
import { cn } from "@/lib/utils";
import { monthYear } from "./roadmap-model";

const fmt = (n: number, digits = 0) =>
  n.toLocaleString("en-US", { maximumFractionDigits: digits });
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type Mix = { filled: number; vacant: number; proposed: number };
const emptyMix = (): Mix => ({ filled: 0, vacant: 0, proposed: 0 });

/** Why an initiative is not scheduled, reduced to one decision-relevant reason. */
function primaryReason(i: ScheduledImprovement) {
  const reasons = new Set(i.unallocated?.map((u) => u.reason));
  const types = new Set(i.constraints.map((c) => c.type));
  if (types.has("estimate")) return "Missing estimate";
  if (reasons.has("blocked") || types.has("dependency"))
    return "Waiting on prerequisite";
  if (reasons.has("capacity") || types.has("capacity")) return "Team capacity";
  if (reasons.has("external") || types.has("external"))
    return "Outside planning boundary";
  if (reasons.has("assignment") || types.has("assignment"))
    return "No staffed role";
  return "Beyond horizon";
}

/**
 * Capacity Plan: the staffing decision surface. Headcount mix, the effect of
 * simulated hires on delivery, each team's remaining shortage and the work
 * still unscheduled. Nothing here is saved; the simulation travels in the URL
 * so the Roadmap can draw the same schedule.
 */
export function CapacityPlan({
  workforce,
  planning,
  scopeKey,
  inScope,
  baseline,
  simulated,
  added,
  onAdded,
  hireFrom,
  hireOptions,
  onHireFrom,
  years,
  onYears,
  roadmapHref,
  teamName,
  readOnly = false,
}: {
  workforce: WorkforceData;
  planning: PlanningData;
  scopeKey: string | null;
  /** Initiative ids in the current organizational scope. */
  inScope: Set<string>;
  baseline: ResourceSchedule;
  simulated: ResourceSchedule | null;
  added: AddedHeadcount;
  onAdded: (next: AddedHeadcount) => void;
  hireFrom: string;
  hireOptions: string[];
  onHireFrom: (iso: string) => void;
  years: "3" | "5";
  onYears: (years: "3" | "5") => void;
  roadmapHref: string;
  teamName: (id: string) => string;
  readOnly?: boolean;
}) {
  const [showExternal, setShowExternal] = useState(false);
  const [showAllWork, setShowAllWork] = useState(false);
  const boundary = planningWorkforce(
    workforce,
    defaultPlanningBoundary(workforce),
  );
  const templates = headcountTemplates(boundary);
  const scoped = (id: string | null) =>
    resourceInScope(id ?? undefined, planning, scopeKey);
  const scopedSchedule = (s: ResourceSchedule): ResourceSchedule => ({
    ...s,
    improvements: s.improvements.filter((i) => inScope.has(i.id)),
  });
  const before = deliveryOutcome(scopedSchedule(baseline));
  const after = simulated ? deliveryOutcome(scopedSchedule(simulated)) : null;
  const totalAdded = Object.values(added).reduce((s, n) => s + n, 0);
  const current = simulated ?? baseline;

  // Headcount by status within the planning boundary and scope.
  const mixByTeam = new Map<string, Mix>();
  const total = emptyMix();
  for (const p of boundary.positions) {
    if (p.status === "eliminated") continue;
    const team = laborResourceId(p);
    if (!scoped(team)) continue;
    const key =
      p.status === "filled"
        ? "filled"
        : p.status === "vacant" || p.status === "approved_future"
          ? "vacant"
          : "proposed";
    total[key] += p.fte;
    if (team) {
      const mix = mixByTeam.get(team) ?? emptyMix();
      mix[key] += p.fte;
      mixByTeam.set(team, mix);
    }
  }
  const projected = total.filled + total.vacant + total.proposed + totalAdded;

  // Team rows: managed teams with work or headcount; collaborators summarized.
  const pressureBase = new Map(
    teamPressure(baseline, teamName, templates).map((t) => [t.id, t]),
  );
  const pressureSim = simulated
    ? new Map(
        teamPressure(simulated, teamName, templates).map((t) => [t.id, t]),
      )
    : null;
  const reqBase = new Map(
    (baseline.resourceRequirements?.teams ?? []).map((t) => [
      t.teamId ?? "",
      t,
    ]),
  );
  const reqSim = new Map(
    (current.resourceRequirements?.teams ?? []).map((t) => [t.teamId ?? "", t]),
  );
  const managedIds = new Set(
    [
      ...templates.keys(),
      ...[...reqBase.values()].filter((t) => t.managed).map((t) => t.teamId!),
    ].filter((id) => id && scoped(id)),
  );
  const teams = [...managedIds]
    .map((id) => {
      const rb = reqBase.get(id);
      const rs = reqSim.get(id);
      const p = pressureSim?.get(id) ?? pressureBase.get(id);
      return {
        id,
        name: teamName(id),
        role: templates.get(id)?.title ?? null,
        mix: mixByTeam.get(id) ?? emptyMix(),
        utilization: p?.utilization ?? null,
        unplacedBefore: Math.round(rb?.unscheduledHours ?? 0),
        unplacedAfter: Math.round(rs?.unscheduledHours ?? 0),
        implementation: Math.round(rb?.implementationHours ?? 0),
        stillNeeded: rs?.additionalFte ?? null,
        capacityKnown: rs?.capacityKnown ?? true,
        added: added[id] ?? 0,
      };
    })
    .filter(
      (t) =>
        t.implementation > 0 ||
        t.added > 0 ||
        t.mix.filled + t.mix.vacant + t.mix.proposed > 0,
    )
    .sort(
      (a, b) =>
        b.unplacedBefore - a.unplacedBefore ||
        (b.stillNeeded ?? 0) - (a.stillNeeded ?? 0) ||
        (b.utilization ?? 0) - (a.utilization ?? 0) ||
        a.name.localeCompare(b.name),
    );
  const external = [...reqSim.values()].filter(
    (t) => !t.managed && scoped(t.teamId),
  );
  const externalHours = external.reduce((n, t) => n + t.unscheduledHours, 0);
  const stillNeededTotal = teams.reduce((n, t) => n + (t.stillNeeded ?? 0), 0);

  const set = (id: string, n: number) =>
    onAdded({ ...added, [id]: Math.max(0, Math.min(20, n)) });

  const work = current.improvements
    .filter(
      (i) =>
        inScope.has(i.id) &&
        (i.state === "unscheduled" || (i.state === "scheduled" && !i.end)),
    )
    .map((i) => {
      const lines = i.unallocated ?? [];
      const byTeam = new Map<string | null, number>();
      for (const l of lines)
        byTeam.set(l.teamId, (byTeam.get(l.teamId) ?? 0) + l.hours);
      const [team, hours] = [...byTeam].sort((a, b) => b[1] - a[1])[0] ?? [
        null,
        i.unmetHours,
      ];
      return {
        id: i.id,
        title: i.title,
        reason: primaryReason(i),
        team: team ? teamName(team) : null,
        hours: Math.round(lines.reduce((n, l) => n + l.hours, 0) || hours),
      };
    })
    .sort((a, b) => b.hours - a.hours);
  const reasonCounts = [
    ...work.reduce(
      (m, w) => m.set(w.reason, (m.get(w.reason) ?? 0) + 1),
      new Map<string, number>(),
    ),
  ].sort((a, b) => b[1] - a[1]);
  const visibleWork = showAllWork ? work : work.slice(0, 8);
  const firstFy =
    Number(baseline.start.slice(0, 4)) +
    (baseline.start.slice(5, 7) === "01" ? 0 : 1);
  const fyLabel = `FY${firstFy}–FY${firstFy + Number(years) - 1}`;

  return (
    <div className="space-y-3">
      {/* Controls: horizon, hire timing, reset, hand-off to the Roadmap. */}
      <div className="print-hidden flex flex-wrap items-center gap-x-4 gap-y-2">
        <Segmented
          size="sm"
          label="Planning horizon"
          value={years}
          onChange={onYears}
          options={[
            { value: "3", label: "3 years" },
            { value: "5", label: "5 years" },
          ]}
        />
        <span className="text-meta text-muted-foreground tabular">
          {fyLabel} · placed by priority, prerequisites and team capacity
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {!readOnly && (
            <label className="flex items-center gap-2 text-meta text-muted-foreground">
              Simulated hires start
              <select
                value={hireFrom}
                onChange={(e) => onHireFrom(e.target.value)}
                className="h-7 rounded-md border bg-card px-2 text-meta text-foreground"
              >
                {hireOptions.map((d) => (
                  <option key={d} value={d}>
                    {monthYear(d)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {totalAdded > 0 && !readOnly && (
            <button
              type="button"
              onClick={() => onAdded({})}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border bg-card px-2.5 text-meta font-medium text-foreground hover:bg-hover"
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Clear hires
            </button>
          )}
          <Link
            href={roadmapHref}
            className="inline-flex h-7 items-center gap-1.5 rounded-md bg-primary px-3 text-meta font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            {totalAdded > 0 ? "View scenario on Roadmap" : "View on Roadmap"}
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-3">
        <HeadcountPanel
          mix={total}
          added={totalAdded}
          projected={projected}
          stillNeeded={stillNeededTotal}
          className="col-span-12 xl:col-span-5"
        />
        <OutcomePanel
          before={before}
          after={after}
          added={totalAdded}
          fyLabel={fyLabel}
          className="col-span-12 xl:col-span-7"
        />
      </div>

      <div className="grid grid-cols-12 items-start gap-3">
        <section
          aria-label="Team staffing"
          className="col-span-12 overflow-hidden rounded-lg border bg-card xl:col-span-8"
        >
          <header className="flex items-baseline justify-between gap-3 border-b border-hairline px-4 py-2.5">
            <h2 className="text-dense font-semibold text-foreground">
              Team staffing
            </h2>
            <span className="text-meta text-muted-foreground">
              Ordered by unplaced work · FTE
            </span>
          </header>
          <table className="w-full table-fixed text-dense tabular">
            <colgroup>
              <col />
              <col className="w-16" />
              <col className="w-16" />
              <col className="w-20" />
              <col className="w-36" />
              <col className="w-24" />
              <col className="w-24" />
              <col className="w-32" />
            </colgroup>
            <thead>
              <tr className="text-left text-meta text-muted-foreground">
                <th className="px-4 py-2 font-medium">Team</th>
                <th className="px-2 py-2 text-right font-medium">Filled</th>
                <th className="px-2 py-2 text-right font-medium">Vacant</th>
                <th className="px-2 py-2 text-right font-medium">Proposed</th>
                <th className="px-3 py-2 font-medium">Load</th>
                <th className="px-2 py-2 text-right font-medium">
                  <Tooltip content="Implementation hours the schedule could not place within the horizon. Baseline → with simulated hires.">
                    <span tabIndex={0}>Unplaced h</span>
                  </Tooltip>
                </th>
                <th className="px-2 py-2 text-right font-medium">
                  <Tooltip content="Lower-bound additional FTE still required after simulated hires, from the whole-plan requirement.">
                    <span tabIndex={0}>Still needed</span>
                  </Tooltip>
                </th>
                <th className="px-4 py-2 text-right font-medium">
                  Simulated hires
                </th>
              </tr>
            </thead>
            <tbody>
              {teams.map((t) => (
                <tr
                  key={t.id}
                  className={cn(
                    "border-t border-hairline",
                    t.added > 0 && "bg-primary/5",
                  )}
                >
                  <td className="px-4 py-1.5">
                    <span
                      className="block truncate font-medium text-foreground"
                      title={t.name}
                    >
                      {t.name}
                    </span>
                    {(t.role || t.id.startsWith("pillar:")) && (
                      <span className="block truncate text-meta text-muted-foreground">
                        {t.id.startsWith("pillar:") ? "Pillar-level · " : ""}
                        {t.role}
                      </span>
                    )}
                  </td>
                  <Num value={t.mix.filled} />
                  <Num value={t.mix.vacant} tone="caution" />
                  <Num value={t.mix.proposed} />
                  <td className="w-28 px-3 py-1.5">
                    <LoadBar value={t.utilization} />
                  </td>
                  <td className="px-2 py-1.5 text-right whitespace-nowrap">
                    <Delta
                      before={t.unplacedBefore}
                      after={simulated ? t.unplacedAfter : null}
                      format={(n) => compactNumber(n)}
                    />
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    {!t.implementation ? (
                      <span className="text-muted-foreground/60">–</span>
                    ) : t.stillNeeded === null || !t.capacityKnown ? (
                      <span className="text-muted-foreground">Unknown</span>
                    ) : t.stillNeeded > 0.005 ? (
                      <span className="font-semibold text-caution">
                        {fmt(t.stillNeeded, 1)}
                      </span>
                    ) : (
                      <span className="text-positive">0</span>
                    )}
                  </td>
                  <td className="px-4 py-1.5">
                    {t.role && !readOnly ? (
                      <Stepper
                        team={t.name}
                        role={t.role}
                        value={t.added}
                        onChange={(n) => set(t.id, n)}
                      />
                    ) : (
                      <span className="block text-right text-meta text-muted-foreground">
                        {t.role ? `+${t.added}` : "No delivery role"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {external.length > 0 && (
                <tr className="border-t border-hairline bg-muted/40">
                  <td colSpan={8} className="px-4 py-1.5">
                    <button
                      type="button"
                      aria-expanded={showExternal}
                      onClick={() => setShowExternal((v) => !v)}
                      className="flex w-full items-center justify-between gap-3 text-left text-meta text-muted-foreground hover:text-foreground"
                    >
                      <span>
                        <span className="font-medium text-foreground">
                          Outside the planning boundary
                        </span>{" "}
                        · {plural(external.length, "team")} ·{" "}
                        {fmt(externalHours)} h need coordination, not hires
                      </span>
                      <span>{showExternal ? "Hide" : "Show"}</span>
                    </button>
                    {showExternal && (
                      <ul className="mt-1.5 grid grid-cols-3 gap-x-6 gap-y-0.5 pb-1 text-meta">
                        {external
                          .toSorted(
                            (a, b) => b.unscheduledHours - a.unscheduledHours,
                          )
                          .map((t) => (
                            <li
                              key={t.teamId ?? "none"}
                              className="flex justify-between gap-2"
                            >
                              <span className="truncate">
                                {t.teamId ? teamName(t.teamId) : "Unassigned"}
                              </span>
                              <span className="text-muted-foreground tabular">
                                {fmt(t.unscheduledHours)} h
                              </span>
                            </li>
                          ))}
                      </ul>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        <section
          aria-label="Unscheduled work"
          className="col-span-12 overflow-hidden rounded-lg border bg-card xl:col-span-4"
        >
          <header className="border-b border-hairline px-4 py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-dense font-semibold text-foreground">
                Unscheduled work
              </h2>
              <span className="text-meta text-muted-foreground tabular">
                {work.length
                  ? `${plural(work.length, "initiative")}${simulated ? " · with hires" : ""}`
                  : "None"}
              </span>
            </div>
            {reasonCounts.length > 0 && (
              <p className="mt-1 flex flex-wrap gap-1.5">
                {reasonCounts.map(([reason, n]) => (
                  <span
                    key={reason}
                    className="rounded-full bg-muted px-2 py-0.5 text-meta text-muted-foreground"
                  >
                    {reason} <span className="text-foreground">{n}</span>
                  </span>
                ))}
              </p>
            )}
          </header>
          {work.length ? (
            <ul className="divide-y divide-hairline">
              {visibleWork.map((w) => (
                <li key={w.id} className="px-4 py-1.5">
                  <span
                    className="block truncate text-dense text-foreground"
                    title={w.title}
                  >
                    {w.title}
                  </span>
                  <span className="flex justify-between gap-2 text-meta text-muted-foreground">
                    <span className="truncate">
                      {w.reason}
                      {w.team ? ` · ${w.team}` : ""}
                    </span>
                    {w.hours > 0 && (
                      <span className="tabular">{fmt(w.hours)} h</span>
                    )}
                  </span>
                </li>
              ))}
              {work.length > 8 && (
                <li className="px-4 py-1.5">
                  <button
                    type="button"
                    onClick={() => setShowAllWork((v) => !v)}
                    className="text-meta font-medium text-link hover:underline"
                  >
                    {showAllWork ? "Show fewer" : `Show all ${work.length}`}
                  </button>
                </li>
              )}
            </ul>
          ) : (
            <p className="px-4 py-6 text-center text-dense text-muted-foreground">
              Every initiative is scheduled within {fyLabel}.
            </p>
          )}
        </section>
      </div>
      <p className="text-meta text-muted-foreground">
        Capacity counts filled positions, and vacant or approved positions from
        their planned fill date. Proposed positions add no capacity until
        approved. Simulated hires are not saved.
      </p>
    </div>
  );
}

function HeadcountPanel({
  mix,
  added,
  projected,
  stillNeeded,
  className,
}: {
  mix: Mix;
  added: number;
  projected: number;
  stillNeeded: number;
  className?: string;
}) {
  const segments = [
    {
      key: "filled",
      label: "Filled",
      value: mix.filled,
      bar: "bg-primary",
    },
    {
      key: "vacant",
      label: "Vacant",
      value: mix.vacant,
      bar: "bg-caution",
    },
    {
      key: "proposed",
      label: "Proposed",
      value: mix.proposed,
      bar: "bg-muted-foreground/45",
    },
    {
      key: "added",
      label: "Simulated hires",
      value: added,
      bar: "bg-primary/35 ring-1 ring-inset ring-primary",
    },
  ];
  return (
    <section
      aria-label="Headcount"
      className={cn("rounded-lg border bg-card px-4 py-3", className)}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-dense font-semibold text-foreground">Headcount</h2>
        <span className="text-meta text-muted-foreground">
          Planning boundary · FTE
        </span>
      </div>
      <div className="mt-2 flex items-end gap-6">
        <div>
          <span className="block text-meta text-muted-foreground">Current</span>
          <span className="text-metric font-semibold text-foreground tabular">
            {fmt(mix.filled, 1)}
          </span>
        </div>
        <div>
          <span className="block text-meta text-muted-foreground">
            Simulated
          </span>
          <span
            className={cn(
              "text-metric font-semibold tabular",
              added ? "text-primary" : "text-muted-foreground",
            )}
          >
            +{added}
          </span>
        </div>
        <div>
          <span className="block text-meta text-muted-foreground">
            Projected total
          </span>
          <span className="text-metric font-semibold text-foreground tabular">
            {fmt(projected, 1)}
          </span>
        </div>
        <div className="ml-auto text-right">
          <span className="block text-meta text-muted-foreground">
            Still needed
          </span>
          <span
            className={cn(
              "text-metric font-semibold tabular",
              stillNeeded > 0.005 ? "text-caution" : "text-positive",
            )}
          >
            {stillNeeded > 0.005 ? fmt(stillNeeded, 1) : "0"}
          </span>
        </div>
      </div>
      <div
        aria-hidden="true"
        className="mt-2.5 flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted"
      >
        {segments
          .filter((s) => s.value > 0)
          .map((s) => (
            <span
              key={s.key}
              className={cn("rounded-full", s.bar)}
              style={{ flex: s.value }}
            />
          ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-meta text-muted-foreground">
        {segments.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className={cn("size-2 rounded-full", s.bar)} />
            {s.label}
            <span className="font-medium text-foreground tabular">
              {fmt(s.value, 1)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OutcomePanel({
  before,
  after,
  added,
  fyLabel,
  className,
}: {
  before: DeliveryOutcome;
  after: DeliveryOutcome | null;
  added: number;
  fyLabel: string;
  className?: string;
}) {
  const finish = (o: DeliveryOutcome) =>
    o.allComplete ? monthYear(o.allComplete) : "Not within horizon";
  const rows: {
    label: string;
    hint: string;
    before: string;
    after?: string;
    better?: boolean;
    worse?: boolean;
  }[] = [
    {
      label: "Scheduled initiatives",
      hint: `Placed to finish within ${fyLabel}`,
      before: `${before.scheduled} of ${before.active}`,
      after: after ? `${after.scheduled} of ${after.active}` : undefined,
      better: !!after && after.scheduled > before.scheduled,
      worse: !!after && after.scheduled < before.scheduled,
    },
    {
      label: "Unplaced workload",
      hint: "Implementation hours with no team time in the horizon",
      before: `${fmt(before.unplacedHours)} h`,
      after: after ? `${fmt(after.unplacedHours)} h` : undefined,
      better: !!after && after.unplacedHours < before.unplacedHours,
      worse: !!after && after.unplacedHours > before.unplacedHours,
    },
    {
      label: "Late against target",
      hint: "Scheduled initiatives finishing after their target",
      before: String(before.late),
      after: after ? String(after.late) : undefined,
      better: !!after && after.late < before.late,
      worse: !!after && after.late > before.late,
    },
    {
      label: "All work complete",
      hint: "Shown only when every initiative is scheduled",
      before: finish(before),
      after: after ? finish(after) : undefined,
      better:
        !!after &&
        !!after.allComplete &&
        (!before.allComplete || after.allComplete < before.allComplete),
    },
  ];
  return (
    <section
      aria-label="Delivery impact"
      className={cn("rounded-lg border bg-card", className)}
    >
      <table className="w-full text-dense tabular">
        <thead>
          <tr className="text-left text-meta text-muted-foreground">
            <th className="px-4 pt-3 pb-1.5 font-medium">
              <span className="text-dense font-semibold text-foreground">
                Delivery impact
              </span>
            </th>
            <th className="px-3 pt-3 pb-1.5 text-right font-medium">
              Baseline
            </th>
            <th className="px-4 pt-3 pb-1.5 text-right font-medium">
              {after ? (
                <span className="text-primary">
                  With +{added} hire{added === 1 ? "" : "s"}
                </span>
              ) : (
                "Simulated"
              )}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-hairline">
              <td className="px-4 py-1.5">
                <Tooltip content={r.hint}>
                  <span tabIndex={0} className="text-foreground">
                    {r.label}
                  </span>
                </Tooltip>
              </td>
              <td className="px-3 py-1.5 text-right text-foreground">
                {r.before}
              </td>
              <td
                className={cn(
                  "px-4 py-1.5 text-right",
                  !r.after
                    ? "text-muted-foreground"
                    : r.better
                      ? "font-semibold text-positive"
                      : r.worse
                        ? "font-semibold text-caution"
                        : "text-foreground",
                )}
              >
                {r.after ?? "Add hires to compare"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Num({ value, tone }: { value: number; tone?: "caution" }) {
  return (
    <td
      className={cn(
        "px-2 py-1.5 text-right",
        !value
          ? "text-muted-foreground/60"
          : tone === "caution"
            ? "text-caution"
            : "text-foreground",
      )}
    >
      {value ? fmt(value, 1) : "–"}
    </td>
  );
}

function LoadBar({ value }: { value: number | null }) {
  if (value === null)
    return (
      <span className="text-meta text-muted-foreground">No free time</span>
    );
  const pct = Math.round(Math.min(value, 1) * 100);
  return (
    <span className="flex items-center gap-2" title={`${pct}% of free time`}>
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <span
          className={cn(
            "block h-full rounded-full",
            pct >= 90 ? "bg-caution" : "bg-primary",
          )}
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="w-8 text-right text-meta text-muted-foreground">
        {pct}%
      </span>
    </span>
  );
}

function Delta({
  before,
  after,
  format,
}: {
  before: number;
  after: number | null;
  format: (n: number) => string;
}) {
  if (after === null || after === before)
    return (
      <span className={before ? "text-foreground" : "text-muted-foreground"}>
        {before ? format(before) : "–"}
      </span>
    );
  return (
    <span>
      <span className="text-muted-foreground line-through decoration-1">
        {format(before)}
      </span>{" "}
      <span
        className={cn(
          "font-semibold",
          after < before ? "text-positive" : "text-caution",
        )}
      >
        {after ? format(after) : "0"}
      </span>
    </span>
  );
}

function Stepper({
  team,
  role,
  value,
  onChange,
}: {
  team: string;
  role: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <span className="flex items-center justify-end gap-1">
      <button
        type="button"
        aria-label={`Remove a ${role} from ${team}`}
        disabled={value === 0}
        onClick={() => onChange(value - 1)}
        className="grid size-6 place-items-center rounded-md border bg-card text-foreground hover:bg-hover disabled:opacity-40"
      >
        <Minus aria-hidden="true" className="size-3" />
      </button>
      <span
        aria-live="polite"
        aria-label={`${value} simulated for ${team}`}
        className={cn(
          "w-7 text-center font-semibold",
          value ? "text-primary" : "text-muted-foreground",
        )}
      >
        +{value}
      </span>
      <button
        type="button"
        aria-label={`Add a ${role} to ${team}`}
        onClick={() => onChange(value + 1)}
        className="grid size-6 place-items-center rounded-md border bg-card text-foreground hover:bg-hover"
      >
        <Plus aria-hidden="true" className="size-3" />
      </button>
    </span>
  );
}
