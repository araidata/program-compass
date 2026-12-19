"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { Segmented } from "@/components/ui/segmented";
import {
  compactNumber,
  dependencyConflicts,
  fillLabels,
} from "@/lib/domain/roadmap-layout";
import { type Pillar } from "@/lib/pillars";
import { cn } from "@/lib/utils";
import {
  currencyFormat,
  dateRange,
  roadmapScheduleReason,
  deliveredShare,
  monthYear,
  monthsLate,
  pillarColor,
  workSpan,
  type ObjectiveLane,
  type RoadmapItem,
} from "./roadmap-model";
import type { PlanningRow } from "@/lib/domain/planning";
import type { CapacityView } from "@/lib/domain/capacity-strip";
import { CapacityStrip } from "./capacity-strip";

/** Name column, lane header, improvement row and bar heights. */
const RAIL = 360;
const HEAD_H = 54;
const ROW_H = 38;
const BAR_H = 12;
const DIRECTIONAL_FROM = 3;
export const laneCss = (color: string) =>
  ({ "--lane": color }) as React.CSSProperties;

type Lane = {
  key: string;
  label: string;
  color: string;
  items: RoadmapItem[];
  /** Objective lanes: target marker and projected completion. */
  objective?: ObjectiveLane;
};

/** Detail shown on hover or focus; the canvas itself carries names only. */
export function RoadmapHoverCard({
  item,
  prerequisites = [],
  dependents = [],
  conflict,
  pillarLabels = {},
}: {
  item: RoadmapItem;
  prerequisites?: RoadmapItem[];
  dependents?: RoadmapItem[];
  conflict?: string;
  pillarLabels?: Record<string, string>;
}) {
  const cost = [
    item.oneTimeCost
      ? `${currencyFormat(item.oneTimeCost, item.currency)} one-time`
      : null,
    item.recurringCost
      ? `${currencyFormat(item.recurringCost, item.currency)}/yr`
      : null,
  ].filter(Boolean);
  return (
    <div
      className="space-y-2.5 text-left"
      style={laneCss(pillarColor(item.pillar))}
    >
      <div>
        <p className="flex items-center gap-1.5 text-meta font-medium text-muted-foreground">
          <span className="size-2 rounded-full bg-[var(--lane)]" />
          {(item.pillar && pillarLabels[item.pillar]) ||
            item.pillar ||
            "Cross-cutting"}
          {item.priority !== null ? ` · Priority ${item.priority}` : ""}
        </p>
        <p className="mt-1 text-dense font-semibold text-foreground">
          {item.title}
        </p>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-meta">
        <dt className="text-muted-foreground">Timing</dt>
        <dd className="tabular">
          {dateRange(item)}{" "}
          <span className="text-muted-foreground">· {item.basis}</span>
        </dd>
        {item.allocationMonths?.length ? (
          <>
            <dt className="text-muted-foreground">Work window</dt>
            <dd>
              {monthYear(item.allocationMonths[0].start)} -
              {monthYear(item.allocationMonths.at(-1)!.end)} -{" "}
              {compactNumber(item.allocatedHours ?? 0)} h across{" "}
              {item.allocationMonths.length} months. Capacity may be
              intermittent; the window does not represent continuous allocation.
              {item.unscheduled
                ? " Partial work only; delivery unconfirmed."
                : item.conditional
                  ? " Delivery conditional on capacity."
                  : ""}
            </dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">Status</dt>
        <dd>{fillLabels[item.fill]}</dd>
        <dt className="text-muted-foreground">Delivery</dt>
        <dd>
          {item.teams.length ? item.teams.join(", ") : "No team assigned"}
          {item.hours ? (
            <span className="text-muted-foreground tabular">
              {" "}
              · {item.hours.toLocaleString("en-US")} h
            </span>
          ) : null}
        </dd>
        {cost.length ? (
          <>
            <dt className="text-muted-foreground">Cost</dt>
            <dd className="tabular">{cost.join(" · ")}</dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">Forecast</dt>
        <dd>{item.forecastText}</dd>
      </dl>
      {item.capabilities.length ? (
        <ul className="flex flex-wrap gap-1">
          {item.capabilities.map((c) => (
            <li
              key={c.id}
              className="rounded-sm bg-muted px-1.5 py-0.5 text-[11px] text-foreground"
            >
              {c.label}
            </li>
          ))}
        </ul>
      ) : null}
      {prerequisites.length || dependents.length ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-hairline pt-2 text-meta">
          {prerequisites.length ? (
            <>
              <dt className="text-muted-foreground">Depends on</dt>
              <dd>
                {prerequisites.map((p) => (
                  <span key={p.row.id} className="block">
                    {p.short}
                    {p.end ? (
                      <span className="text-muted-foreground">
                        {" "}
                        · ends {monthYear(p.end)}
                      </span>
                    ) : null}
                  </span>
                ))}
              </dd>
            </>
          ) : null}
          {dependents.length ? (
            <>
              <dt className="text-muted-foreground">Needed by</dt>
              <dd>
                {dependents.map((d) => (
                  <span key={d.row.id} className="block">
                    {d.short}
                  </span>
                ))}
              </dd>
            </>
          ) : null}
        </dl>
      ) : null}
      {conflict ? (
        <p className="text-meta font-medium text-critical">{conflict}</p>
      ) : null}
      {item.forecast?.reasons.length ? (
        <p className="text-[11px] leading-snug text-muted-foreground">
          {item.forecast.reasons.slice(0, 2).join(" · ")}
        </p>
      ) : null}
    </div>
  );
}

const hoverCardClass =
  "w-80 max-w-80 rounded-lg border bg-popover p-3 text-popover-foreground";

/** Bar treatment shared by the timeline and the list: the pillar colour carries
 * ownership and the fill carries state: solid when planned, a darker track
 * with the elapsed share for work in progress, outlines for work awaiting a
 * schedule and neutral grey once complete. */
export function barLook(item: RoadmapItem): {
  className: string;
  style: React.CSSProperties;
  inProgress: boolean;
} {
  const lane = laneCss(pillarColor(item.pillar));
  if (item.fill === "complete")
    return {
      className: "bg-[var(--roadmap-done)]",
      style: lane,
      inProgress: false,
    };
  if (item.unscheduled || item.conditional || item.fill === "paused")
    return {
      className: "border-2 border-[var(--lane)] bg-card",
      style: {
        ...lane,
      },
      inProgress: false,
    };
  if (item.status === "in-progress")
    return {
      className: "bg-[color-mix(in_srgb,var(--lane)_38%,var(--card))]",
      style: lane,
      inProgress: true,
    };
  return { className: "bg-[var(--lane)]", style: lane, inProgress: false };
}

/** The short caution shown after a bar, if any. */
export function barCaution(item: RoadmapItem, conflict?: string) {
  if (conflict) return "Starts before its prerequisite";
  if (item.late) return "Late vs target";
  if (item.unscheduled || item.conditional) return "Resource constraints";
  // Accountability and funding gaps belong to the list and hover card, not
  // to every bar on a presentation view.
  const serious = item.flags.filter(
    (f) => !/owner|committed|fund|approv|past|overdue/i.test(f),
  );
  if (serious.length === 1) return serious[0];
  if (serious.length > 1) return `${serious.length} planning flags`;
  return null;
}

/** Executive roadmap: objective (or pillar) summary lines that expand into the
 * improvements that deliver them, one named row per improvement. */
export function RoadmapTimeline({
  items,
  startYear,
  fiscalStartMonth = 1,
  today,
  scope,
  scopedCapIds,
  onOpen,
  onShift,
  capacity,
  capacityStorageId = "roadmap",
  objectiveLanes,
  groupBy = "objective",
  onGroupBy,
  pillarLabels = {},
  baselineEnds,
  span: controlledSpan,
  onSpan,
}: {
  items: RoadmapItem[];
  startYear: number;
  fiscalStartMonth?: number;
  today: string;
  scope: Pillar | null;
  scopedCapIds: Set<string>;
  onOpen: (row: PlanningRow) => void;
  /** Saves new committed dates; omitted for read-only users. */
  onShift?: (row: PlanningRow, start: string, end: string) => Promise<void>;
  /** Team capacity aligned to the timeline columns; omitted hides the strip. */
  capacity?: CapacityView;
  /** Separates remembered team choices between views. */
  capacityStorageId?: string;
  /** Enables grouping by strategic objective. */
  objectiveLanes?: ObjectiveLane[];
  groupBy?: "pillar" | "objective";
  onGroupBy?: (value: "pillar" | "objective") => void;
  pillarLabels?: Record<string, string>;
  /** Finish dates before what-if headcount, to show what moved. */
  baselineEnds?: Map<string, string | null>;
  /** Controlled horizon, shared with the capacity schedule through the URL. */
  span?: "5" | "3" | "1";
  onSpan?: (value: "5" | "3" | "1") => void;
}) {
  const [localSpan, setLocalSpan] = useState<"5" | "3" | "1">("3");
  const span = controlledSpan ?? localSpan;
  const setSpan = onSpan ?? setLocalSpan;
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const axisRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1000);
  useEffect(() => {
    const el = axisRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(entry.contentRect.width, 320)),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const years = Number(span);
  const firstFiscalYear = startYear + (fiscalStartMonth === 1 ? 0 : 1);
  const from = Date.UTC(startYear, fiscalStartMonth - 1, 1);
  const to = Date.UTC(startYear + years, fiscalStartMonth - 1, 1);
  const time = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  const pct = (iso: string) =>
    Math.min(100, Math.max(0, ((time(iso) - from) / (to - from)) * 100));
  const visible = (iso: string) => time(iso) >= from && time(iso) <= to;
  const columns =
    years === 1
      ? [1, 2, 3, 4].map((q) => ({
          key: `q${q}`,
          label: `Q${q}`,
          sub: `FY${firstFiscalYear}`,
          directional: false,
          from: Date.UTC(startYear, fiscalStartMonth - 1 + (q - 1) * 3, 1),
          to: Date.UTC(startYear, fiscalStartMonth - 1 + q * 3, 1),
        }))
      : Array.from({ length: years }, (_, i) => ({
          key: String(startYear + i),
          label: String(firstFiscalYear + i),
          sub: i === DIRECTIONAL_FROM ? "Directional" : "",
          directional: i >= DIRECTIONAL_FROM,
          from: Date.UTC(startYear + i, fiscalStartMonth - 1, 1),
          to: Date.UTC(startYear + i + 1, fiscalStartMonth - 1, 1),
        }));
  const todayPct = pct(today);
  const showToday = time(today) > from && time(today) < to;

  const inWindow = (i: RoadmapItem) =>
    (!(i.start && i.end) && !!(i.unscheduled || i.conditional)) ||
    !!(i.start && i.end && time(i.start) < to && time(i.end) > from);
  const byStart = (a: RoadmapItem, b: RoadmapItem) =>
    (a.start ?? "9999").localeCompare(b.start ?? "9999") ||
    (a.end ?? "9999").localeCompare(b.end ?? "9999");
  const placed = items.filter(inWindow).sort(byStart);
  const tray = items.filter((i) => !inWindow(i));

  const byObjective = groupBy === "objective" && !!objectiveLanes;
  const lanes: Lane[] = byObjective
    ? objectiveLanes
        .map((l) => ({
          key: `objective:${l.key}`,
          label: l.label,
          color: pillarColor(null),
          items: l.items.filter(inWindow).sort(byStart),
          objective: l,
        }))
        .filter((l) => l.items.length > 0)
    : scope
      ? Object.values(
          placed.reduce<Record<string, Lane>>((acc, item) => {
            const cap =
              item.capabilities.find((c) => scopedCapIds.has(c.id)) ??
              item.capabilities[0];
            const key = cap?.id ?? "none";
            acc[key] ??= {
              key,
              label: cap?.label ?? "No domain",
              color: pillarColor(scope.id),
              items: [],
            };
            acc[key].items.push(item);
            return acc;
          }, {}),
        ).sort(
          (a, b) =>
            time(a.items[0].start ?? "9999-01-01") -
              time(b.items[0].start ?? "9999-01-01") ||
            a.label.localeCompare(b.label),
        )
      : [
          ...Object.entries(pillarLabels).map(([id, label]) => ({
            key: id,
            label,
            color: pillarColor(id),
            items: placed.filter((i) => i.pillar === id),
          })),
          {
            key: "cross",
            label: "Cross-cutting",
            color: pillarColor(null),
            items: placed.filter((i) => !i.pillar),
          },
        ].filter((l) => l.items.length);

  const itemById = new Map(items.map((i) => [i.row.id, i]));
  const conflicts = dependencyConflicts(
    items.map((i) => ({
      id: i.row.id,
      start: i.start,
      end: i.end,
      committed: i.basis === "Committed" || i.basis === "Intended",
      dependencyIds: i.dependencyIds,
    })),
  );
  const conflictById = new Map(conflicts.map((c) => [c.id, c]));
  const placedIds = new Set(placed.map((i) => i.row.id));
  const links = placed.flatMap((item) =>
    item.dependencyIds
      // Unplaced work has no bar for an arrow to leave or reach.
      .filter(
        (id) => placedIds.has(id) && item.start && itemById.get(id)?.start,
      )
      .map((from) => ({
        from,
        to: item.row.id,
        conflict: (() => {
          const p = itemById.get(from);
          return !!(p?.end && item.start && p.end >= item.start);
        })(),
      })),
  );
  const prerequisitesOf = (item: RoadmapItem) =>
    item.dependencyIds
      .map((id) => itemById.get(id))
      .filter((i): i is RoadmapItem => !!i);
  const dependentsOf = (item: RoadmapItem) =>
    items.filter((i) => i.dependencyIds.includes(item.row.id));
  const conflictText = (item: RoadmapItem) => {
    const c = conflictById.get(item.row.id);
    const p = c && itemById.get(c.prerequisiteId);
    return c && p?.end
      ? `Starts before its prerequisite finishes (${monthYear(p.end)})`
      : undefined;
  };

  const canvasRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  /** Bars belonging to the capacity row under the pointer. */
  const [teamFocus, setTeamFocus] = useState<Set<string> | null>(null);
  const dimmed = (id: string) => !!teamFocus && !teamFocus.has(id);
  const [paths, setPaths] = useState<
    { key: string; d: string; from: string; to: string; conflict: boolean }[]
  >([]);
  const [shifting, setShifting] = useState<string | null>(null);
  const linkKey = links.map((l) => `${l.from}>${l.to}:${l.conflict}`).join("|");
  const layoutKey = `${linkKey}#${width}#${span}#${groupBy}#${[...collapsed].join(",")}#${placed
    .map((i) => `${i.row.id}${i.start}${i.end}${i.pillar}`)
    .join(",")}`;
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const root = canvasRef.current;
      if (!root) return;
      const origin = root.getBoundingClientRect();
      const box = (id: string) => {
        const el = root.querySelector<HTMLElement>(
          `[data-roadmap-id="${CSS.escape(id)}"]`,
        );
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          left: r.left - origin.left,
          right: r.right - origin.left,
          top: r.top - origin.top,
          bottom: r.bottom - origin.top,
          mid: r.top - origin.top + r.height / 2,
        };
      };
      setPaths(
        links.flatMap((l) => {
          const a = box(l.from);
          const b = box(l.to);
          if (!a || !b) return [];
          // Leave the prerequisite near its end, drop to the dependent's row,
          // then run into its leading edge.
          const x1 = Math.max(a.left + 4, Math.min(a.right - 6, b.left - 12));
          const y1 = b.mid > a.mid ? a.bottom : a.top;
          const d = `M${x1} ${y1} V${b.mid} H${b.left - 2}`;
          return [{ key: `${l.from}>${l.to}`, d, ...l }];
        }),
      );
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey]);

  async function shift(id: string) {
    const c = conflictById.get(id);
    const item = itemById.get(id);
    if (!c || !item || !onShift) return;
    setShifting(id);
    try {
      await onShift(item.row, c.start, c.end);
    } finally {
      setShifting(null);
    }
  }

  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const allCollapsed =
    lanes.length > 0 && lanes.every((l) => collapsed.has(l.key));

  const legendPillars = [
    ...Object.entries(pillarLabels)
      .filter(([id]) => placed.some((i) => i.pillar === id))
      .map(([id, label]) => ({
        key: id,
        label,
        color: pillarColor(id),
      })),
    ...(placed.some((i) => !i.pillar)
      ? [{ key: "cross", label: "Cross-cutting", color: pillarColor(null) }]
      : []),
  ];
  const objectiveCount = lanes.filter(
    (l) => l.objective && l.objective.key !== "none",
  ).length;

  return (
    <section aria-labelledby="initiative-timeline" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div>
          <h2 id="initiative-timeline" className="text-section font-semibold">
            Initiative roadmap
          </h2>
          <p className="mt-0.5 text-dense text-muted-foreground tabular">
            {placed.length} initiative{placed.length === 1 ? "" : "s"}
            {byObjective
              ? objectiveCount
                ? ` across ${objectiveCount} objective${objectiveCount === 1 ? "" : "s"}`
                : " · none linked to an objective"
              : scope
                ? ` in ${pillarLabels[scope.id] ?? scope.name}`
                : ` across ${lanes.length} pillar${lanes.length === 1 ? "" : "s"}`}{" "}
            · FY{firstFiscalYear}
            {years > 1 ? `–FY${firstFiscalYear + years - 1}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {objectiveLanes && onGroupBy && (
            <Segmented
              size="sm"
              label="Group lanes by"
              value={groupBy}
              onChange={onGroupBy}
              options={[
                { value: "objective", label: "Objective" },
                { value: "pillar", label: scope ? "Domain" : "Pillar" },
              ]}
            />
          )}
          <Segmented
            size="sm"
            label="Timeline span"
            value={span}
            onChange={setSpan}
            options={[
              { value: "1", label: String(firstFiscalYear) },
              { value: "3", label: "3 years" },
              { value: "5", label: "5 years" },
            ]}
            className="print-hidden"
          />
          {lanes.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="print-hidden"
              onClick={() =>
                setCollapsed(
                  allCollapsed ? new Set() : new Set(lanes.map((l) => l.key)),
                )
              }
            >
              {allCollapsed ? "Expand all" : "Collapse all"}
            </Button>
          )}
        </div>
      </div>

      {conflicts.length > 0 && onShift && (
        <div className="mb-3 rounded-lg border border-critical/25 bg-critical-subtle/60 px-4 py-3">
          <p className="text-dense font-semibold text-critical">
            {conflicts.length} initiative
            {conflicts.length === 1 ? " starts" : "s start"} before a
            prerequisite finishes
          </p>
          <ul className="mt-2 space-y-2">
            {conflicts.map((c) => {
              const item = itemById.get(c.id)!;
              const prereq = itemById.get(c.prerequisiteId)!;
              return (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-dense"
                >
                  <span className="min-w-0 text-foreground">
                    <button
                      type="button"
                      onClick={() => onOpen(item.row)}
                      className="font-medium hover:underline"
                    >
                      {item.short}
                    </button>{" "}
                    <span className="text-muted-foreground">
                      is planned for {dateRange(item)} and depends on
                    </span>{" "}
                    <button
                      type="button"
                      onClick={() => onOpen(prereq.row)}
                      className="font-medium hover:underline"
                    >
                      {prereq.short}
                    </button>
                    <span className="text-muted-foreground">
                      , which ends {monthYear(prereq.end!)}.
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={shifting !== null}
                    onClick={() => void shift(c.id)}
                    className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border bg-card px-2.5 text-meta font-medium text-foreground shadow-xs hover:bg-hover disabled:opacity-60"
                  >
                    {shifting === c.id ? "Moving…" : "Move to"}{" "}
                    <span className="tabular">
                      {monthYear(c.start)} – {monthYear(c.end)}
                    </span>
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="relative overflow-clip rounded-xl border bg-card">
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-hairline px-5 py-2.5 text-meta text-muted-foreground">
          {legendPillars.map((p) => (
            <li key={p.key} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2 w-4 rounded-full"
                style={{ background: p.color }}
              />
              {p.label}
            </li>
          ))}
          <li aria-hidden="true" className="h-3.5 w-px bg-border" />
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-4 rounded-full border-2 border-muted-foreground"
            />
            Resource constrained · outline is not confirmed delivery
          </li>
          <li
            className="flex items-center gap-1.5"
            style={laneCss(pillarColor("secops"))}
          >
            <span
              aria-hidden="true"
              className="relative h-2 w-4 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--lane)_38%,var(--card))]"
            >
              <span className="absolute inset-y-0 left-0 w-1/2 bg-[var(--lane)]" />
            </span>
            In progress
          </li>
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-4 rounded-full bg-[var(--roadmap-done)]"
            />
            Completed
          </li>
          {byObjective && (
            <>
              <li className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="relative h-2 w-5 overflow-hidden rounded-full bg-[var(--roadmap-track)]"
                >
                  <span className="absolute inset-y-0 left-0 w-2 bg-[var(--roadmap-progress)]" />
                </span>
                Objective progress
              </li>
              <li className="flex items-center gap-1.5">
                <TargetFlag height={14} />
                Target
              </li>
            </>
          )}
          {links.length > 0 && (
            <li className="flex items-center gap-1.5">
              <svg aria-hidden="true" width="22" height="10">
                <path
                  d="M1 5 H17"
                  stroke="var(--muted-foreground)"
                  strokeWidth="1.25"
                />
                <path
                  d="M15 1.5 L20 5 L15 8.5"
                  fill="none"
                  stroke="var(--muted-foreground)"
                  strokeWidth="1.25"
                />
              </svg>
              Depends on
            </li>
          )}
        </ul>

        {/* Axis */}
        <div
          className="sticky top-12 z-20 grid border-b bg-card/95 backdrop-blur"
          style={{ gridTemplateColumns: `${RAIL}px 1fr` }}
        >
          <div className="flex items-end border-r border-border/70 px-5 pb-2.5 text-meta font-medium text-muted-foreground">
            {byObjective
              ? "Objective / initiative"
              : scope
                ? "Domain / initiative"
                : "Pillar / initiative"}
          </div>
          <div ref={axisRef} className="relative flex">
            {columns.map((c) => (
              <div
                key={c.key}
                className={cn(
                  "flex-1 border-l border-border/70 px-2.5 pt-2.5 pb-1.5",
                  c.directional && "directional-wash",
                )}
              >
                <span className="block text-dense font-semibold text-foreground tabular">
                  <span>{years > 1 ? `FY${c.label}` : c.label}</span>
                  {c.sub && (
                    <span className="ml-1.5 text-meta font-medium text-subtle-foreground">
                      {c.sub}
                    </span>
                  )}
                </span>
                {years === 3 ? (
                  <span
                    aria-hidden="true"
                    className="mt-1 grid grid-cols-4 text-[11px] text-subtle-foreground"
                  >
                    {["Q1", "Q2", "Q3", "Q4"].map((q) => (
                      <span key={q}>{q}</span>
                    ))}
                  </span>
                ) : (
                  <span aria-hidden="true" className="mt-1 block h-[15px]" />
                )}
              </div>
            ))}
            {showToday && (
              <span
                className="absolute -bottom-2.5 z-10 -translate-x-1/2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-primary-foreground"
                style={{ left: `${todayPct}%` }}
              >
                Today
              </span>
            )}
          </div>
        </div>

        {/* Lanes */}
        <div className="relative" ref={canvasRef}>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 flex"
            style={{ left: RAIL }}
          >
            {columns.map((c) => (
              <div
                key={c.key}
                className={cn(
                  "relative flex-1 border-l border-border/70",
                  c.directional && "directional-wash",
                )}
              >
                {years === 3 &&
                  [25, 50, 75].map((q) => (
                    <span
                      key={q}
                      className="absolute inset-y-0 border-l border-hairline"
                      style={{ left: `${q}%` }}
                    />
                  ))}
              </div>
            ))}
          </div>
          {paths.length > 0 && (
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[6] size-full overflow-visible"
            >
              <defs>
                {(["link", "conflict"] as const).map((k) => (
                  <marker
                    key={k}
                    id={`roadmap-arrow-${k}`}
                    viewBox="0 0 8 8"
                    refX="6"
                    refY="4"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto"
                  >
                    <path
                      d="M0 0 L8 4 L0 8 z"
                      fill={
                        k === "conflict"
                          ? "var(--critical)"
                          : "var(--muted-foreground)"
                      }
                    />
                  </marker>
                ))}
              </defs>
              {paths.map((p) => {
                const active = teamFocus
                  ? teamFocus.has(p.from) || teamFocus.has(p.to)
                  : !hovered || hovered === p.from || hovered === p.to;
                return (
                  <path
                    key={p.key}
                    d={p.d}
                    fill="none"
                    stroke={
                      p.conflict ? "var(--critical)" : "var(--muted-foreground)"
                    }
                    strokeWidth={active && hovered ? 1.75 : 1.1}
                    strokeDasharray={p.conflict ? "4 3" : undefined}
                    strokeLinejoin="round"
                    markerEnd={`url(#roadmap-arrow-${p.conflict ? "conflict" : "link"})`}
                    opacity={active ? (hovered ? 0.85 : 0.45) : 0.12}
                    className="transition-opacity duration-150"
                  />
                );
              })}
            </svg>
          )}
          {showToday && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 z-10 w-[1.5px] bg-primary/70"
              style={{
                left: `calc(${RAIL}px + (100% - ${RAIL}px) * ${todayPct / 100})`,
              }}
            />
          )}
          {lanes.map((lane) => {
            const isCollapsed = collapsed.has(lane.key);
            const hours = lane.items.reduce((s, i) => s + (i.hours ?? 0), 0);
            const objective =
              lane.objective && lane.objective.key !== "none"
                ? lane.objective
                : undefined;
            const lanePillars = [
              ...new Set(lane.items.map((i) => pillarColor(i.pillar))),
            ];
            return (
              <div key={lane.key} className="relative">
                <div
                  className="relative grid border-b border-border/70 bg-muted/40"
                  style={{
                    gridTemplateColumns: `${RAIL}px 1fr`,
                    height: HEAD_H,
                  }}
                >
                  <div className="relative z-10 flex min-w-0 items-center border-r border-border/70 bg-[color-mix(in_srgb,var(--muted)_40%,var(--card))] px-3">
                    <button
                      type="button"
                      onClick={() => toggle(lane.key)}
                      aria-expanded={!isCollapsed}
                      className="flex w-full min-w-0 items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {isCollapsed ? (
                        <ChevronRight
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      ) : (
                        <ChevronDown
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      )}
                      <span className="min-w-0">
                        <span
                          className="block truncate text-dense font-semibold text-foreground"
                          title={lane.label}
                        >
                          {lane.label}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-subtle-foreground tabular">
                          {byObjective && (
                            <span aria-hidden="true" className="flex gap-0.5">
                              {lanePillars.map((c) => (
                                <span
                                  key={c}
                                  className="size-1.5 rounded-full"
                                  style={{ background: c }}
                                />
                              ))}
                            </span>
                          )}
                          <span className="truncate">
                            {lane.items.length} initiative
                            {lane.items.length === 1 ? "" : "s"}
                            {hours > 0 ? ` · ${compactNumber(hours)} h` : ""}
                            {objective
                              ? ` · Target ${objective.targetLabel ?? "not set"}`
                              : ""}
                          </span>
                        </span>
                      </span>
                    </button>
                  </div>
                  <LaneLine
                    items={lane.items}
                    objective={objective}
                    color={byObjective ? undefined : lane.color}
                    pct={pct}
                    visible={visible}
                    today={today}
                  />
                </div>
                {!isCollapsed &&
                  lane.items.map((item, index) => {
                    const timingUnconfirmed = !(item.start && item.end);
                    const segments = item.allocationMonths?.filter(
                      (m) => time(m.start) < to && time(m.end) >= from,
                    );
                    const segmented = !!segments?.length;
                    const noAllocations =
                      !segmented &&
                      (timingUnconfirmed || !!item.allocationMonths?.length);
                    const left = segmented
                      ? pct(segments![0].start)
                      : noAllocations
                        ? 0
                        : pct(item.start!);
                    const right = segmented
                      ? Math.max(pct(segments!.at(-1)!.end), left + 0.6)
                      : noAllocations
                        ? left
                        : Math.max(pct(item.end!), left + 0.6);
                    const look = barLook(item);
                    const elapsed =
                      look.inProgress && showToday && todayPct > left
                        ? Math.min(
                            100,
                            ((todayPct - left) / (right - left)) * 100,
                          )
                        : 0;
                    const caution = barCaution(item, conflictText(item));
                    const end = noAllocations
                      ? item.allocationMonths?.length
                        ? "No allocations in this view"
                        : item.waitingFor
                          ? `Waiting for ${item.waitingFor}`
                          : "No work allocated · finish unconfirmed"
                      : timingUnconfirmed
                        ? `Partial · ${compactNumber(item.unplacedHours ?? 0)} h unplaced`
                        : monthYear(item.end!);
                    const labelAfter = !noAllocations && right <= 80;
                    const labelBefore =
                      !noAllocations && !labelAfter && left >= 22;
                    const endText =
                      item.fill === "complete" ? `Completed ${end}` : end;
                    const was = baselineEnds?.get(item.row.id) ?? null;
                    const moved =
                      was && item.end && was !== item.end.slice(0, 10)
                        ? item.end < was
                          ? -monthsLate(was, item.end)
                          : monthsLate(item.end, was)
                        : 0;
                    const movedText = moved
                      ? `${Math.abs(moved)} mo ${moved < 0 ? "sooner" : "later"}`
                      : "";
                    const last = index === lane.items.length - 1;
                    return (
                      <div
                        key={item.row.id}
                        className={cn(
                          "relative grid",
                          last
                            ? "border-b border-border/70"
                            : "border-b border-hairline",
                        )}
                        style={{
                          gridTemplateColumns: `${RAIL}px 1fr`,
                          height: ROW_H,
                        }}
                      >
                        <div className="relative z-10 flex min-w-0 flex-col justify-center border-r border-border/70 bg-card pr-4 pl-10">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "absolute left-[21px] w-px bg-border",
                              last ? "top-0 h-1/2" : "inset-y-0",
                            )}
                          />
                          <span
                            aria-hidden="true"
                            className="absolute top-1/2 left-[21px] h-px w-3 bg-border"
                          />
                          <span className="flex min-w-0 items-center gap-1.5 text-dense leading-tight font-medium text-foreground">
                            <span
                              aria-hidden="true"
                              className="size-[7px] shrink-0 rounded-full"
                              style={{ background: pillarColor(item.pillar) }}
                            />
                            <button
                              type="button"
                              onClick={() => onOpen(item.row)}
                              className="truncate text-left hover:text-primary hover:underline"
                              title={item.title}
                            >
                              {item.title}
                            </button>
                          </span>
                          <span className="truncate pl-[13px] text-[11.5px] leading-tight text-subtle-foreground tabular">
                            {item.teams[0] ?? "No team assigned"}
                            {item.teams.length > 1
                              ? ` +${item.teams.length - 1}`
                              : ""}
                            {item.hours
                              ? ` · ${compactNumber(item.hours)} h`
                              : ""}
                            {!labelAfter && !labelBefore
                              ? ` · ${endText}${movedText ? ` · ${movedText}` : ""}`
                              : ""}
                          </span>
                        </div>
                        <div className="relative">
                          {moved !== 0 && was && visible(was) && (
                            <span
                              aria-hidden="true"
                              title={`Before added headcount: ${monthYear(was)}`}
                              className="absolute top-1/2 z-[4] h-3.5 w-[2px] -translate-y-1/2 rounded-full bg-muted-foreground/50"
                              style={{ left: `${pct(was)}%` }}
                            />
                          )}
                          <Tooltip
                            content={
                              <RoadmapHoverCard
                                item={item}
                                pillarLabels={pillarLabels}
                                prerequisites={prerequisitesOf(item)}
                                dependents={dependentsOf(item)}
                                conflict={conflictText(item)}
                              />
                            }
                            className={hoverCardClass}
                            side="top"
                          >
                            <button
                              type="button"
                              data-roadmap-id={item.row.id}
                              data-delivery-window={
                                noAllocations
                                  ? "unscheduled"
                                  : item.unscheduled
                                    ? "partial"
                                    : item.conditional
                                      ? "conditional"
                                      : "scheduled"
                              }
                              onClick={() => onOpen(item.row)}
                              onMouseEnter={() => setHovered(item.row.id)}
                              onMouseLeave={() => setHovered(null)}
                              onFocus={() => setHovered(item.row.id)}
                              onBlur={() => setHovered(null)}
                              aria-label={`${item.title}. ${timingUnconfirmed ? "Timing unconfirmed; finish unconfirmed" : dateRange(item)}. ${item.allocationMonths ? `${compactNumber(item.allocatedHours ?? 0)} hours allocated; ${compactNumber(item.unplacedHours ?? 0)} hours unplaced. ` : ""}${item.unscheduled || item.conditional ? "Resource constrained." : fillLabels[item.fill]}${conflictText(item) ? ` ${conflictText(item)}.` : ""}`}
                              className={cn(
                                "absolute z-[5] overflow-hidden rounded-full transition-[box-shadow,opacity] duration-150 hover:z-[15] hover:shadow-[0_0_0_3px_color-mix(in_srgb,var(--lane)_30%,transparent)] focus-visible:z-[15] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                                look.className,
                                dimmed(item.row.id) && "opacity-30",
                              )}
                              style={{
                                ...look.style,
                                ...(noAllocations
                                  ? {
                                      background: "transparent",
                                      borderWidth: 0,
                                    }
                                  : {}),
                                top: (ROW_H - (noAllocations ? 24 : BAR_H)) / 2,
                                height: noAllocations ? 24 : BAR_H,
                                left: `${left}%`,
                                width: noAllocations
                                  ? "min(100%, 280px)"
                                  : `${right - left}%`,
                              }}
                            >
                              {noAllocations && (
                                <span className="block truncate text-left text-[11.5px] text-muted-foreground">
                                  {end}
                                </span>
                              )}
                              {!noAllocations && elapsed > 0 && (
                                <span
                                  aria-hidden="true"
                                  className="absolute inset-y-0 left-0 rounded-full bg-[var(--lane)]"
                                  style={{ width: `${elapsed}%` }}
                                />
                              )}
                            </button>
                          </Tooltip>
                          {(labelAfter || labelBefore) && (
                            <span
                              aria-hidden="true"
                              className={cn(
                                "pointer-events-none absolute top-1/2 z-[4] flex max-w-[45%] -translate-y-1/2 items-center gap-1.5 text-[11.5px] whitespace-nowrap text-muted-foreground tabular",
                                dimmed(item.row.id) && "opacity-30",
                              )}
                              style={
                                labelAfter
                                  ? {
                                      left: `calc(${right}% + 8px)`,
                                      maxWidth: `calc(${100 - right}% - 8px)`,
                                    }
                                  : {
                                      right: `calc(${100 - left}% + 8px)`,
                                      maxWidth: `calc(${left}% - 8px)`,
                                    }
                              }
                            >
                              <span className="truncate" title={endText}>
                                {endText}
                              </span>
                              {movedText && (
                                <span
                                  className={cn(
                                    "font-medium",
                                    moved < 0 ? "text-primary" : "text-caution",
                                  )}
                                >
                                  {moved < 0 ? "◂" : "▸"} {movedText}
                                </span>
                              )}
                              {caution && (
                                <span
                                  className="truncate font-medium text-caution"
                                  title={caution}
                                >
                                  ▲ {caution}
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            );
          })}
          {!lanes.length && (
            <p className="relative z-10 px-5 py-16 text-center text-dense text-muted-foreground">
              No initiatives fall within FY{firstFiscalYear}
              {years > 1 ? `–FY${firstFiscalYear + years - 1}` : ""}.
            </p>
          )}
        </div>
        {capacity && capacity.lanes.length > 0 && (
          <CapacityStrip
            view={capacity}
            columns={columns}
            rail={RAIL}
            storageId={capacityStorageId}
            focusIds={new Set(hovered ? [hovered] : [])}
            onFocusTeam={setTeamFocus}
          />
        )}
      </div>
      {tray.length > 0 && (
        <section
          aria-label="Initiatives outside the timeline"
          className="mt-3 rounded-lg border bg-card px-4 py-3"
        >
          <h3 className="text-dense font-medium text-foreground">
            {tray.length} initiative{tray.length === 1 ? "" : "s"} awaiting a
            schedule or outside this window
          </h3>
          <ul className="mt-3 divide-y divide-hairline">
            {tray.map((item) => (
              <li key={item.row.id} className="grid grid-cols-2 gap-4 py-3">
                <button
                  type="button"
                  onClick={() => onOpen(item.row)}
                  className="min-w-0 text-left text-dense font-medium hover:text-primary hover:underline"
                >
                  {item.title}
                  <span className="mt-1 block text-meta font-normal text-muted-foreground">
                    {item.teams.join(", ")}
                    {item.hours != null
                      ? ` · ${compactNumber(item.hours)} h`
                      : ""}
                  </span>
                </button>
                <span className="text-meta text-muted-foreground">
                  {roadmapScheduleReason(
                    item,
                    `FY${firstFiscalYear}${years > 1 ? `–FY${firstFiscalYear + years - 1}` : ""}`,
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="print-only mt-2 text-xs">
        Bars show planned implementation windows; summary lines show each
        objective&apos;s delivered share and target. Years FY
        {firstFiscalYear + DIRECTIONAL_FROM}–FY{firstFiscalYear + 4} are
        directional. As of {today}.
      </p>
    </section>
  );
}

/** Target marker: a short staff with a pennant. */
export function TargetFlag({ height = 16 }: { height?: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 10 16"
      height={height}
      width={(height * 10) / 16}
      className="block shrink-0 overflow-visible"
    >
      <path d="M1 0.5 V16" stroke="var(--target)" strokeWidth="1.5" />
      <path d="M1.75 0.75 L9.5 4 L1.75 7.25 z" fill="var(--target)" />
    </svg>
  );
}

/** A lane's summary line: from its first start to its last finish, filled by
 * the share delivered, with the objective's target and any overrun. */
export function LaneLine({
  items,
  objective,
  color,
  pct,
  visible,
  today,
  compact = false,
}: {
  items: RoadmapItem[];
  objective?: ObjectiveLane;
  /** Pillar lanes draw the line in their own colour. */
  color?: string;
  pct: (iso: string) => number;
  visible: (iso: string) => boolean;
  today: string;
  /** List view: a smaller line without its text label. */
  compact?: boolean;
}) {
  const span = workSpan(items);
  if (!span)
    return compact ? (
      <div className="h-7" />
    ) : (
      <div className="relative flex h-full items-center px-3 text-meta text-subtle-foreground">
        Timing unconfirmed
        {objective?.targetEnd && visible(objective.targetEnd) && (
          <span
            className="absolute"
            style={{ left: `${pct(objective.targetEnd)}%`, top: 3 }}
          >
            <TargetFlag height={26} />
            <span className="sr-only">Target {objective.targetLabel}</span>
          </span>
        )}
      </div>
    );
  const left = pct(span.start);
  const right = Math.max(pct(span.end), left + 0.8);
  const share = deliveredShare(items, today);
  const target =
    objective?.targetEnd && visible(objective.targetEnd)
      ? pct(objective.targetEnd)
      : null;
  const late =
    objective?.late && objective.completion && objective.targetEnd
      ? monthsLate(objective.completion, objective.targetEnd)
      : 0;
  const overrunFrom =
    late && target != null && target > left && target < right
      ? ((target - left) / (right - left)) * 100
      : null;
  const anchor = Math.max(right, target ?? 0);
  const after = anchor <= 76;
  const finish = objective ? objective.completion : span.end;
  const barTop = compact ? 10 : 22;
  return (
    <div className={cn("relative", compact ? "h-7" : "h-full")}>
      <div
        className={cn(
          "absolute h-2.5 overflow-hidden rounded-full bg-[var(--roadmap-track)]",
        )}
        style={{
          top: barTop,
          left: `${left}%`,
          width: `${right - left}%`,
        }}
      >
        <span
          className="absolute inset-y-0 left-0 rounded-full"
          style={{
            width: `${share > 0 ? Math.max(share * 100, 3) : 0}%`,
            background: color ?? "var(--roadmap-progress)",
          }}
        />
        {overrunFrom != null && (
          <span
            className="absolute inset-y-0 right-0"
            style={{
              left: `${overrunFrom}%`,
              backgroundImage:
                "repeating-linear-gradient(135deg, var(--roadmap-overrun) 0 4px, color-mix(in srgb, var(--roadmap-overrun) 35%, var(--card)) 4px 8px)",
            }}
          />
        )}
      </div>
      {target != null && (
        <span
          className="absolute"
          style={{
            left: `${target}%`,
            top: barTop - (compact ? 8 : 10),
          }}
        >
          <TargetFlag height={compact ? 22 : 26} />
          <span className="sr-only">Target {objective?.targetLabel}</span>
        </span>
      )}
      {!compact && (
        <span
          className={cn(
            "absolute flex items-center gap-1.5 text-meta whitespace-nowrap text-muted-foreground tabular",
          )}
          style={
            after
              ? { left: `calc(${anchor}% + 14px)`, top: barTop - 4 }
              : { right: `calc(${100 - anchor}% + 4px)`, top: 3 }
          }
        >
          {finish ? (
            <span className="font-semibold text-foreground">
              {objective ? "" : "Finish "}
              {monthYear(finish)}
            </span>
          ) : null}
          {objective &&
            (late ? (
              <span className="font-medium text-caution">
                ▲ {late} mo past target
              </span>
            ) : objective.completion && objective.targetEnd ? (
              <span>· On target</span>
            ) : objective.undated ? (
              <span>· {objective.undated} awaiting schedule</span>
            ) : null)}
        </span>
      )}
    </div>
  );
}
