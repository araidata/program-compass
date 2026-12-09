"use client";
import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, SlidersHorizontal } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  columnTotal,
  loadOf,
  type CapacityLane,
  type CapacityView,
  type Load,
} from "@/lib/domain/capacity-strip";

export type StripColumn = {
  key: string;
  label: string;
  from: number;
  to: number;
  directional: boolean;
};

const hours = (n: number | null) =>
  n == null
    ? "Unknown"
    : n > 0 && n < 1
      ? "<1 h"
      : `${Math.round(n).toLocaleString("en-US")} h`;
const percent = (p: number | null) =>
  p == null
    ? null
    : p > 0 && p < 0.001
      ? "<0.1%"
      : p > 0 && p < 0.1
        ? `${(p * 100).toFixed(1)}%`
        : `${Math.round(p * 100)}%`;

const loadClass: Record<Load, string> = {
  idle: "text-subtle-foreground shadow-[inset_0_0_0_1px_var(--hairline)]",
  light:
    "text-muted-foreground shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--primary)_35%,transparent)]",
  steady:
    "bg-primary/12 text-foreground shadow-[inset_0_0_0_1px_var(--primary)]",
  full: "bg-caution text-white shadow-[inset_0_0_0_1px_var(--caution)] dark:text-[#1a1000]",
  over: "bg-critical text-white shadow-[inset_0_0_0_1px_var(--critical)] dark:text-[#1a0006]",
  unknown:
    "text-caution shadow-[inset_0_0_0_1px_var(--caution)] [background-image:repeating-linear-gradient(135deg,color-mix(in_oklch,var(--caution)_14%,transparent)_0_3px,transparent_3px_7px)]",
};
const loadWord: Record<Load, string> = {
  idle: "no planned work",
  light: "light",
  steady: "near full",
  full: "over capacity",
  over: "well over capacity",
  unknown: "capacity unknown",
};

const storageKey = (id: string) => `program-compass:capacity-teams:${id}`;

/** Lanes with work in the window are shown until the user chooses. */
function defaultSelection(view: CapacityView) {
  const busy = view.lanes.filter((l) => l.planned.some((v) => v > 0));
  return (busy.length ? busy : view.lanes).map((l) => l.id);
}

/**
 * Team capacity under the timeline: one row per chosen team, one cell per
 * timeline column, with optional detail rows down to each improvement and
 * position. Choices persist on this device.
 */
