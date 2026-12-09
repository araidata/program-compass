"use client";
import { compactNumber } from "@/lib/domain/roadmap-layout";
import {
  capacityShortfalls,
  type CapacityView,
} from "@/lib/domain/capacity-strip";
import { Metric, MetricStrip } from "@/components/ui/metric";
import {
  currencyFormat,
  fiscalYearOf,
  monthYear,
  monthsLate,
  type ObjectiveLane,
  type RoadmapItem,
} from "./roadmap-model";

/** Historical gap-view contract; no automated projection is shown on Roadmap. */
export type CoverageTotals = {
  basis?: "scenario" | "intended";
  openLevels: number;
  approvedLevels: number;
  potentialLevels: number;
  capabilities: number;
  horizonYear: number;
};

const INACTIVE = ["cancelled", "deferred"];
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Leadership summary of the plan shown below it: what is planned, which
 * objectives land on time, what delivers this year, the work and known cost it
 * takes, and where team capacity falls short. Every figure is calculated from
 * the same items, objective lanes and capacity as the timeline. */
export function RoadmapSummary({
  items,
  lanes = [],
  capacity,
  scoped = false,
  today,
  fiscalStartMonth = 1,
  horizonEnd,
  capacityHref,
  outcome,
}: {
  items: RoadmapItem[];
  lanes?: ObjectiveLane[];
  capacity?: CapacityView;
  scoped?: boolean;
  today: string;
  fiscalStartMonth?: number;
  /** Last day of a calculated schedule; later finishes count as unscheduled. */
  horizonEnd?: string;
  /** Capacity Plan link carrying the current horizon and simulation. */
  capacityHref?: string;
  /** Calculated schedule result; its unscheduled count is authoritative. */
  outcome?: { active: number; scheduled: number; unscheduled: number };
}) {
  const active = items.filter((i) => !INACTIVE.includes(i.status));
  const inProgress = active.filter((i) => i.status === "in-progress").length;
  const completed = active.filter((i) => i.status === "completed").length;
  const planned = active.length - inProgress - completed;

  const objectives = lanes.filter(
    (l) => l.key !== "none" && l.targetEnd && l.items.length,
  );
  const late = objectives.filter((l) => l.late);
  const onTarget = objectives.filter((l) => l.completion && !l.late);
  const pending = objectives.length - late.length - onTarget.length;

  const fy = fiscalYearOf(today, fiscalStartMonth);
  const scheduled = active.filter(
    (i) =>
      i.end &&
      !i.unscheduled &&
      (!horizonEnd || i.end.slice(0, 10) <= horizonEnd),
  );
  const unscheduled = active.filter((i) => !scheduled.includes(i));
  const finishingThisYear = scheduled.filter(
    (i) => fiscalYearOf(i.end!, fiscalStartMonth) === fy,
  );
  // The next delivery within this fiscal year, never an earlier date.
  const next = finishingThisYear
    .filter((i) => i.end!.slice(0, 10) >= today && i.status !== "completed")
    .sort((a, b) => a.end!.localeCompare(b.end!))[0];

  const estimated = active.filter((i) => i.hours != null);
  const hours = estimated.reduce((sum, i) => sum + i.hours!, 0);
  const missing = active.length - estimated.length;
  const currency = active.find(
    (i) => i.oneTimeCost || i.recurringCost,
  )?.currency;
  const oneTime = active.reduce((s, i) => s + (i.oneTimeCost ?? 0), 0);
  const recurring = active.reduce((s, i) => s + (i.recurringCost ?? 0), 0);
  const costed = active.filter((i) => i.oneTimeCost || i.recurringCost).length;

  const shortfalls = capacity ? capacityShortfalls(capacity) : [];
  const worst = shortfalls[0];
  return (
    <MetricStrip columns={6} className="print-hidden">
      <Metric
        label="Initiatives"
        value={active.length}
        detail={`${inProgress} in progress · ${planned} planned · ${completed} completed`}
      >
        <span
          aria-hidden="true"
          className="flex h-1.5 gap-0.5 overflow-hidden rounded-full"
        >
          {inProgress > 0 && (
            <span
              className="rounded-full bg-[var(--roadmap-progress)]"
              style={{ flex: inProgress }}
            />
          )}
          {planned > 0 && (
            <span
              className="rounded-full bg-[var(--roadmap-track)]"
              style={{ flex: planned }}
            />
          )}
          {completed > 0 && (
            <span
              className="rounded-full bg-[var(--roadmap-done)]"
              style={{ flex: completed }}
            />
          )}
        </span>
      </Metric>
      <Metric
        label="Objectives on target"
        value={objectives.length ? onTarget.length : "—"}
        unit={objectives.length ? `of ${objectives.length}` : undefined}
        detail={
          !objectives.length ? (
            "No objectives with a target"
          ) : late.length ? (
            <span title={late.map((l) => l.label).join(", ")}>
              <span className="font-medium text-caution">
                {late.length} late
              </span>{" "}
              · up to{" "}
              {Math.max(
                ...late.map((l) => monthsLate(l.completion!, l.targetEnd!)),
              )}{" "}
              mo
            </span>
          ) : pending ? (
            `${pending} awaiting schedule`
          ) : (
            "All on target"
          )
        }
      >
        {objectives.length > 0 && (
          <span aria-hidden="true" className="flex gap-1">
            {objectives.map((l) => (
              <span
                key={l.key}
                title={l.label}
                className={
                  l.late
                    ? "h-1.5 flex-1 rounded-full bg-[var(--roadmap-overrun)]"
                    : l.completion
                      ? "h-1.5 flex-1 rounded-full bg-[var(--roadmap-progress)]"
                      : "h-1.5 flex-1 rounded-full bg-[var(--roadmap-track)]"
                }
              />
            ))}
          </span>
        )}
      </Metric>
      <Metric
        label={`Delivering in FY${fy}`}
        value={finishingThisYear.length}
        detail={
          next ? (
            <span className="block truncate" title={next.title}>
              Next: {next.short} · {monthYear(next.end!)}
            </span>
          ) : (
            "Nothing scheduled to finish"
          )
        }
      />
      <Metric
        label="Implementation effort"
        value={estimated.length ? `${compactNumber(hours)}` : "—"}
        unit={estimated.length ? "hours" : undefined}
        detail={
          missing
            ? `${plural(missing, "estimate")} to refine`
            : "Estimated implementation work"
        }
      />
      <Metric
        label={scoped ? "Initiative cost" : "Known cost"}
        value={currency && oneTime ? currencyFormat(oneTime, currency) : "—"}
        unit={currency && oneTime ? "one-time" : undefined}
        detail={
          currency && recurring
            ? `${currencyFormat(recurring, currency)}/yr recurring · ${costed} costed`
            : costed
              ? `${costed} of ${active.length} costed`
              : "No cost estimates entered"
        }
      />
      {horizonEnd ? (
        <Metric
          label="Unscheduled"
          value={outcome?.unscheduled ?? unscheduled.length}
          unit={`of ${outcome?.active ?? active.length}`}
          href={capacityHref}
          detail={
            outcome && scheduled.length > outcome.scheduled
              ? `${scheduled.length - outcome.scheduled} drawn with internal dates, awaiting outside teams`
              : (outcome?.unscheduled ?? unscheduled.length)
                ? "Not placed within the horizon · see Capacity Plan"
                : "Every initiative is scheduled"
          }
        />
      ) : (
        <Metric
          label="Capacity"
          value={capacity ? shortfalls.length : "—"}
          unit={
            capacity
              ? shortfalls.length === 1
                ? "team short"
                : "teams short"
              : undefined
          }
          href={capacityHref}
          detail={
            !capacity ? (
              "Capacity not available"
            ) : worst ? (
              <span className="block truncate" title={worst.name}>
                <span className="font-medium text-caution">
                  {worst.name}{" "}
                  {worst.fte != null
                    ? `${worst.fte.toFixed(1)} FTE`
                    : `${compactNumber(worst.hours)} h`}{" "}
                  short
                </span>{" "}
                in {worst.year}
              </span>
            ) : unscheduled.length ? (
              `${plural(unscheduled.length, "initiative")} undated`
            ) : (
              "Planned work fits known capacity"
            )
          }
        />
      )}
    </MetricStrip>
  );
}
