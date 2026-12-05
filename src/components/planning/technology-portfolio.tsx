"use client";
import Link from "next/link";
import { useState } from "react";
import { Badge, type Tone } from "@/components/ui/badge";
import { Metric, MetricStrip } from "@/components/ui/metric";
import { DataTable, EmptyRow, Td, Th, Tr } from "@/components/ui/table";
import { Tooltip } from "@/components/ui/tooltip";
import { ViewTabs } from "@/components/ui/toolbar";
import { humanize } from "@/lib/presentation/labels";
import { cn } from "@/lib/utils";
import {
  planningAccountability,
  type PlanningData,
  type PlanningRow,
} from "@/lib/domain/planning";

type Capability = PlanningData["options"]["capabilities"][number];
const caps = (r: PlanningRow) => (r.values.capabilityIds as string[]) ?? [];
const state = (r: PlanningRow) => String(r.values.state ?? "proposed");
const num = (v: unknown) =>
  v === null || v === undefined || v === "" ? null : Number(v);

const stateOrder = ["existing", "proposed", "retired"];
const stateHeading: Record<string, string> = {
  existing: "In the portfolio",
  proposed: "Proposed options",
  retired: "Retired",
};
const deploymentTone: Record<string, Tone> = {
  deployed: "positive",
  partial: "caution",
  pilot: "accent",
  planned: "muted",
  offline: "critical",
};
const decisionLabel: Record<string, string> = {
  inventory: "Retain",
  optimization: "Optimize",
  expansion: "Expand",
  consolidation: "Consolidate",
  replacement: "Replace",
  retirement: "Retire",
  acquisition: "Acquire",
  "managed-service": "Managed service",
};

export type CoverageRow = {
  capability: Capability;
  existing: PlanningRow[];
  proposed: PlanningRow[];
};

export function technologyCoverage(
  capabilities: Capability[],
  rows: PlanningRow[],
): CoverageRow[] {
  const tech = rows.filter((r) => r.kind === "technology");
  return capabilities
    .filter((c) => c.applicable)
    .map((capability) => ({
      capability,
      existing: tech.filter(
        (t) => state(t) === "existing" && caps(t).includes(capability.id),
      ),
      proposed: tech.filter(
        (t) => state(t) === "proposed" && caps(t).includes(capability.id),
      ),
    }));
}

export function TechnologyMetrics({
  rows,
  coverage,
  onGaps,
}: {
  rows: PlanningRow[];
  coverage: CoverageRow[];
  onGaps: () => void;
}) {
  const existing = rows.filter((r) => state(r) === "existing");
  const proposed = rows.filter((r) => state(r) === "proposed");
  const covered = coverage.filter((c) => c.existing.length).length;
  const gaps = coverage.filter((c) => !c.existing.length);
  const answered = gaps.filter((c) => c.proposed.length).length;
  const costs = existing
    .map(
      (r) =>
        (num(r.values.annualLicenseCost) ?? 0) +
        (num(r.values.annualOperatingCost) ?? 0),
    )
    .filter((v) => v > 0);
  const pct = coverage.length
    ? Math.round((covered / coverage.length) * 100)
    : 0;
  return (
    <MetricStrip columns={4} className="print-hidden">
      <Metric
        label="Tools in the portfolio"
        value={existing.length}
        detail={`${proposed.length} proposed option${proposed.length === 1 ? "" : "s"} under evaluation`}
      />
      <Metric
        label="Capabilities covered"
        value={covered}
        unit={`of ${coverage.length}`}
        detail={`${pct}% of applicable capabilities have a tool`}
      >
        <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
          <span
            className="block h-full rounded-full bg-primary"
            style={{ width: `${pct}%` }}
          />
        </span>
      </Metric>
      <Metric
        label="Coverage gaps"
        value={gaps.length}
        detail={
          gaps.length
            ? `${answered} answered by a proposed option`
            : "Every applicable capability has a tool"
        }
        onSelect={gaps.length ? onGaps : undefined}
      />
      <Metric
        label="Annual run cost"
        value={
          costs.length
            ? costs.reduce((a, b) => a + b, 0).toLocaleString("en-US")
            : "—"
        }
        unit={costs.length ? "USD" : undefined}
        detail={
          costs.length
            ? `${existing.length - costs.length} tools without a cost`
            : "No licensing or operating costs recorded"
        }
      />
    </MetricStrip>
  );
}

