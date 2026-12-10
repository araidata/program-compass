"use client";
import { cn } from "@/lib/utils";
import type { PlanningRow } from "@/lib/domain/planning";
import { monthYear, type RoadmapItem } from "./roadmap-model";

const ms = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const columns = "grid-cols-[minmax(0,11fr)_minmax(0,14fr)]";
type Entry = {
  id: string;
  title: string;
  start: string | null;
  end: string | null;
  tentative: boolean;
  completed: boolean;
};

/** What must finish first, this initiative and what waits on it, on one time axis. */
export function DependencyChain({
  id,
  title,
  dependencyIds,
  rows,
  items,
  onOpen,
  onRemove,
}: {
  id?: string;
  title: string;
  dependencyIds: string[];
  rows: PlanningRow[];
  items: RoadmapItem[];
  onOpen?: (row: PlanningRow) => void;
  onRemove?: (id: string) => void;
}) {
  const entry = (entryId: string | undefined, fallback: string): Entry => {
    const item = items.find((i) => i.row.id === entryId);
    const row = item?.row ?? rows.find((r) => r.id === entryId);
    return {
      id: entryId ?? "new",
      title: String(row?.values.title ?? fallback),
      start: item?.start ?? null,
      end: item?.end ?? null,
      tentative: !!(item?.unscheduled || item?.conditional),
      completed: row?.values.status === "completed",
    };
  };
  const before = dependencyIds.map((d) => entry(d, "Unknown initiative"));
  const current = { ...entry(id, title), title };
  const after = rows
    .filter(
      (r) =>
        r.kind === "initiative" &&
        id &&
        ((r.values.dependencyIds as string[] | undefined) ?? []).includes(id),
    )
    .map((r) => entry(r.id, "Unknown initiative"));
  if (!before.length && !after.length)
    return (
      <p className="text-dense text-muted-foreground">
        No prerequisites, and nothing is waiting on this initiative.
      </p>
    );
  const dated = [...before, current, ...after].filter((e) => e.start && e.end);
  const from = Math.min(...dated.map((e) => ms(e.start!)));
  const to = Math.max(...dated.map((e) => ms(e.end!)), from + 1);
  const pct = (value: number) => ((value - from) / (to - from)) * 100;
  const ticks = dated.length
    ? [0, 1, 2].map((n) => from + ((to - from) * n) / 3)
    : [];
  const line = (e: Entry, role: "before" | "current" | "after") => {
    const row = rows.find((r) => r.id === e.id);
    const name = (
      <span className={cn(role === "current" && "font-semibold")}>
        {e.title}
      </span>
    );
    const timing = e.completed
      ? "Completed"
      : !e.start || !e.end
        ? "Not scheduled"
        : `${e.tentative ? "Unconfirmed: " : ""}${role === "before" ? `finishes ${monthYear(e.end)}` : role === "after" ? `starts ${monthYear(e.start)}` : `${monthYear(e.start)} to ${monthYear(e.end)}`}`;
    return (
      <li
        key={e.id}
        className={cn(
          "grid gap-x-4 border-t border-hairline",
          dated.length > 0 && columns,
        )}
      >
        <div className="flex items-start gap-3 py-2">
          <div className="min-w-0 flex-1">
            {onOpen && row && role !== "current" ? (
              <button
                type="button"
                className="text-left font-medium text-link hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => onOpen(row)}
              >
                {name}
              </button>
            ) : (
              name
            )}
            <span className="block text-meta text-muted-foreground first-letter:uppercase">
              {timing}
            </span>
          </div>
          {onRemove && role === "before" && (
            <button
              type="button"
              className="shrink-0 font-medium text-link hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`Remove prerequisite ${e.title}`}
              onClick={() => onRemove(e.id)}
            >
              Remove
            </button>
          )}
        </div>
        {dated.length > 0 && (
          <div className="relative min-h-10" aria-hidden="true">
            {current.start && current.end && (
              <span
                className="absolute inset-y-0 border-l border-dashed border-primary"
                style={{ left: `${pct(ms(current.start))}%` }}
              />
            )}
            {e.start && e.end && (
              <span
                className={cn(
                  "absolute top-1/2 h-4 -translate-y-1/2 rounded-sm",
                  e.tentative
                    ? "border-2 border-dashed"
                    : role === "current"
                      ? "bg-primary"
                      : "bg-[var(--roadmap-done)]",
                  e.tentative &&
                    (role === "current" ? "border-primary" : "border-neutral"),
                )}
                style={{
                  left: `${pct(ms(e.start))}%`,
                  width: `max(4px, ${pct(ms(e.end)) - pct(ms(e.start))}%)`,
                }}
              />
            )}
          </div>
        )}
      </li>
    );
  };
  const group = (
    label: string,
    entries: Entry[],
    role: "before" | "current" | "after",
  ) =>
    entries.length > 0 && (
      <div>
        <h4 className="pt-2 pb-1 text-meta text-muted-foreground">{label}</h4>
        <ul>{entries.map((e) => line(e, role))}</ul>
      </div>
    );
  return (
    <div className="text-dense">
      {ticks.length > 0 && (
        <div
          aria-hidden="true"
          className={cn(
            "grid gap-x-4 text-meta text-muted-foreground",
            columns,
          )}
        >
          <span />
          <div className="relative h-4">
            {ticks.map((t) => (
              <span
                key={t}
                className="absolute whitespace-nowrap"
                style={{ left: `${pct(t)}%` }}
              >
                {monthYear(new Date(t).toISOString())}
              </span>
            ))}
          </div>
        </div>
      )}
      {group("Must finish first", before, "before")}
      {group("This initiative", [current], "current")}
      {group("Waiting on this", after, "after")}
    </div>
  );
}
