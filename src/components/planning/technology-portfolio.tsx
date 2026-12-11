"use client";
import Link from "next/link";
import {
  technologyInUse,
  technologyAnnualPrice,
  technologyPriceSubtotal,
} from "@/lib/domain/technology";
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
        (t) => technologyInUse(t.values) && caps(t).includes(capability.id),
      ),
      proposed: tech.filter(
        (t) =>
          state(t) !== "retired" &&
          !technologyInUse(t.values) &&
          caps(t).includes(capability.id),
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
  const prices = existing.map((r) => technologyAnnualPrice(r.values));
  const subtotal = technologyPriceSubtotal(prices);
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
        label="Domains with deployments"
        value={covered}
        unit={`of ${coverage.length}`}
        detail={`${pct}% have a partial or full deployment`}
      >
        <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
          <span
            className="block h-full rounded-full bg-primary"
            style={{ width: `${pct}%` }}
          />
        </span>
      </Metric>
      <Metric
        label="No deployment recorded"
        value={gaps.length}
        detail={
          gaps.length
            ? `${answered} have pending / unverified technology`
            : "Every applicable domain has a recorded deployment"
        }
        onSelect={gaps.length ? onGaps : undefined}
      />
      <Metric
        label="Annual run cost"
        value={
          subtotal.mixed
            ? "Multiple currencies"
            : subtotal.amount !== null
              ? Number(subtotal.amount).toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })
              : "Unknown"
        }
        unit={subtotal.currency ?? undefined}
        detail={
          subtotal.mixed
            ? "Review annual prices by currency below"
            : `${subtotal.incomplete} incomplete baseline cost${subtotal.incomplete === 1 ? "" : "s"}; known subtotal`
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
  const cols = renderActions ? 6 : 5;
  return (
    <DataTable caption="Technology portfolio" minWidth={980}>
      <thead>
        <tr>
          <Th className="w-[29%]">Technology / need</Th>
          <Th className="w-36">Purchase / deployment</Th>
          <Th className="w-40" align="right">
            Annual price
          </Th>
          <Th className="w-36" align="right">
            Maintenance
          </Th>
          <Th>Domains / decision</Th>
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
            const price = technologyAnnualPrice(r.values);
            const department = (key: string) =>
              data.options.functions.find((d) => d.id === r.values[key])
                ?.label ?? "Not recorded";
            const hours = num(r.values.maintenanceHoursPerMonth);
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
                  <p className="mt-1 text-meta font-medium text-muted-foreground">
                    {r.values.recordType === "need"
                      ? "Technology need"
                      : r.values.recordType === "product"
                        ? "Specific product"
                        : "Type not recorded"}
                    {Array.isArray(r.values.productOptions) &&
                    r.values.productOptions.length
                      ? ` - ${r.values.productOptions.length} candidate${r.values.productOptions.length === 1 ? "" : "s"}`
                      : ""}
                  </p>
                  <p className="mt-0.5 text-meta text-muted-foreground">
                    {[vendor, category].filter(Boolean).join(" · ") ||
                      "No vendor or category"}
                    {owner ? ` · Owner: ${owner}` : ""}
                  </p>
                  <p className="mt-1 text-meta text-muted-foreground">
                    Owning team: {department("owningDepartmentId")}
                    <br />
                    Funding team: {department("payingDepartmentId")}
                  </p>
                  {r.values.description ? (
                    <p className="mt-1 line-clamp-1 text-meta text-subtle-foreground">
                      {String(r.values.description)}
                    </p>
                  ) : null}
                </Td>
                <Td className="py-3">
                  <span className="mb-2 block text-meta">
                    {r.values.procurementStatus &&
                    r.values.procurementStatus !== "unknown"
                      ? humanize(String(r.values.procurementStatus))
                      : "Purchase not recorded"}
                  </span>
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
                <Td className="py-3 text-dense tabular" align="right">
                  {price.amount === null
                    ? "Unknown"
                    : `${Number(price.amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${price.currency ?? "currency unknown"}`}
                  <span className="mt-1 block text-meta text-muted-foreground">
                    {price.basis}
                    {price.incomplete ? " - incomplete" : ""}
                  </span>
                </Td>
                <Td className="py-3 text-dense tabular" align="right">
                  {hours === null
                    ? "Unknown"
                    : `${hours.toLocaleString("en-US")} h / month`}
                  {hours !== null && (
                    <span className="mt-1 block text-meta text-muted-foreground">
                      {(hours * 12).toLocaleString("en-US")} h / year
                    </span>
                  )}
                </Td>
                <Td className="py-3">
                  <CapabilityChips
                    ids={caps(r)}
                    label={label}
                    link={link}
                    max={2}
                  />
                  <p className="mt-2 text-meta text-muted-foreground">
                    {decisionLabel[decision] ?? humanize(decision)}
                  </p>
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
        ? {
            text: "No deployment · option pending",
            tone: "caution" as Tone,
            rank: 1,
          }
        : { text: "No deployment recorded", tone: "critical" as Tone, rank: 0 }
      : c.existing.length > 1
        ? {
            text: `${c.existing.length} deployments`,
            tone: "accent" as Tone,
            rank: 2,
          }
        : { text: "Deployment recorded", tone: "positive" as Tone, rank: 3 };
  const shown = coverage
    .filter((c) =>
      filter === "gaps"
        ? !c.existing.length
        : filter === "overlap"
          ? c.existing.length > 1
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
          ? c.existing.length > 1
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
            { value: "gaps", label: `No deployment ${count("gaps")}` },
            {
              value: "overlap",
              label: `Multiple deployments ${count("overlap")}`,
            },
          ]}
          onChange={setFilter}
        />
        <p className="flex items-center gap-4 text-meta text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-5 rounded-sm border border-hairline bg-card" />
            Deployment recorded
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-5 rounded-sm border border-dashed border-primary/50" />
            Pending / unverified
          </span>
        </p>
      </div>
      <DataTable caption="Technology coverage by domain" minWidth={980}>
        <thead>
          <tr>
            <Th className="w-[28%]">Domain</Th>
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
