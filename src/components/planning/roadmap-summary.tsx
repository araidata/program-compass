"use client";
import { AlertCircle, ChevronDown } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  compactNumber,
  fillLabels,
  type RoadmapFill,
} from "@/lib/domain/roadmap-layout";
import { pillars } from "@/lib/pillars";
import { cn } from "@/lib/utils";
import { fillClass } from "./roadmap-timeline";
import { currencyFormat, pillarColor, type RoadmapItem } from "./roadmap-model";

export type CoverageTotals = {
  basis?: "scenario" | "intended";
  openLevels: number;
  approvedLevels: number;
  potentialLevels: number;
  capabilities: number;
  horizonYear: number;
};

export type QualityCheck = {
  key: string;
  label: string;
  count: number;
  onSelect?: () => void;
};

const fills: RoadmapFill[] = ["funded", "proposed", "tentative", "complete"];

/** One slim band of leadership figures; data hygiene sits in a quiet chip. */
export function RoadmapSummary({
  items,
  coverage,
  quality,
}: {
  items: RoadmapItem[];
  coverage: CoverageTotals;
  quality: QualityCheck[];
}) {
  const hours = items.reduce((s, i) => s + (i.hours ?? 0), 0);
  const teams = new Set(items.flatMap((i) => i.teams)).size;
  const currency = items[0]?.currency ?? "USD";
  const oneTime = items.reduce((s, i) => s + (i.oneTimeCost ?? 0), 0);
  const annual = items.reduce((s, i) => s + (i.recurringCost ?? 0), 0);
  const byPillar = [
    ...pillars.map((p) => ({
      key: p.id,
      label: p.short,
      color: pillarColor(p.id),
      count: items.filter((i) => i.pillar === p.id).length,
    })),
    {
      key: "cross",
      label: "Cross-cutting",
      color: pillarColor(null),
      count: items.filter((i) => !i.pillar).length,
    },
  ].filter((p) => p.count);
  const byFill = fills
    .map((f) => ({ f, count: items.filter((i) => i.fill === f).length }))
    .filter((x) => x.count);
  const issues = quality.filter((q) => q.count > 0);
  const top = [...issues].sort((a, b) => b.count - a.count)[0];
  const uplift = coverage.approvedLevels;
  const potential = coverage.potentialLevels;

  return (
    <div className="print-hidden flex items-stretch gap-3">
      <div className="grid flex-1 grid-cols-4 divide-x divide-hairline rounded-xl border bg-card">
        <Tile label="Improvements">
          <Value>{items.length}</Value>
          <Bar
            segments={byPillar.map((p) => ({
              key: p.key,
              value: p.count,
              style: { background: p.color },
              title: `${p.label}: ${p.count}`,
            }))}
          />
          <Caption>
            {byPillar.map((p) => `${p.label} ${p.count}`).join(" · ")}
          </Caption>
        </Tile>
        <Tile label="Delivery effort">
          <Value>
            {compactNumber(hours)}
            <span className="ml-1 text-dense font-medium text-muted-foreground">
              hours
            </span>
          </Value>
          <Caption>
            {teams} team{teams === 1 ? "" : "s"} ·{" "}
            {oneTime || annual
              ? [
                  oneTime
                    ? `${currencyFormat(oneTime, currency)} one-time`
                    : "",
                  annual ? `${currencyFormat(annual, currency)}/yr` : "",
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "costs not yet entered"}
          </Caption>
        </Tile>
        <Tile
          label={`${coverage.basis === "scenario" ? "Scenario" : "Intended"} target-gap closure by ${coverage.horizonYear}`}
        >
          <Value className={cn(uplift > 0 && "text-positive")}>
            +{uplift}
            <span className="ml-1 text-dense font-medium text-muted-foreground">
              of {coverage.openLevels} levels
            </span>
          </Value>
          <Caption className={cn(!potential && "text-caution")}>
            {potential > uplift
              ? `+${potential} if all proposed work is approved`
              : potential
                ? `Across ${coverage.capabilities} capabilities`
                : "No eligible absolute maturity outcomes"}
          </Caption>
        </Tile>
        <Tile label="Commitment">
          <Value>
            {items.length
              ? Math.round(
                  ((byFill.find((x) => x.f === "funded")?.count ?? 0) /
                    items.length) *
                    100,
                )
              : 0}
            %
            <span className="ml-1 text-dense font-medium text-muted-foreground">
              funded
            </span>
          </Value>
          <Bar
            segments={byFill.map((x) => ({
              key: x.f,
              value: x.count,
              className: fillClass[x.f],
              style: { "--lane": "var(--primary)" } as React.CSSProperties,
              title: `${fillLabels[x.f]}: ${x.count}`,
            }))}
          />
          <Caption>
            {byFill
              .map((x) => `${x.count} ${fillLabels[x.f].toLowerCase()}`)
              .join(" · ")}
          </Caption>
        </Tile>
      </div>
      {issues.length > 0 && (
        <Popover>
          <PopoverTrigger className="flex w-48 shrink-0 flex-col justify-center rounded-xl border bg-card px-4 text-left transition-colors hover:bg-hover">
            <span className="flex items-center gap-1.5 text-meta font-medium text-muted-foreground">
              <AlertCircle
                className="size-3.5 text-caution"
                aria-hidden="true"
              />
              Data quality
              <ChevronDown className="ml-auto size-3.5" aria-hidden="true" />
            </span>
            <span className="mt-1 truncate text-dense font-medium text-foreground">
              <span className="text-caution tabular">{top.count}</span>{" "}
              {top.label.toLowerCase()}
            </span>
            <span className="text-meta text-muted-foreground">
              {issues.length > 1
                ? `+${issues.length - 1} more check${issues.length > 2 ? "s" : ""}`
                : "Select to review"}
            </span>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 p-1.5">
            <p className="px-2 pt-1 pb-1.5 text-meta font-medium text-muted-foreground">
              Records that need attention
            </p>
            <ul>
              {issues.map((q) => (
                <li key={q.key}>
                  <button
                    type="button"
                    disabled={!q.onSelect}
                    onClick={q.onSelect}
                    className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-dense hover:bg-hover disabled:hover:bg-transparent"
                  >
                    {q.label}
                    <span className="font-semibold text-caution tabular">
                      {q.count}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

function Tile({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 px-4 py-2.5">
      <p className="truncate text-meta font-medium text-muted-foreground">
        {label}
      </p>
      {children}
    </div>
  );
}

function Value({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "mt-0.5 text-[22px] leading-7 font-semibold tracking-tight text-foreground tabular",
        className,
      )}
    >
      {children}
    </p>
  );
}

function Caption({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn("mt-1 truncate text-meta text-muted-foreground", className)}
    >
      {children}
    </p>
  );
}

function Bar({
  segments,
}: {
  segments: {
    key: string;
    value: number;
    title: string;
    className?: string;
    style?: React.CSSProperties;
  }[];
}) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  return (
    <span className="mt-1.5 flex h-1.5 gap-[2px] overflow-hidden rounded-full">
      {segments.map((s) => (
        <span
          key={s.key}
          title={s.title}
          className={cn("h-full rounded-[2px]", s.className)}
          style={{ ...s.style, width: `${(s.value / total) * 100}%` }}
        />
      ))}
    </span>
  );
}
