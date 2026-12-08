"use client";
import { Minus, Plus, RotateCcw, UserPlus } from "lucide-react";
import { compactNumber } from "@/lib/domain/roadmap-layout";
import type {
  AddedHeadcount,
  TeamPressure,
  scheduleImpact,
} from "@/lib/domain/priority-schedule";
import { cn } from "@/lib/utils";
import { monthYear, monthsLate } from "./roadmap-model";

const VISIBLE = 4;

function pressureText(t: TeamPressure) {
  if (t.unmetHours > 0)
    return `${compactNumber(t.unmetHours)} h can't be placed`;
  if (t.utilization != null && t.utilization >= 0.85)
    return `${Math.round(Math.min(t.utilization, 1) * 100)}% of free time used`;
  if (t.waiting > 0)
    return `${t.waiting} late improvement${t.waiting === 1 ? "" : "s"}`;
  if (t.utilization != null)
    return `${Math.round(t.utilization * 100)}% of free time used`;
  return "No free time recorded";
}

/** What-if staffing for the priority and capacity schedule: add people to a
 * team and the Roadmap re-plans at once. Nothing here is saved. */
export function HeadcountPlanner({
  teams,
  added,
  onChange,
  hireFrom,
  hireOptions,
  onHireFrom,
  impact,
}: {
  teams: TeamPressure[];
  added: AddedHeadcount;
  onChange: (next: AddedHeadcount) => void;
  hireFrom: string;
  hireOptions: string[];
  onHireFrom: (iso: string) => void;
  impact: ReturnType<typeof scheduleImpact> | null;
}) {
  const total = Object.values(added).reduce((s, n) => s + n, 0);
  const shown = [
    ...teams.slice(0, VISIBLE),
    ...teams.slice(VISIBLE).filter((t) => added[t.id]),
  ];
  const others = teams.filter((t) => !shown.includes(t));
  const set = (id: string, n: number) =>
    onChange({ ...added, [id]: Math.max(0, Math.min(20, n)) });
  const before = impact?.lastEnd.before;
  const after = impact?.lastEnd.after;
  const gain =
    before && after && after < before ? monthsLate(before, after) : 0;

  return (
    <section
      aria-label="Add headcount"
      className="print-hidden rounded-xl border bg-card px-5 py-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex items-center gap-2">
          <UserPlus aria-hidden="true" className="size-4 text-primary" />
          <h2 className="text-dense font-semibold text-foreground">
            Add headcount
          </h2>
          <span className="text-meta text-muted-foreground">
            What-if only; nothing is saved
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-meta text-muted-foreground">
            Starting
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
          {others.length > 0 && (
            <select
              aria-label="Add headcount to another team"
              value=""
              onChange={(e) => e.target.value && set(e.target.value, 1)}
              className="h-7 rounded-md border bg-card px-2 text-meta text-foreground"
            >
              <option value="">Another team…</option>
              {others.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          {total > 0 && (
            <button
              type="button"
              onClick={() => onChange({})}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border bg-card px-2.5 text-meta font-medium text-foreground hover:bg-hover"
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-2">
        {shown.map((t) => {
          const n = added[t.id] ?? 0;
          return (
            <li
              key={t.id}
              className={cn(
                "flex items-center justify-between gap-3 rounded-lg border px-3 py-2",
                n > 0 ? "border-primary/50 bg-primary/5" : "border-border",
              )}
            >
              <span className="min-w-0">
                <span
                  className="block truncate text-dense font-medium text-foreground"
                  title={t.name}
                >
                  {t.name}
                </span>
                <span className="block truncate text-[11.5px] text-muted-foreground">
                  {t.role} · {pressureText(t)}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  aria-label={`Remove a ${t.role} from ${t.name}`}
                  disabled={n === 0}
                  onClick={() => set(t.id, n - 1)}
                  className="grid size-7 place-items-center rounded-md border bg-card text-foreground hover:bg-hover disabled:opacity-40"
                >
                  <Minus aria-hidden="true" className="size-3.5" />
                </button>
                <span
                  aria-live="polite"
                  aria-label={`${n} added to ${t.name}`}
                  className={cn(
                    "w-7 text-center text-dense font-semibold tabular",
                    n > 0 ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  +{n}
                </span>
                <button
                  type="button"
                  aria-label={`Add a ${t.role} to ${t.name}`}
                  onClick={() => set(t.id, n + 1)}
                  className="grid size-7 place-items-center rounded-md border bg-card text-foreground hover:bg-hover"
                >
                  <Plus aria-hidden="true" className="size-3.5" />
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      {impact && total > 0 && (
        <p
          aria-live="polite"
          className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-hairline pt-2.5 text-meta text-muted-foreground tabular"
        >
          <span>
            With {total} more {total === 1 ? "person" : "people"}:
          </span>
          {before && after && (
            <span>
              All work finishes{" "}
              <span className="font-semibold text-foreground">
                {monthYear(after)}
              </span>
              {gain > 0 ? (
                <span className="font-medium text-primary">
                  {" "}
                  · {gain} mo sooner
                </span>
              ) : (
                <span> · no change (was {monthYear(before)})</span>
              )}
            </span>
          )}
          {impact.unscheduled.before > impact.unscheduled.after && (
            <span>
              <span className="font-semibold text-foreground">
                {impact.unscheduled.before - impact.unscheduled.after}
              </span>{" "}
              more scheduled
            </span>
          )}
          {impact.sooner > 0 && (
            <span>
              <span className="font-semibold text-foreground">
                {impact.sooner}
              </span>{" "}
              improvement{impact.sooner === 1 ? "" : "s"} finish earlier
            </span>
          )}
          {impact.late.before !== impact.late.after && (
            <span>
              Late vs target{" "}
              <span className="font-semibold text-foreground">
                {impact.late.before} → {impact.late.after}
              </span>
            </span>
          )}
          {impact.unscheduled.before !== impact.unscheduled.after && (
            <span>
              Can&apos;t be scheduled{" "}
              <span className="font-semibold text-foreground">
                {impact.unscheduled.before} → {impact.unscheduled.after}
              </span>
            </span>
          )}
        </p>
      )}
    </section>
  );
}
