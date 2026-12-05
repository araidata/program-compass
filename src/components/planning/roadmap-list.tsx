"use client";
import { Fragment, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";
import { Segmented } from "@/components/ui/segmented";
import { compactNumber } from "@/lib/domain/roadmap-layout";
import { pillars } from "@/lib/pillars";
import { cn } from "@/lib/utils";
import type { PlanningRow } from "@/lib/domain/planning";
import { fillClass, RoadmapHoverCard } from "./roadmap-timeline";
import { dateRange, pillarColor, type RoadmapItem } from "./roadmap-model";

export type RoadmapGroup = "pillar" | "priority" | "team" | "none";
export type RoadmapSort = "start" | "priority" | "title";

const sparkFill: Record<RoadmapItem["fill"], string> = {
  funded: "bg-[var(--lane)]",
  proposed: "bg-[color-mix(in_oklch,var(--lane)_62%,var(--card))]",
  tentative: "roadmap-tentative",
  complete: "bg-[color-mix(in_oklch,var(--lane)_30%,var(--card))]",
  paused: "bg-neutral",
};
const laneCss = (color: string) => ({ "--lane": color }) as React.CSSProperties;
const initials = (name: string) =>
  name
    .replace(/&/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

/** Portfolio list: one line per improvement; everything else in a drawer. */
export function RoadmapList({
  items,
  startYear,
  group,
  sort,
  onGroup,
  onSort,
  onOpen,
  ownerOf,
  renderDetails,
  renderActions,
  empty,
}: {
  items: RoadmapItem[];
  startYear: number;
  group: RoadmapGroup;
  sort: RoadmapSort;
  onGroup: (g: RoadmapGroup) => void;
  onSort: (s: RoadmapSort) => void;
  onOpen: (row: PlanningRow) => void;
  ownerOf: (row: PlanningRow) => string | null;
  renderDetails: (row: PlanningRow) => React.ReactNode;
  renderActions?: (row: PlanningRow) => React.ReactNode;
  empty: React.ReactNode;
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const from = Date.UTC(startYear, 0, 1);
  const to = Date.UTC(startYear + 5, 0, 1);
  const pct = (iso: string) =>
    Math.min(
      100,
      Math.max(
        0,
        ((Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - from) / (to - from)) *
          100,
      ),
    );
  const sorted = [...items].sort((a, b) =>
    sort === "priority"
      ? b.priority - a.priority ||
        (a.start ?? "9").localeCompare(b.start ?? "9")
      : sort === "title"
        ? a.short.localeCompare(b.short)
        : (a.start ?? "9999").localeCompare(b.start ?? "9999") ||
          b.priority - a.priority,
  );
  const groups: {
    key: string;
    label: string;
    color?: string;
    items: RoadmapItem[];
  }[] =
    group === "pillar"
      ? [
          ...pillars.map((p) => ({
            key: p.id,
            label: p.name,
            color: pillarColor(p.id),
            items: sorted.filter((i) => i.pillar === p.id),
          })),
          {
            key: "cross",
            label: "Cross-cutting",
            color: pillarColor(null),
            items: sorted.filter((i) => !i.pillar),
          },
        ]
      : group === "priority"
        ? [5, 4, 3, 2, 1].map((p) => ({
            key: String(p),
            label: `Priority ${p}${p === 5 ? " · highest" : p === 1 ? " · lowest" : ""}`,
            items: sorted.filter((i) => i.priority === p),
          }))
        : group === "team"
          ? Object.entries(
              sorted.reduce<Record<string, RoadmapItem[]>>((acc, i) => {
                const k = i.teams[0] ?? "No team assigned";
                (acc[k] ??= []).push(i);
                return acc;
              }, {}),
            )
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([k, v]) => ({ key: k, label: k, items: v }))
          : [{ key: "all", label: "", items: sorted }];

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section aria-label="Improvements" className="min-w-0">
      <div className="print-hidden mb-2 flex flex-wrap items-center justify-end gap-3">
        <span className="text-meta text-muted-foreground">Group</span>
        <Segmented
          size="sm"
          label="Group improvements by"
          value={group}
          onChange={onGroup}
          options={[
            { value: "pillar", label: "Pillar" },
            { value: "priority", label: "Priority" },
            { value: "team", label: "Team" },
            { value: "none", label: "None" },
          ]}
        />
        <span className="ml-2 text-meta text-muted-foreground">Sort</span>
        <Segmented
          size="sm"
          label="Sort improvements by"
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
        <div className="grid grid-cols-[minmax(0,1fr)_200px_220px_96px_36px_72px] items-center border-b px-4 py-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          <span className="pl-7">Improvement</span>
          <span>Delivery</span>
          <span className="flex justify-between pr-2">
            <span>{startYear}</span>
            <span>{startYear + 4}</span>
          </span>
          <span>Status</span>
          <span />
          <span />
        </div>
        {groups
          .filter((g) => g.items.length)
          .map((g) => {
            const hours = g.items.reduce((s, i) => s + (i.hours ?? 0), 0);
            return (
              <Fragment key={g.key}>
                {g.label && (
                  <div
                    className="flex items-center gap-2 border-b bg-muted/40 px-4 py-2"
                    style={g.color ? laneCss(g.color) : undefined}
                  >
                    {g.color && (
                      <span className="size-2 rounded-full bg-[var(--lane)]" />
                    )}
                    <span className="text-dense font-semibold text-foreground">
                      {g.label}
                    </span>
                    <span className="text-meta text-muted-foreground tabular">
                      {g.items.length} improvement
                      {g.items.length === 1 ? "" : "s"}
                      {hours ? ` · ${compactNumber(hours)} h` : ""}
                    </span>
                  </div>
                )}
                <ul className="divide-y divide-hairline border-b border-border/70 last:border-b-0">
                  {g.items.map((item) => {
                    const isOpen = open.has(item.row.id);
                    const owner = ownerOf(item.row);
                    const serious = item.flags.filter(
                      (f) => f !== "No owner" && f !== "No committed dates",
                    );
                    const left = item.start ? pct(item.start) : 0;
                    const right = item.end ? pct(item.end) : 0;
                    return (
                      <li
                        key={item.row.id}
                        style={laneCss(pillarColor(item.pillar))}
                        className="relative"
                      >
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-0 left-0 w-[3px] bg-[var(--lane)]"
                        />
                        <div className="grid min-h-14 grid-cols-[minmax(0,1fr)_200px_220px_96px_36px_72px] items-center px-4 py-2 transition-colors hover:bg-hover/60">
                          <div className="flex min-w-0 items-start gap-2">
                            <button
                              type="button"
                              onClick={() => toggle(item.row.id)}
                              aria-expanded={isOpen}
                              aria-label={`${isOpen ? "Hide" : "Show"} details for ${item.title}`}
                              className="mt-0.5 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              {isOpen ? (
                                <ChevronDown className="size-4" />
                              ) : (
                                <ChevronRight className="size-4" />
                              )}
                            </button>
                            <div className="min-w-0">
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  title={`Priority ${item.priority}`}
                                  className={cn(
                                    "shrink-0 rounded px-1 text-[10px] leading-4 font-semibold tabular",
                                    item.priority >= 4
                                      ? "bg-foreground text-background"
                                      : "bg-muted text-muted-foreground",
                                  )}
                                >
                                  P{item.priority}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onOpen(item.row)}
                                  title={item.title}
                                  className="min-w-0 truncate text-left text-dense font-medium text-foreground hover:text-primary hover:underline"
                                >
                                  {item.short}
                                </button>
                              </div>
                              {item.capabilities.length > 0 && (
                                <p className="mt-1 flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
                                  {item.capabilities.slice(0, 2).map((c) => (
                                    <span
                                      key={c.id}
                                      className="max-w-56 truncate rounded-sm bg-muted px-1.5 py-px"
                                    >
                                      {c.label}
                                    </span>
                                  ))}
                                  {item.capabilities.length > 2 && (
                                    <span className="tabular">
                                      +{item.capabilities.length - 2}
                                    </span>
                                  )}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex min-w-0 items-center gap-2 pr-3">
                            {item.teams[0] ? (
                              <span
                                aria-hidden="true"
                                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_oklch,var(--lane)_14%,var(--card))] text-[10px] font-semibold text-foreground"
                              >
                                {initials(item.teams[0])}
                              </span>
                            ) : (
                              <span
                                aria-hidden="true"
                                className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed text-[10px] text-subtle-foreground"
                              >
                                —
                              </span>
                            )}
                            <span className="min-w-0">
                              <span className="block truncate text-meta text-foreground">
                                {owner ?? item.teams[0] ?? "No team assigned"}
                              </span>
                              <span className="block text-[11px] text-muted-foreground tabular">
                                {item.hours
                                  ? `${item.hours.toLocaleString("en-US")} h`
                                  : "Not estimated"}
                                {item.teams.length > 1
                                  ? ` · ${item.teams.length} teams`
                                  : ""}
                              </span>
                            </span>
                          </div>
                          <Tooltip
                            content={<RoadmapHoverCard item={item} />}
                            className="w-80 max-w-80 rounded-lg border bg-popover p-3 text-popover-foreground"
                          >
                            <div
                              className="pr-4"
                              tabIndex={0}
                              aria-label={dateRange(item)}
                            >
                              <div className="relative h-2 rounded-full bg-track">
                                {[20, 40, 60, 80].map((t) => (
                                  <span
                                    key={t}
                                    aria-hidden="true"
                                    className="absolute inset-y-0 w-px bg-card"
                                    style={{ left: `${t}%` }}
                                  />
                                ))}
                                {item.start && item.end && right > left && (
                                  <span
                                    className={cn(
                                      "absolute inset-y-0 rounded-full",
                                      sparkFill[item.fill],
                                    )}
                                    style={{
                                      left: `${left}%`,
                                      width: `${Math.max(right - left, 2)}%`,
                                    }}
                                  />
                                )}
                              </div>
                              <span className="mt-1 block text-[11px] text-muted-foreground tabular">
                                {dateRange(item)}
                              </span>
                            </div>
                          </Tooltip>
                          <span>
                            <span
                              className={cn(
                                "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium",
                                item.fill === "funded"
                                  ? fillClass.funded
                                  : item.fill === "complete"
                                    ? "bg-positive-subtle text-positive"
                                    : item.fill === "paused"
                                      ? "bg-caution-subtle text-caution"
                                      : "bg-muted text-muted-foreground",
                              )}
                            >
                              {item.fill === "funded" &&
                              item.status === "proposed"
                                ? "Funded"
                                : item.statusLabel}
                            </span>
                          </span>
                          <span className="flex justify-center">
                            {item.flags.length > 0 && (
                              <Tooltip
                                content={
                                  <ul className="space-y-0.5">
                                    {item.flags.map((f) => (
                                      <li key={f}>{f}</li>
                                    ))}
                                  </ul>
                                }
                              >
                                <button
                                  type="button"
                                  aria-label={`${item.flags.length} planning flag${item.flags.length === 1 ? "" : "s"}: ${item.flags.join("; ")}`}
                                  className={cn(
                                    "rounded p-1 hover:bg-muted",
                                    item.late
                                      ? "text-critical"
                                      : serious.length
                                        ? "text-caution"
                                        : "text-subtle-foreground",
                                  )}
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
                          <div className="border-t border-hairline bg-muted/25 py-4 pr-6 pl-14 text-meta">
                            <div className="grid gap-x-8 gap-y-3 lg:grid-cols-2">
                              {item.row.values.description ? (
                                <div>
                                  <p className="mb-1 font-medium text-foreground">
                                    Scope
                                  </p>
                                  <p className="whitespace-pre-wrap text-muted-foreground">
                                    {String(item.row.values.description)}
                                  </p>
                                </div>
                              ) : null}
                              <div className="space-y-2">
                                {item.row.values.outcomes ? (
                                  <div>
                                    <p className="mb-1 font-medium text-foreground">
                                      Expected outcomes
                                    </p>
                                    <p className="whitespace-pre-wrap text-muted-foreground">
                                      {String(item.row.values.outcomes)}
                                    </p>
                                  </div>
                                ) : null}
                                <p className="text-muted-foreground">
                                  <span className="font-medium text-foreground">
                                    Timing:
                                  </span>{" "}
                                  {dateRange(item)} ({item.basis.toLowerCase()})
                                  · Desired{" "}
                                  {String(
                                    item.row.values.targetPeriod ||
                                      "not entered",
                                  )}{" "}
                                  · Forecast {item.forecastText}
                                </p>
                              </div>
                            </div>
                            <div className="mt-3 flex flex-col gap-1.5">
                              {renderDetails(item.row)}
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Fragment>
            );
          })}
        {!items.length && empty}
      </div>
    </section>
  );
}
