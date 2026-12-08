"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown, ChevronRight } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";
import { Segmented } from "@/components/ui/segmented";
import {
  compactNumber,
  dependencyConflicts,
  fillLabels,
  packWithDependencies,
  type RoadmapFill,
} from "@/lib/domain/roadmap-layout";
import { pillars, type Pillar } from "@/lib/pillars";
import { cn } from "@/lib/utils";
import {
  currencyFormat,
  dateRange,
  monthYear,
  pillarColor,
  type ObjectiveLane,
  type RoadmapItem,
} from "./roadmap-model";
import type { PlanningRow } from "@/lib/domain/planning";
import { levelName } from "@/lib/domain/maturity";
import type { CapacityView } from "@/lib/domain/capacity-strip";
import { CapacityStrip } from "./capacity-strip";

export const fillClass: Record<RoadmapFill, string> = {
  funded: "roadmap-funded",
  proposed: "roadmap-proposed",
  tentative: "roadmap-tentative",
  complete: "roadmap-complete",
  paused: "roadmap-paused",
};

const RAIL = 216;
const TRACK_H = 36;
const BAR_H = 26;
const DIRECTIONAL_FROM = 3;
const laneCss = (color: string) => ({ "--lane": color }) as React.CSSProperties;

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
  maturityNotes = [],
}: {
  item: RoadmapItem;
  prerequisites?: RoadmapItem[];
  dependents?: RoadmapItem[];
  conflict?: string;
  maturityNotes?: string[];
}) {
  const pillar = pillars.find((p) => p.id === item.pillar);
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
          {pillar?.short ?? "Cross-cutting"}
          {item.priority !== null ? ` · Priority ${item.priority}` : ""}
        </p>
        <p className="mt-1 text-dense font-semibold text-foreground">
          {item.title}
        </p>
      </div>
      {item.row.values.expectedMaturity != null && (
        <p className="mb-2 text-meta">
          Maturity ambition: {Number(item.row.values.expectedMaturity)} ·{" "}
          {levelName(Number(item.row.values.expectedMaturity))}.
          Capability-specific outcomes determine the projection; assessments
          remain unchanged.
          {maturityNotes.map((note, n) => (
            <span key={n} className="block">
              {note}
            </span>
          ))}
        </p>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-meta">
        <dt className="text-muted-foreground">Timing</dt>
        <dd className="tabular">
          {dateRange(item)}{" "}
          <span className="text-muted-foreground">· {item.basis}</span>
        </dd>
        <dt className="text-muted-foreground">Status</dt>
        <dd>
          {item.statusLabel}
          {fillLabels[item.fill] !== item.statusLabel && (
            <span className="text-muted-foreground">
              {" "}
              · {fillLabels[item.fill]}
            </span>
          )}
        </dd>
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
              {c.uplift > 0 ? (
                <span className="ml-1 font-semibold text-positive">
                  +{c.uplift}
                </span>
              ) : null}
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
      {item.late ? (
        <p className="text-meta font-medium text-critical">
          Past planned finish or forecast misses the desired period
        </p>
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

/** Executive roadmap: pillar swimlanes of packed, named bars. */
export function RoadmapTimeline({
  items,
  startYear,
  fiscalStartMonth = 1,
  maturityNotes = {},
  today,
  scope,
  scopedCapIds,
  onOpen,
  onShift,
  capacity,
  capacityStorageId = "roadmap",
  objectiveLanes,
  groupBy = "pillar",
  onGroupBy,
}: {
  items: RoadmapItem[];
  startYear: number;
  fiscalStartMonth?: number;
  maturityNotes?: Record<string, string[]>;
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
}) {
  const [span, setSpan] = useState<"5" | "3" | "1">("5");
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
  const from = Date.UTC(startYear, fiscalStartMonth - 1, 1);
  const to = Date.UTC(startYear + years, fiscalStartMonth - 1, 1);
  const time = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  const pct = (iso: string) =>
    Math.min(100, Math.max(0, ((time(iso) - from) / (to - from)) * 100));
  const columns =
    years === 1
      ? [1, 2, 3, 4].map((q) => ({
          key: `q${q}`,
          label: `Q${q}`,
          sub: String(startYear + (fiscalStartMonth === 1 ? 0 : 1)),
          directional: false,
          from: Date.UTC(startYear, fiscalStartMonth - 1 + (q - 1) * 3, 1),
          to: Date.UTC(startYear, fiscalStartMonth - 1 + q * 3, 1),
        }))
      : Array.from({ length: years }, (_, i) => ({
          key: String(startYear + i),
          label: String(startYear + i + (fiscalStartMonth === 1 ? 0 : 1)),
          sub: i === DIRECTIONAL_FROM ? "Directional" : "",
          directional: i >= DIRECTIONAL_FROM,
          from: Date.UTC(startYear + i, fiscalStartMonth - 1, 1),
          to: Date.UTC(startYear + i + 1, fiscalStartMonth - 1, 1),
        }));
  const todayPct = pct(today);
  const showToday = time(today) > from && time(today) < to;

  const inWindow = (i: RoadmapItem) =>
    i.start && i.end && time(i.start) < to && time(i.end) > from;
  const placed = items.filter(inWindow);
  const tray = items.filter((i) => !inWindow(i));

  const byObjective = groupBy === "objective" && !!objectiveLanes;
  const lanes: Lane[] = byObjective
    ? objectiveLanes.map((l) => ({
        key: `objective:${l.key}`,
        label: l.label,
        color:
          l.key === "none"
            ? pillarColor(null)
            : l.late
              ? "var(--critical)"
              : "var(--primary)",
        items: l.items.filter(inWindow),
        objective: l,
      }))
    : scope
      ? Object.values(
          placed.reduce<Record<string, Lane>>((acc, item) => {
            const cap =
              item.capabilities.find((c) => scopedCapIds.has(c.id)) ??
              item.capabilities[0];
            const key = cap?.id ?? "none";
            acc[key] ??= {
              key,
              label: cap?.label ?? "No capability",
              color: pillarColor(scope.id),
              items: [],
            };
            acc[key].items.push(item);
            return acc;
          }, {}),
        ).sort(
          (a, b) =>
            Math.min(...a.items.map((i) => time(i.start!))) -
              Math.min(...b.items.map((i) => time(i.start!))) ||
            a.label.localeCompare(b.label),
        )
      : [
          ...pillars.map((p) => ({
            key: p.id,
            label: p.name,
            color: pillarColor(p.id),
            items: placed.filter((i) => i.pillar === p.id),
          })),
          {
            key: "cross",
            label: "Cross-cutting",
            color: pillarColor(null),
            items: placed.filter((i) => !i.pillar),
          },
        ].filter((l) => l.items.length);

  const pxToPct = (px: number) => (px / width) * 100;
  const layout = (lane: Lane) =>
    packWithDependencies(
      lane.items.map((item) => {
        const left = pct(item.start!);
        const right = Math.max(pct(item.end!), left + pxToPct(6));
        const barPx = ((right - left) / 100) * width;
        const labelPx = item.short.length * 6.7 + 28;
        const inside = barPx >= Math.min(labelPx, 150);
        const reserve = inside
          ? right
          : right + pxToPct(10 + Math.min(labelPx, 320));
        return {
          item: { item, left, right, inside },
          id: item.row.id,
          dependencyIds: item.dependencyIds,
          start: left,
          end: reserve,
        };
      }),
      pxToPct(6),
    );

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
  const links = (byObjective ? [] : placed).flatMap((item) =>
    item.dependencyIds
      .filter((id) => placedIds.has(id))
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
  const layoutKey = `${linkKey}#${width}#${span}#${[...collapsed].join(",")}#${placed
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
          // Drop from the underside of the prerequisite near its end, run
          // along the empty gap between rows, then into the dependent's
          // leading edge, so the line never crosses an unrelated bar.
          const x1 = Math.max(a.left + 6, Math.min(a.right - 10, b.left - 14));
          const x2 = b.left;
          const below = b.mid > a.mid;
          const y1 = below ? a.bottom : a.top;
          const gutter = below ? b.top - 5 : b.bottom + 5;
          const d =
            Math.abs(gutter - y1) < 2 || x2 - 8 === x1
              ? `M${x1} ${y1} V${b.mid} H${x2 - 2}`
              : `M${x1} ${y1} V${gutter} H${x2 - 8} V${b.mid} H${x2 - 2}`;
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

  const gridOverlay = (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 right-0 flex"
      style={{ left: RAIL }}
    >
      {columns.map((c) => (
        <div
          key={c.key}
          className={cn(
            "relative flex-1 border-l border-border/60",
            c.directional && "directional-wash",
          )}
        >
          {years > 1 &&
            [25, 50, 75].map((q) => (
              <span
                key={q}
                className="absolute inset-y-0 border-l border-dashed border-hairline"
                style={{ left: `${q}%` }}
              />
            ))}
        </div>
      ))}
    </div>
  );

  return (
    <section aria-labelledby="initiative-timeline" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div>
          <h2 id="initiative-timeline" className="text-section font-semibold">
            Improvement roadmap
          </h2>
          <p className="mt-0.5 text-dense text-muted-foreground">
            {placed.length} improvements
            {byObjective
              ? ` across ${objectiveLanes.filter((l) => l.key !== "none").length} objectives`
              : scope
                ? ` in ${scope.name}`
                : ` across ${lanes.length} pillars`}{" "}
            · {startYear}–{startYear + years - 1}. Hover a bar for detail.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
            {(["funded", "proposed", "tentative", "complete"] as const).map(
              (f) => (
                <li
                  key={f}
                  className="flex items-center gap-1.5"
                  style={laneCss("#64748b")}
                >
                  <span className={cn("h-3 w-6 rounded-[4px]", fillClass[f])} />
                  {fillLabels[f]}
                </li>
              ),
            )}
            <li className="flex items-center gap-1.5">
              <span className="relative h-3 w-6 rounded-[4px] bg-muted">
                <span className="absolute inset-y-0.5 right-0.5 w-[3px] rounded-full bg-critical" />
              </span>
              Past finish
            </li>
            {links.length > 0 && (
              <li className="flex items-center gap-1.5">
                <svg aria-hidden="true" width="24" height="10">
                  <path
                    d="M1 5 H19"
                    stroke="var(--muted-foreground)"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M17 1 L23 5 L17 9 z"
                    fill="var(--muted-foreground)"
                  />
                </svg>
                Depends on
              </li>
            )}
          </ul>
          {objectiveLanes && onGroupBy && (
            <Segmented
              size="sm"
              label="Group lanes by"
              value={groupBy}
              onChange={onGroupBy}
              options={[
                { value: "pillar", label: scope ? "Capability" : "Pillar" },
                { value: "objective", label: "Objective" },
              ]}
            />
          )}
          <Segmented
            size="sm"
            label="Timeline span"
            value={span}
            onChange={setSpan}
            options={[
              { value: "5", label: "5 years" },
              { value: "3", label: "3 years" },
              {
                value: "1",
                label: String(startYear + (fiscalStartMonth === 1 ? 0 : 1)),
              },
            ]}
            className="print-hidden"
          />
        </div>
      </div>

      {conflicts.length > 0 && (
        <div className="mb-3 rounded-lg border border-critical/25 bg-critical-subtle/60 px-4 py-3">
          <p className="text-dense font-semibold text-critical">
            {conflicts.length} improvement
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
                      is committed to {dateRange(item)} but depends on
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
                  {onShift && (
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
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="relative overflow-clip rounded-xl border bg-card shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
        {/* Axis */}
        <div
          className="sticky top-12 z-20 grid rounded-t-xl border-b bg-card/95 backdrop-blur"
          style={{ gridTemplateColumns: `${RAIL}px 1fr` }}
        >
          <div className="flex items-end px-5 pb-2.5 text-meta font-medium text-muted-foreground">
            {byObjective ? "Objective" : scope ? "Capability" : "Pillar"}
          </div>
          <div ref={axisRef} className="relative flex">
            {columns.map((c) => (
              <div
                key={c.key}
                className={cn(
                  "flex-1 border-l border-border/60 px-3 pt-3 pb-2",
                  c.directional && "directional-wash",
                )}
              >
                <span className="block text-section font-semibold text-foreground tabular">
                  {c.label}
                </span>
                <span className="block h-4 text-meta font-medium text-subtle-foreground">
                  {c.sub}
                </span>
              </div>
            ))}
            {showToday && (
              <span
                className="absolute bottom-1.5 z-10 -translate-x-1/2 rounded-full bg-critical px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white shadow-sm"
                style={{ left: `${todayPct}%` }}
              >
                Today · {monthYear(today)}
              </span>
            )}
          </div>
        </div>

        {/* Lanes */}
        <div className="relative" ref={canvasRef}>
          {gridOverlay}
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
                    markerWidth="7"
                    markerHeight="7"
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
                    strokeWidth={active && hovered ? 2 : 1.5}
                    strokeDasharray={p.conflict ? "4 3" : undefined}
                    strokeLinejoin="round"
                    markerEnd={`url(#roadmap-arrow-${p.conflict ? "conflict" : "link"})`}
                    opacity={active ? 0.9 : 0.15}
                    className="transition-opacity duration-150"
                  />
                );
              })}
            </svg>
          )}
          {showToday && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 z-10 w-px bg-critical/70"
              style={{
                left: `calc(${RAIL}px + (100% - ${RAIL}px) * ${todayPct / 100})`,
              }}
            />
          )}
          {lanes.map((lane) => {
            const packed = layout(lane);
            const tracks = Math.max(1, ...packed.map((p) => p.track + 1));
            const isCollapsed = collapsed.has(lane.key);
            const hours = lane.items.reduce((s, i) => s + (i.hours ?? 0), 0);
            const uplift = lane.items.filter(
              (i) => i.row.values.expectedMaturity != null,
            ).length;
            return (
              <div
                key={lane.key}
                className="relative grid border-b border-border/70 last:border-b-0"
                style={{
                  gridTemplateColumns: `${RAIL}px 1fr`,
                  ...laneCss(lane.color),
                }}
              >
                <div className="relative z-10 border-r border-border/60 bg-card px-5 py-4">
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-1 bg-[var(--lane)]"
                  />
                  <button
                    type="button"
                    onClick={() => toggle(lane.key)}
                    aria-expanded={!isCollapsed}
                    className="flex w-full items-start gap-1.5 text-left text-dense font-semibold text-foreground hover:text-primary"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    )}
                    <span className="min-w-0">{lane.label}</span>
                  </button>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 pl-5.5 text-meta text-muted-foreground">
                    <dt>Improvements</dt>
                    <dd className="text-right font-medium text-foreground tabular">
                      {lane.items.length}
                    </dd>
                    {hours > 0 && (
                      <>
                        <dt>Effort</dt>
                        <dd className="text-right font-medium text-foreground tabular">
                          {compactNumber(hours)} h
                        </dd>
                      </>
                    )}
                    {lane.objective && lane.objective.key !== "none" && (
                      <>
                        <dt>Target</dt>
                        <dd className="text-right font-medium text-foreground tabular">
                          {lane.objective.targetLabel ?? "Not set"}
                        </dd>
                        <dt>Completes</dt>
                        <dd
                          className={cn(
                            "text-right font-medium tabular",
                            lane.objective.late
                              ? "text-critical"
                              : lane.objective.completion
                                ? "text-foreground"
                                : "text-caution",
                          )}
                        >
                          {lane.objective.completion
                            ? monthYear(lane.objective.completion)
                            : lane.objective.items.length
                              ? `${lane.objective.undated} ${lane.objective.items.some((i) => i.unscheduled) ? "not scheduled" : "undated"}`
                              : "No improvements"}
                        </dd>
                      </>
                    )}
                    {uplift > 0 && (
                      <>
                        <dt>Maturity mappings</dt>
                        <dd className="text-right font-medium text-positive tabular">
                          {uplift} improvements
                        </dd>
                      </>
                    )}
                  </dl>
                </div>
                {isCollapsed ? (
                  <DensityStrip
                    items={lane.items}
                    from={from}
                    to={to}
                    buckets={years * 4}
                  />
                ) : (
                  <div
                    className="relative"
                    style={{ height: tracks * TRACK_H + 20 }}
                  >
                    {lane.objective && (
                      <ObjectiveMarkers
                        lane={lane.objective}
                        pct={pct}
                        visible={(iso) => time(iso) >= from && time(iso) <= to}
                      />
                    )}
                    {packed.map(
                      ({ item: { item, left, right, inside }, track }) => {
                        const top =
                          10 + track * TRACK_H + (TRACK_H - BAR_H) / 2;
                        const elapsed =
                          item.status === "in-progress" &&
                          showToday &&
                          todayPct > left &&
                          todayPct < right
                            ? ((todayPct - left) / (right - left)) * 100
                            : 0;
                        return (
                          <div key={item.row.id}>
                            <Tooltip
                              content={
                                <RoadmapHoverCard
                                  item={item}
                                  maturityNotes={maturityNotes[item.row.id]}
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
                                onClick={() => onOpen(item.row)}
                                onMouseEnter={() => setHovered(item.row.id)}
                                onMouseLeave={() => setHovered(null)}
                                onFocus={() => setHovered(item.row.id)}
                                onBlur={() => setHovered(null)}
                                aria-label={`${item.title}. ${dateRange(item)}, ${item.basis.toLowerCase()} timing. ${fillLabels[item.fill]}.${conflictText(item) ? ` ${conflictText(item)}.` : ""}`}
                                className={cn(
                                  "group absolute z-[5] flex items-center gap-1.5 overflow-hidden rounded-[7px] px-2.5 text-left text-[12.5px] leading-none font-medium whitespace-nowrap transition-[transform,box-shadow,filter,opacity] duration-150 hover:z-[15] hover:-translate-y-px hover:shadow-md hover:brightness-[1.03] focus-visible:z-[15] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                                  fillClass[item.fill],
                                  conflictById.has(item.row.id) &&
                                    "ring-2 ring-critical ring-offset-1 ring-offset-card",
                                  dimmed(item.row.id) && "opacity-25",
                                )}
                                style={{
                                  top,
                                  height: BAR_H,
                                  left: `${left}%`,
                                  width: `${right - left}%`,
                                }}
                              >
                                {elapsed > 0 && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute inset-y-0 left-0 bg-black/12"
                                    style={{ width: `${elapsed}%` }}
                                  />
                                )}
                                {item.fill === "complete" && (
                                  <Check
                                    aria-hidden="true"
                                    className="relative size-3.5 shrink-0"
                                  />
                                )}
                                {inside && (
                                  <span className="relative min-w-0 truncate">
                                    {item.short}
                                  </span>
                                )}
                                {item.late && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute inset-y-1 right-1 w-[3px] rounded-full bg-critical"
                                  />
                                )}
                              </button>
                            </Tooltip>
                            {!inside && (
                              <span
                                aria-hidden="true"
                                className={cn(
                                  "pointer-events-none absolute z-[4] truncate text-[12.5px] leading-none font-medium text-foreground/85",
                                  dimmed(item.row.id) && "opacity-25",
                                )}
                                style={{
                                  top: top + (BAR_H - 12) / 2,
                                  left: `calc(${right}% + 8px)`,
                                  maxWidth: 320,
                                }}
                              >
                                {item.short}
                              </span>
                            )}
                          </div>
                        );
                      },
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {!lanes.length && (
            <p className="relative z-10 px-5 py-16 text-center text-dense text-muted-foreground">
              No improvements fall within {startYear}–{startYear + years - 1}.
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
      <p className="mt-2 text-meta text-muted-foreground">
        Expected maturity is an absolute level. Scenario recognition follows
        feasible completion and maturity prerequisites; assessments remain
        unchanged.
      </p>

      {tray.length > 0 && (
        <details className="mt-3 rounded-lg border bg-card px-4 py-3">
          <summary className="cursor-pointer text-dense font-medium text-foreground">
            {tray.length} improvement{tray.length === 1 ? "" : "s"} not shown on
            this view
            <span className="ml-2 font-normal text-muted-foreground">
              no dates, or outside {startYear}–{startYear + years - 1}
            </span>
          </summary>
          <ul className="mt-3 divide-y divide-hairline">
            {tray.map((item) => (
              <li
                key={item.row.id}
                className="flex items-center justify-between gap-4 py-2"
              >
                <button
                  type="button"
                  onClick={() => onOpen(item.row)}
                  className="min-w-0 truncate text-left text-dense font-medium hover:text-primary hover:underline"
                >
                  {item.short}
                </button>
                <span className="shrink-0 text-meta text-muted-foreground tabular">
                  {item.start && item.end ? dateRange(item) : "Needs dates"}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="print-only mt-2 text-xs">
        Bars show committed dates, otherwise forecast or desired timing. Years{" "}
        {startYear + DIRECTIONAL_FROM}–{startYear + 4} are directional. As of{" "}
        {today}.
      </p>
    </section>
  );
}

/** Target-period line and projected completion point for an objective lane. */
function ObjectiveMarkers({
  lane,
  pct,
  visible,
}: {
  lane: ObjectiveLane;
  pct: (iso: string) => number;
  visible: (iso: string) => boolean;
}) {
  return (
    <>
      {lane.targetEnd && visible(lane.targetEnd) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 z-[4] border-l-2 border-dashed border-caution/80"
          style={{ left: `${pct(lane.targetEnd)}%` }}
        >
          <span className="absolute top-0.5 left-1 text-[10px] font-semibold whitespace-nowrap text-caution">
            Target {lane.targetLabel}
          </span>
        </div>
      )}
      {lane.completion && visible(lane.completion) && (
        <Tooltip
          content={`Projected completion ${monthYear(lane.completion)}${lane.late ? ", after the target" : ""}`}
        >
          <span
            role="img"
            aria-label={`Projected completion ${monthYear(lane.completion)}`}
            className={cn(
              "absolute bottom-1 z-[8] size-2.5 -translate-x-1/2 rotate-45 rounded-[2px] ring-2 ring-card",
              lane.late ? "bg-critical" : "bg-positive",
            )}
            style={{ left: `${pct(lane.completion)}%` }}
          />
        </Tooltip>
      )}
    </>
  );
}

/** Collapsed lane: how much work is active in each quarter. */
function DensityStrip({
  items,
  from,
  to,
  buckets,
}: {
  items: RoadmapItem[];
  from: number;
  to: number;
  buckets: number;
}) {
  const size = (to - from) / buckets;
  const counts = Array.from({ length: buckets }, (_, b) => {
    const s = from + b * size;
    const e = s + size;
    return items.filter(
      (i) =>
        Date.parse(`${i.start}T00:00:00Z`) < e &&
        Date.parse(`${i.end}T00:00:00Z`) > s,
    ).length;
  });
  const max = Math.max(1, ...counts);
  return (
    <div className="relative flex items-center gap-[2px] px-1 py-4">
      {counts.map((c, i) => (
        <span
          key={i}
          title={`${c} active`}
          className="h-6 flex-1 rounded-[3px] bg-[var(--lane)]"
          style={{ opacity: c ? 0.15 + (c / max) * 0.85 : 0.05 }}
        />
      ))}
    </div>
  );
}