export function CapacityStrip({
  view,
  columns,
  rail,
  storageId,
  focusIds,
  onFocusTeam,
}: {
  view: CapacityView;
  columns: StripColumn[];
  rail: number;
  storageId: string;
  /** Improvement ids being hovered on the timeline. */
  focusIds: Set<string>;
  onFocusTeam: (ids: Set<string> | null) => void;
}) {
  const [selected, setSelected] = useState<string[]>(() =>
    defaultSelection(view),
  );
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [details, setDetails] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey(storageId));
      if (!saved) return;
      const ids = (JSON.parse(saved) as string[]).filter((id) =>
        view.lanes.some((l) => l.id === id),
      );
      // eslint-disable-next-line react-hooks/set-state-in-effect -- device preference read after hydration
      setSelected(ids);
    } catch {
      /* unreadable preference: keep the default */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageId]);
  const choose = (ids: string[]) => {
    setSelected(ids);
    try {
      localStorage.setItem(storageKey(storageId), JSON.stringify(ids));
    } catch {
      /* storage unavailable: the choice lasts for this visit */
    }
  };
  const lanes = view.lanes.filter((l) => selected.includes(l.id));
  const grid = { gridTemplateColumns: `${rail}px 1fr` };
  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const total = (series: (number | null)[], c: StripColumn) =>
    columnTotal(series, view.months, c.from, c.to);

  return (
    <section
      aria-labelledby="team-capacity-heading"
      className="relative z-10 border-t-2 border-border bg-card"
    >
      <div className="grid border-b border-border/70 bg-muted/40" style={grid}>
        <div className="border-r border-border/60 px-5 py-3">
          <h3
            id="team-capacity-heading"
            className="text-dense font-semibold text-foreground"
          >
            Team capacity
          </h3>
          <p className="mt-0.5 text-meta text-muted-foreground">
            Planned hours as a share of hours free for initiatives
          </p>
        </div>
        <div className="flex items-center justify-end gap-2 px-4 py-2.5">
          <TeamPicker
            lanes={view.lanes}
            selected={selected}
            onChange={choose}
          />
          <button
            type="button"
            aria-pressed={details}
            onClick={() => {
              setDetails((d) => !d);
              setExpanded(new Set());
            }}
            className={cn(
              "inline-flex h-8 items-center rounded-md border px-2.5 text-meta font-medium shadow-xs",
              details
                ? "border-primary bg-primary/10 text-foreground"
                : "bg-card text-foreground hover:bg-hover",
            )}
          >
            {details ? "Hide details" : "Show details"}
          </button>
        </div>
      </div>
      {lanes.map((lane) => {
        const open = details || expanded.has(lane.id);
        const related = lane.work.some((w) => focusIds.has(w.id));
        return (
          <div
            key={lane.id}
            className="border-b border-border/60 last:border-b-0"
            onMouseEnter={() =>
              onFocusTeam(new Set(lane.work.map((w) => w.id)))
            }
            onMouseLeave={() => onFocusTeam(null)}
          >
            <div
              className={cn(
                "grid transition-colors",
                related && "bg-primary/[0.07]",
              )}
              style={grid}
              data-capacity-team={lane.id}
            >
              <div className="border-r border-border/60 px-3 py-1.5">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => toggle(lane.id)}
                  disabled={details}
                  className="flex w-full items-center gap-1.5 rounded px-1 py-0.5 text-left text-dense font-medium text-foreground hover:text-primary disabled:hover:text-foreground"
                >
                  {open ? (
                    <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                  )}
                  <span className="min-w-0 truncate">{lane.name}</span>
                </button>
              </div>
              <div className="flex">
                {columns.map((c) => {
                  const planned = total(lane.planned, c) ?? 0;
                  const free = total(lane.available, c);
                  const { pct, load } = loadOf(planned, free);
                  const label =
                    load === "unknown"
                      ? "?"
                      : load === "idle"
                        ? free != null && free > 0
                          ? "0%"
                          : "—"
                        : (percent(pct) ?? "No free hours");
                  return (
                    <div
                      key={c.key}
                      className={cn(
                        "flex-1 border-l border-border/60 px-2 py-1.5",
                        c.directional && "directional-wash",
                      )}
                    >
                      <div
                        role="img"
                        aria-label={`${lane.name}, ${c.label}: ${hours(planned)} planned of ${hours(free)} free, ${loadWord[load]}`}
                        title={`${hours(planned)} planned of ${hours(free)} free`}
                        className={cn(
                          "grid h-6 place-items-center rounded-[5px] text-[11.5px] font-semibold tabular",
                          loadClass[load],
                        )}
                      >
                        {label}
                      </div>
                      <p className="mt-1 text-center text-[11px] text-muted-foreground tabular">
                        {hours(planned)} planned / {hours(free)} free
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
            {open && (
              <LaneDetail
                lane={lane}
                columns={columns}
                total={total}
                grid={grid}
                hoursPerFte={view.hoursPerFte}
              />
            )}
          </div>
        );
      })}
      {!lanes.length && (
        <p className="px-5 py-5 text-dense text-muted-foreground">
          No teams chosen. Use Teams to pick the ones you want to watch.
        </p>
      )}
      <Legend basis={view.basis} />
    </section>
  );
}

function LaneDetail({
  lane,
  columns,
  total,
  grid,
  hoursPerFte,
}: {
  lane: CapacityLane;
  columns: StripColumn[];
  total: (series: (number | null)[], c: StripColumn) => number | null;
  grid: React.CSSProperties;
  hoursPerFte: number | null;
}) {
  const row = (
    label: React.ReactNode,
    values: React.ReactNode[],
    tone?: string,
    key?: string,
  ) => (
    <div key={key} className={cn("grid text-meta", tone)} style={grid}>
      <div className="truncate border-r border-border/60 py-1 pr-3 pl-10">
        {label}
      </div>
      <div className="flex">
        {values.map((v, i) => (
          <div
            key={columns[i].key}
            className="flex-1 border-l border-border/60 px-3 py-1 text-right tabular"
          >
            {v}
          </div>
        ))}
      </div>
    </div>
  );
  const free = columns.map((c) => total(lane.available, c));
  const planned = columns.map((c) => total(lane.planned, c) ?? 0);
  const fmt = (n: number | null) =>
    n == null ? "Unknown" : n ? Math.round(n).toLocaleString("en-US") : "—";
  return (
    <div
      className="border-t border-hairline bg-muted/25 pb-1.5"
      data-capacity-detail={lane.id}
    >
      {row(
        <span className="font-medium text-foreground">
          Free for initiatives (h)
        </span>,
        free.map(fmt),
        "text-foreground",
      )}
      {row(
        <span className="font-medium text-foreground">Planned (h)</span>,
        planned.map(fmt),
        "text-foreground",
      )}
      {row(
        <span className="font-medium">Shortfall</span>,
        columns.map((c, i) => {
          const f = free[i];
          if (f == null)
            return (
              <span key={c.key} className="text-caution">
                Unknown
              </span>
            );
          const short = planned[i] - f;
          if (short <= 0) return "—";
          return (
            <span key={c.key} className="font-medium text-critical">
              {fmt(short)} h
              {hoursPerFte ? (
                <span className="block text-[11px] font-normal">
                  {(short / hoursPerFte).toFixed(1)} FTE
                </span>
              ) : null}
            </span>
          );
        }),
      )}
      {lane.positions.length > 0 && (
        <>
          <p className="pt-2 pb-0.5 pl-10 text-[11px] font-medium text-subtle-foreground">
            {lane.positions.some((p) => p.planned)
              ? "Positions · planned / free (h)"
              : "Filled positions · free after operational work (h)"}
          </p>
          {lane.positions.map((p) =>
            row(
              <span title={p.title}>{p.title}</span>,
              columns.map((c) => {
                const a = total(p.available, c);
                if (a === null) return "Unknown";
                if (!p.planned) return fmt(a);
                const u = total(p.planned, c) ?? 0;
                return a || u ? `${fmt(u)} / ${fmt(a)}` : "—";
              }),
              "text-muted-foreground",
              p.id,
            ),
          )}
          {lane.recurring.some((v) => v > 0) &&
            row(
              "Less upkeep of finished initiatives",
              columns.map((c) => {
                const r = total(lane.recurring, c) ?? 0;
                return r ? `−${fmt(r)}` : "—";
              }),
              "text-muted-foreground",
            )}
        </>
      )}
      {lane.work.length > 0 && (
        <>
          <p className="pt-2 pb-0.5 pl-10 text-[11px] font-medium text-subtle-foreground">
            Initiatives · planned hours
          </p>
          {lane.work.map((w) =>
            row(
              <span title={w.title}>{w.title}</span>,
              columns.map((c) => fmt(total(w.hours, c))),
              "text-muted-foreground",
              w.id,
            ),
          )}
        </>
      )}
      {lane.undatedHours > 0 && (
        <p className="pt-1.5 pl-10 text-[11px] text-caution">
          {fmt(lane.undatedHours)} h belong to initiatives without dates and are
          not placed.
        </p>
      )}
      {!lane.work.length && !lane.undatedHours && (
        <p className="pt-1.5 pl-10 text-[11px] text-muted-foreground">
          No initiative hours are planned for this team in this window.
        </p>
      )}
    </div>
  );
}

function TeamPicker({
  lanes,
  selected,
  onChange,
}: {
  lanes: CapacityLane[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-2.5 text-meta font-medium text-foreground shadow-xs hover:bg-hover">
        <SlidersHorizontal aria-hidden="true" className="size-3.5" />
        Teams
        <span className="text-muted-foreground tabular">
          {selected.length} of {lanes.length}
        </span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <fieldset className="max-h-80 overflow-y-auto p-2">
          <legend className="sr-only">Teams to show</legend>
          <div className="flex items-center justify-between px-1.5 pb-1.5">
            <span className="text-meta font-medium text-muted-foreground">
              Teams to show
            </span>
            <span className="flex gap-1">
              <button
                type="button"
                onClick={() => onChange(lanes.map((l) => l.id))}
                className="rounded px-1.5 py-0.5 text-meta font-medium text-primary hover:bg-hover"
              >
                All
              </button>
              <button
                type="button"
                onClick={() => onChange([])}
                className="rounded px-1.5 py-0.5 text-meta font-medium text-primary hover:bg-hover"
              >
                None
              </button>
            </span>
          </div>
          {lanes.map((l) => {
            const planned = l.planned.reduce((s, v) => s + v, 0);
            return (
              <label
                key={l.id}
                className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 text-dense hover:bg-hover"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(l.id)}
                  onChange={(e) =>
                    onChange(
                      e.target.checked
                        ? lanes
                            .map((x) => x.id)
                            .filter(
                              (id) => id === l.id || selected.includes(id),
                            )
                        : selected.filter((id) => id !== l.id),
                    )
                  }
                  className="size-4 accent-[var(--primary)]"
                />
                <span className="min-w-0 flex-1 truncate">{l.name}</span>
                <span className="shrink-0 text-meta text-muted-foreground tabular">
                  {planned
                    ? `${Math.round(planned).toLocaleString("en-US")} h`
                    : "No work"}
                </span>
              </label>
            );
          })}
        </fieldset>
      </PopoverContent>
    </Popover>
  );
}

function Legend({ basis }: { basis: string }) {
  const items: [Load, string, string][] = [
    ["light", "40%", "Up to 85%"],
    ["steady", "95%", "85–100%"],
    ["full", "108%", "Over 100%"],
    ["over", "130%", "Over 115%"],
    ["unknown", "?", "Capacity unknown"],
  ];
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 px-5 py-2.5 text-meta text-muted-foreground">
      {items.map(([load, sample, label]) => (
        <li key={load} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn(
              "grid h-5 w-10 place-items-center rounded-[4px] text-[10.5px] font-semibold tabular",
              loadClass[load],
            )}
          >
            {sample}
          </span>
          {label}
        </li>
      ))}
      <li>Hover a team to pick out its bars above.</li>
      <li className="basis-full text-[11.5px]">{basis}</li>
    </ul>
  );
}