function CapabilityChips({
  ids,
  label,
  link,
  max = 3,
}: {
  ids: string[];
  label: (id: string) => string;
  link: (href: string) => string;
  max?: number;
}) {
  if (!ids.length)
    return (
      <span className="text-meta text-subtle-foreground">None linked</span>
    );
  const shown = ids.slice(0, max);
  const rest = ids.slice(max);
  return (
    <ul className="flex flex-wrap gap-1">
      {shown.map((id) => (
        <li key={id}>
          <Link
            href={link(`/capabilities?topic=${id}`)}
            className="inline-flex h-6 max-w-56 items-center truncate rounded-sm border border-hairline bg-muted/40 px-2 text-meta text-foreground hover:border-primary/40 hover:text-primary"
          >
            <span className="truncate">{label(id)}</span>
          </Link>
        </li>
      ))}
      {rest.length ? (
        <li>
          <Tooltip content={rest.map(label).join(", ")}>
            <span className="inline-flex h-6 cursor-default items-center rounded-sm px-1.5 text-meta font-medium text-muted-foreground">
              +{rest.length} more
            </span>
          </Tooltip>
        </li>
      ) : null}
    </ul>
  );
}

export function TechnologyPortfolio({
  rows,
  data,
  link,
  onOpen,
  renderActions,
  hasFilters,
}: {
  rows: PlanningRow[];
  data: PlanningData;
  link: (href: string) => string;
  onOpen: (row: PlanningRow) => void;
  renderActions?: (row: PlanningRow) => React.ReactNode;
  hasFilters: boolean;
}) {
  const label = (id: string) =>
    data.options.capabilities.find((c) => c.id === id)?.label ?? id;
  const groups = stateOrder
    .map((s) => ({ s, items: rows.filter((r) => state(r) === s) }))
    .filter((g) => g.items.length);
  const cols = renderActions ? 5 : 4;
  return (
    <DataTable caption="Technology portfolio" minWidth={980}>
      <thead>
        <tr>
          <Th className="w-[34%]">Technology</Th>
          <Th className="w-36">Deployment</Th>
          <Th className="w-36">Decision</Th>
          <Th>Capabilities supported</Th>
          {renderActions && (
            <Th className="w-20" align="right">
              <span className="sr-only">Actions</span>
            </Th>
          )}
        </tr>
      </thead>
      {groups.map(({ s, items }) => (
        <tbody key={s}>
          <tr>
            <th
              colSpan={cols}
              scope="colgroup"
              className="border-b border-hairline bg-muted/50 px-4 py-2 text-left text-meta font-medium text-muted-foreground"
            >
              {stateHeading[s] ?? humanize(s)}
              <span className="ml-2 font-normal text-subtle-foreground tabular">
                {items.length}
              </span>
            </th>
          </tr>
          {items.map((r) => {
            const vendor = String(r.values.vendor ?? "").trim();
            const category = String(r.values.category ?? "").trim();
            const deployment = String(r.values.deploymentState ?? "unknown");
            const decision = String(r.values.decision ?? "inventory");
            const owner = planningAccountability(
              r.values,
              data.options.positions,
            );
            return (
              <Tr key={r.id} className="group">
                <Td className="py-3">
                  <button
                    type="button"
                    onClick={() => onOpen(r)}
                    className="text-left text-body font-medium text-foreground hover:text-primary"
                  >
                    {String(r.values.title)}
                  </button>
                  <p className="mt-0.5 text-meta text-muted-foreground">
                    {[vendor, category].filter(Boolean).join(" · ") ||
                      "No vendor or category"}
                    {owner ? ` · Owner: ${owner}` : ""}
                  </p>
                  {r.values.description ? (
                    <p className="mt-1 line-clamp-1 text-meta text-subtle-foreground">
                      {String(r.values.description)}
                    </p>
                  ) : null}
                </Td>
                <Td className="py-3">
                  {deployment === "unknown" ? (
                    <span className="text-meta text-subtle-foreground">
                      Not recorded
                    </span>
                  ) : (
                    <Badge tone={deploymentTone[deployment] ?? "neutral"}>
                      {humanize(deployment)}
                    </Badge>
                  )}
                </Td>
                <Td className="py-3 text-dense">
                  {decisionLabel[decision] ?? humanize(decision)}
                </Td>
                <Td className="py-3">
                  <CapabilityChips ids={caps(r)} label={label} link={link} />
                </Td>
                {renderActions && (
                  <Td
                    className="py-3 opacity-60 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
                    align="right"
                  >
                    {renderActions(r)}
                  </Td>
                )}
              </Tr>
            );
          })}
        </tbody>
      ))}
      {!groups.length && (
        <tbody>
          <EmptyRow
            colSpan={cols}
            title="No technology to show"
            description={
              hasFilters
                ? "Adjust or clear the filters to see more."
                : "Add the tools you run today and the options you are evaluating."
            }
          />
        </tbody>
      )}
    </DataTable>
  );
}

