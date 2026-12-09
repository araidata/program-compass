"use client";
import { Fragment, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";
import { Segmented } from "@/components/ui/segmented";
import { fiscalCalendarYear } from "@/lib/domain/improvements";
import { compactNumber, fillLabels } from "@/lib/domain/roadmap-layout";

import { cn } from "@/lib/utils";
import type { PlanningRow } from "@/lib/domain/planning";
import { LaneLine, RoadmapHoverCard, barLook } from "./roadmap-timeline";
import {
  dateRange,
  monthYear,
  monthsLate,
  pillarColor,
  workSpan,
  type ObjectiveLane,
  type RoadmapItem,
} from "./roadmap-model";

export type RoadmapGroup =
  "objective" | "pillar" | "priority" | "team" | "none";
export type RoadmapSort = "start" | "priority" | "title";

const COLS =
  "grid-cols-[minmax(0,1fr)_minmax(160px,240px)_76px_76px_64px_112px_28px_56px]";
const pill =
  "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium whitespace-nowrap";

type Group = {
  key: string;
  label: string;
  color?: string;
  items: RoadmapItem[];
  objective?: ObjectiveLane;
};

/** Objective status in words, shared by the header pill and screen readers. */
function objectiveStatus(o: ObjectiveLane) {
  if (o.late && o.completion && o.targetEnd)
    return {
      text: `${monthsLate(o.completion, o.targetEnd)} mo late`,
      className: "bg-caution-subtle text-caution",
    };
  if (o.completion && o.targetEnd)
    return { text: "On target", className: "bg-primary/10 text-foreground" };
  if (!o.targetEnd)
    return { text: "No target", className: "bg-muted text-muted-foreground" };
  return {
    text: o.undated ? "Awaiting dates" : "Not scheduled",
    className: "bg-muted text-muted-foreground",
  };
}

function itemStatus(item: RoadmapItem) {
  if (item.late)
    return {
      text: "Late vs target",
      className: "bg-caution-subtle text-caution",
    };
  if (item.status === "in-progress")
    return { text: "In progress", className: "bg-primary/10 text-foreground" };
  if (item.fill === "complete")
    return {
      text: fillLabels.complete,
      className: "bg-muted text-muted-foreground",
    };
  return { text: fillLabels[item.fill], className: "bg-muted text-foreground" };
}

/** Portfolio list: objectives (or another grouping) with a summary line each,
 * then one line per improvement; everything else in a drawer. */
export function RoadmapList({
  items,
  startYear,
  fiscalStartMonth = 1,
  group,
  sort,
  onGroup,
  onSort,
  onOpen,
  ownerOf,
  renderDetails,
  renderActions,
  empty,
  objectiveLanes,
  today,
  pillarLabels = {},
  baselineEnds,
}: {
  items: RoadmapItem[];
  startYear: number;
  fiscalStartMonth?: number;
  group: RoadmapGroup;
  sort: RoadmapSort;
  onGroup: (g: RoadmapGroup) => void;
  onSort: (s: RoadmapSort) => void;
  onOpen: (row: PlanningRow) => void;
  ownerOf: (row: PlanningRow) => string | null;
  renderDetails: (row: PlanningRow) => React.ReactNode;
  renderActions?: (row: PlanningRow) => React.ReactNode;
  empty: React.ReactNode;
  /** Enables grouping by strategic objective. */
  objectiveLanes?: ObjectiveLane[];
  today: string;
  pillarLabels?: Record<string, string>;
  /** Finish dates before what-if headcount, to show what moved. */
  baselineEnds?: Map<string, string | null>;
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const calendarStartYear = fiscalCalendarYear(startYear, fiscalStartMonth);
  const from = Date.UTC(calendarStartYear, fiscalStartMonth - 1, 1);
  const to = Date.UTC(calendarStartYear + 5, fiscalStartMonth - 1, 1);
  const time = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  const pct = (iso: string) =>
    Math.min(100, Math.max(0, ((time(iso) - from) / (to - from)) * 100));
  const visible = (iso: string) => time(iso) >= from && time(iso) <= to;
  const todayPct = pct(today);
  const showToday = time(today) > from && time(today) < to;

  const sorted = [...items].sort((a, b) =>
    sort === "priority"
      ? (b.priority ?? 0) - (a.priority ?? 0) ||
        (a.start ?? "9").localeCompare(b.start ?? "9")
      : sort === "title"
        ? a.short.localeCompare(b.short)
        : (a.start ?? "9999").localeCompare(b.start ?? "9999") ||
          (b.priority ?? 0) - (a.priority ?? 0),
  );
  const order = new Map(sorted.map((i, n) => [i.row.id, n]));
  const grouping: RoadmapGroup =
    group === "objective" && !objectiveLanes ? "pillar" : group;

  const groups: Group[] =
    grouping === "objective"
      ? objectiveLanes!.map((l) => ({
          key: `objective:${l.key}`,
          label: l.label,
          objective: l.key === "none" ? undefined : l,
          items: l.items
            .filter((i) => order.has(i.row.id))
            .sort((a, b) => order.get(a.row.id)! - order.get(b.row.id)!),
        }))
      : grouping === "pillar"
        ? [
            ...Object.entries(pillarLabels).map(([id, label]) => ({
              key: id,
              label,
              color: pillarColor(id),
              items: sorted.filter((i) => i.pillar === id),
            })),
            {
              key: "cross",
              label: "Cross-cutting",
              color: pillarColor(null),
              items: sorted.filter((i) => !i.pillar),
            },
          ]
        : grouping === "priority"
          ? [
              ...[5, 4, 3, 2, 1].map((p) => ({
                key: String(p),
                label: `Priority ${p}${p === 5 ? " · highest" : p === 1 ? " · lowest" : ""}`,
                items: sorted.filter((i) => i.priority === p),
              })),
              {
                key: "none",
                label: "No priority set",
                items: sorted.filter((i) => i.priority === null),
              },
            ]
          : grouping === "team"
            ? Object.entries(
                sorted.reduce<Record<string, RoadmapItem[]>>((acc, i) => {
                  const k = i.responsibleTeamId ?? "none";
                  (acc[k] ??= []).push(i);
                  return acc;
                }, {}),
              )
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([k, v]) => ({
                  key: k,
                  label: v[0].responsibleTeamLabel ?? "No team assigned",
                  items: v,
                }))
            : [{ key: "all", label: "", items: sorted }];

  const toggleIn =
    (set: typeof setOpen) =>
    (id: string): void =>
      set((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
  const toggle = toggleIn(setOpen);
  const toggleGroup = toggleIn(setCollapsed);

  const ticks = [20, 40, 60, 80];
  const timelineGuides = (
    <>
      {ticks.map((t) => (
        <span
          key={t}
          aria-hidden="true"
          className="absolute inset-y-0 w-px bg-hairline"
          style={{ left: `${t}%` }}
        />
      ))}
      {showToday && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 w-[1.5px] bg-primary/70"
          style={{ left: `${todayPct}%` }}
        />
      )}
    </>
  );

  return (
    <section aria-label="Initiatives" className="min-w-0">
      <div className="print-hidden mb-2 flex flex-wrap items-center justify-end gap-3">
        <span className="text-meta text-muted-foreground">Group</span>
        <Segmented
          size="sm"
          label="Group initiatives by"
          value={grouping}
          onChange={onGroup}
          options={[
            ...(objectiveLanes
              ? [{ value: "objective" as const, label: "Objective" }]
              : []),
            { value: "pillar", label: "Pillar" },
            { value: "priority", label: "Priority" },
            { value: "team", label: "Team" },
            { value: "none", label: "None" },
          ]}
        />
        <span className="ml-2 text-meta text-muted-foreground">Sort</span>
        <Segmented
          size="sm"
          label="Sort initiatives by"
          value={sort}
          onChange={onSort}
          options={[
            { value: "start", label: "Start" },
            { value: "priority", label: "Priority" },
            { value: "title", label: "Name" },
          ]}
        />
      </div>
      <div className="overflow-clip rounded-xl border bg-card">
        <div
          className={cn(
            "grid items-end gap-x-3 border-b px-4 py-2 text-meta font-medium text-muted-foreground",
            COLS,
          )}
        >
          <span className="pl-7">
            {grouping === "objective" ? "Objective / initiative" : "Initiative"}
          </span>
          <span className="flex justify-between tabular">
            <span>FY{startYear}</span>
            <span>FY{startYear + 4}</span>
          </span>
          <span>Target</span>
          <span>Finish</span>
          <span className="text-right">Effort</span>
          <span>Status</span>
          <span />
          <span />
        </div>
        {groups
          .filter((g) => g.items.length)
          .map((g) => {
            const hours = g.items.reduce((s, i) => s + (i.hours ?? 0), 0);
            const isCollapsed = collapsed.has(g.key);
            const o = g.objective;
            const status = o ? objectiveStatus(o) : null;
            const span = workSpan(g.items);
            const finish = o ? o.completion : (span?.end ?? null);
            const groupPillars = [
              ...new Set(g.items.map((i) => pillarColor(i.pillar))),
            ];
            return (
              <Fragment key={g.key}>
                {g.label && (
                  <div
                    className={cn(
                      "grid min-h-12 items-center gap-x-3 border-b bg-muted/40 px-4 py-1.5",
                      COLS,
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleGroup(g.key)}
                      aria-expanded={!isCollapsed}
                      className="flex min-w-0 items-center gap-2 rounded-md py-0.5 text-left hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
                      {g.color && (
                        <span
                          aria-hidden="true"
                          className="size-2 shrink-0 rounded-full"
                          style={{ background: g.color }}
                        />
                      )}
                      <span className="min-w-0">
                        <span
                          className="block truncate text-dense font-semibold text-foreground"
                          title={g.label}
                        >
                          {g.label}
                        </span>
                        <span className="flex items-center gap-1.5 text-[11.5px] text-subtle-foreground tabular">
                          {grouping === "objective" && (
                            <span aria-hidden="true" className="flex gap-0.5">
                              {groupPillars.map((c) => (
                                <span
                                  key={c}
                                  className="size-1.5 rounded-full"
                                  style={{ background: c }}
                                />
                              ))}
                            </span>
                          )}
                          {g.items.length} initiative
                          {g.items.length === 1 ? "" : "s"}
                        </span>
                      </span>
                    </button>
                    <div className="relative">
                      {timelineGuides}
                      <LaneLine
                        compact
                        items={g.items}
                        objective={o}
                        color={grouping === "objective" ? undefined : g.color}
                        pct={pct}
                        visible={visible}
                        today={today}
                      />
                    </div>
                    <span className="text-meta text-foreground tabular">
                      {o?.targetLabel ?? (o ? "Not set" : "")}
                    </span>
                    <span className="text-meta font-semibold text-foreground tabular">
                      {finish ? monthYear(finish) : "—"}
                    </span>
                    <span className="text-right text-meta text-foreground tabular">
                      {hours ? `${compactNumber(hours)} h` : "—"}
                    </span>
                    <span>
                      {status && (
                        <span className={cn(pill, status.className)}>
                          {status.text}
                        </span>
                      )}
                    </span>
                    <span />
                    <span />
                  </div>
                )}
                {!isCollapsed && (
                  <ul className="divide-y divide-hairline border-b border-border/70 last:border-b-0">
                    {g.items.map((item) => {
                      const isOpen = open.has(item.row.id);
                      const owner = ownerOf(item.row);
                      const serious = item.flags.filter(
                        (f) =>
                          !/owner|committed|fund|approv|past|overdue/i.test(f),
                      );
                      const left = item.start ? pct(item.start) : 0;
                      const right = item.end ? pct(item.end) : 0;
                      const look = barLook(item);
                      const elapsed =
                        look.inProgress &&
                        showToday &&
                        todayPct > left &&
                        right > left
                          ? Math.min(
                              100,
                              ((todayPct - left) / (right - left)) * 100,
                            )
                          : 0;
                      const st = itemStatus(item);
                      return (
                        <li key={item.row.id} className="relative">
                          <div
                            className={cn(
                              "grid min-h-12 items-center gap-x-3 px-4 py-1.5 transition-colors hover:bg-hover/60",
                              COLS,
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <button
                                type="button"
                                onClick={() => toggle(item.row.id)}
                                aria-expanded={isOpen}
                                aria-label={`${isOpen ? "Hide" : "Show"} details for ${item.title}`}
                                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                              >
                                {isOpen ? (
                                  <ChevronDown className="size-4" />
                                ) : (
                                  <ChevronRight className="size-4" />
                                )}
                              </button>
                              <div className="min-w-0">
                                <div className="flex min-w-0 items-center gap-1.5">
                                  <span
                                    aria-hidden="true"
                                    className="size-[7px] shrink-0 rounded-full"
                                    style={{
                                      background: pillarColor(item.pillar),
                                    }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => onOpen(item.row)}
                                    title={item.title}
                                    className="min-w-0 truncate text-left text-dense font-medium text-foreground hover:text-primary hover:underline"
                                  >
                                    {item.title}
                                  </button>
                                  {item.priority !== null && (
                                    <span
                                      title={`Priority ${item.priority}`}
                                      className="shrink-0 rounded bg-muted px-1 text-[10px] leading-4 font-semibold text-muted-foreground tabular"
                                    >
                                      P{item.priority}
                                    </span>
                                  )}
                                </div>
                                <p className="truncate pl-[13px] text-[11.5px] text-subtle-foreground">
                                  {owner ?? item.teams[0] ?? "No team assigned"}
                                  {item.capabilities.length
                                    ? ` · ${item.capabilities[0].label}`
                                    : ""}
                                  {item.capabilities.length > 1
                                    ? ` +${item.capabilities.length - 1}`
                                    : ""}
                                </p>
                              </div>
                            </div>
                            <Tooltip
                              content={
                                <RoadmapHoverCard
                                  item={item}
                                  pillarLabels={pillarLabels}
                                />
                              }
                              className="w-80 max-w-80 rounded-lg border bg-popover p-3 text-popover-foreground"
                            >
                              <div
                                className="relative h-7 rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                tabIndex={0}
                                aria-label={dateRange(item)}
                              >
                                {timelineGuides}
                                {item.start && item.end && right > left ? (
                                  <span
                                    className={cn(
                                      "absolute top-[9px] h-2.5 overflow-hidden rounded-full",
                                      look.className,
                                    )}
                                    style={{
                                      ...look.style,
                                      left: `${left}%`,
                                      width: `${Math.max(right - left, 1.5)}%`,
                                    }}
                                  >
                                    {elapsed > 0 && (
                                      <span
                                        className="absolute inset-y-0 left-0 rounded-full bg-[var(--lane)]"
                                        style={{ width: `${elapsed}%` }}
                                      />
                                    )}
                                  </span>
                                ) : (
                                  <span className="absolute inset-0 flex items-center text-[11px] text-subtle-foreground">
                                    {item.start && item.end
                                      ? "Outside this window"
                                      : "Needs dates"}
                                  </span>
                                )}
                              </div>
                            </Tooltip>
                            <span />
                            <span className="text-meta text-foreground tabular">
                              {item.end ? monthYear(item.end) : "—"}
                              {(() => {
                                const was = baselineEnds?.get(item.row.id);
                                if (
                                  !was ||
                                  !item.end ||
                                  was === item.end.slice(0, 10)
                                )
                                  return null;
                                const sooner = item.end < was;
                                const n = sooner
                                  ? monthsLate(was, item.end)
                                  : monthsLate(item.end, was);
                                return (
                                  <span
                                    className={cn(
                                      "block text-[11px] font-medium",
                                      sooner ? "text-primary" : "text-caution",
                                    )}
                                  >
                                    {n} mo {sooner ? "sooner" : "later"}
                                  </span>
                                );
                              })()}
                            </span>
                            <span className="text-right text-meta text-muted-foreground tabular">
                              {item.hours
                                ? `${compactNumber(item.hours)} h`
                                : "—"}
                            </span>
                            <span>
                              <span className={cn(pill, st.className)}>
                                {st.text}
                              </span>
                            </span>
                            <span className="flex justify-center">
                              {serious.length > 0 && (
                                <Tooltip
                                  content={
                                    <ul className="space-y-0.5">
                                      {serious.map((f) => (
                                        <li key={f}>{f}</li>
                                      ))}
                                    </ul>
                                  }
                                >
                                  <button
                                    type="button"
                                    aria-label={`${item.flags.length} planning flag${item.flags.length === 1 ? "" : "s"}: ${item.flags.join("; ")}`}
                                    className="rounded p-1 text-muted-foreground hover:bg-muted"
                                  >
                                    <AlertTriangle className="size-3.5" />
                                  </button>
                                </Tooltip>
                              )}
                            </span>
                            <span className="flex justify-end">
                              {renderActions?.(item.row)}
                            </span>
                          </div>
                          {isOpen && (
                            <div className="border-t border-hairline bg-muted/20 py-3 pr-5 pl-12">
                              {renderDetails(item.row)}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Fragment>
            );
          })}
        {!items.length && empty}
      </div>
    </section>
  );
}