type CoverageFilter = "all" | "gaps" | "overlap";

export function TechnologyCoverage({
  coverage,
  link,
  levelNames,
  filter: initial = "all",
}: {
  coverage: CoverageRow[];
  link: (href: string) => string;
  levelNames: string[];
  filter?: CoverageFilter;
}) {
  const [filter, setFilter] = useState<CoverageFilter>(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setFilter(initial);
  }
  const verdict = (c: CoverageRow) =>
    !c.existing.length
      ? c.proposed.length
        ? { text: "Gap · option proposed", tone: "caution" as Tone, rank: 1 }
        : { text: "Gap · no tool", tone: "critical" as Tone, rank: 0 }
      : c.existing.length > 2
        ? {
            text: `Overlap · ${c.existing.length} tools`,
            tone: "accent" as Tone,
            rank: 2,
          }
        : { text: "Covered", tone: "positive" as Tone, rank: 3 };
  const shown = coverage
    .filter((c) =>
      filter === "gaps"
        ? !c.existing.length
        : filter === "overlap"
          ? c.existing.length > 2
          : true,
    )
    .sort(
      (a, b) =>
        verdict(a).rank - verdict(b).rank ||
        a.capability.label.localeCompare(b.capability.label),
    );
  const count = (f: CoverageFilter) =>
    coverage.filter((c) =>
      f === "gaps"
        ? !c.existing.length
        : f === "overlap"
          ? c.existing.length > 2
          : true,
    ).length;
  const level = (v: number | null) =>
    v === null ? "Not assessed" : `${v} ${levelNames[v] ?? ""}`.trim();
  const tool = (t: PlanningRow, proposed: boolean) => (
    <li
      key={t.id}
      className={cn(
        "inline-flex h-6 items-center rounded-sm px-2 text-meta",
        proposed
          ? "border border-dashed border-primary/50 text-primary"
          : "border border-hairline bg-card font-medium text-foreground",
      )}
    >
      {String(t.values.title)}
    </li>
  );
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-4">
        <ViewTabs
          label="Coverage filter"
          mode="toggle"
          value={filter}
          options={[
            { value: "all", label: `All ${count("all")}` },
            { value: "gaps", label: `Gaps ${count("gaps")}` },
            { value: "overlap", label: `Overlap ${count("overlap")}` },
          ]}
          onChange={setFilter}
        />
        <p className="flex items-center gap-4 text-meta text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-5 rounded-sm border border-hairline bg-card" />
            In the portfolio
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-5 rounded-sm border border-dashed border-primary/50" />
            Proposed option
          </span>
        </p>
      </div>
      <DataTable caption="Technology coverage by capability" minWidth={980}>
        <thead>
          <tr>
            <Th className="w-[28%]">Capability</Th>
            <Th className="w-40">Maturity</Th>
            <Th>Technology</Th>
            <Th className="w-44">Coverage</Th>
          </tr>
        </thead>
        <tbody>
          {shown.map((c) => {
            const v = verdict(c);
            return (
              <Tr key={c.capability.id}>
                <Td className="py-3">
                  <Link
                    href={link(`/capabilities?topic=${c.capability.id}`)}
                    className="text-body font-medium text-foreground hover:text-primary"
                  >
                    {c.capability.label}
                  </Link>
                </Td>
                <Td className="py-3 text-meta">
                  <span className="text-foreground">
                    {level(c.capability.current)}
                  </span>
                  {c.capability.target !== null ? (
                    <span className="block text-muted-foreground">
                      Target {level(c.capability.target)}
                    </span>
                  ) : null}
                </Td>
                <Td className="py-3">
                  {c.existing.length || c.proposed.length ? (
                    <ul className="flex flex-wrap gap-1">
                      {c.existing.map((t) => tool(t, false))}
                      {c.proposed.map((t) => tool(t, true))}
                    </ul>
                  ) : (
                    <span className="text-meta text-subtle-foreground">
                      No technology recorded
                    </span>
                  )}
                </Td>
                <Td className="py-3">
                  <Badge tone={v.tone}>{v.text}</Badge>
                </Td>
              </Tr>
            );
          })}
          {!shown.length && (
            <EmptyRow
              colSpan={4}
              title={filter === "gaps" ? "No coverage gaps" : "Nothing to show"}
            />
          )}
        </tbody>
      </DataTable>
    </div>
  );
}
