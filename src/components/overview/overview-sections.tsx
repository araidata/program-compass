import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { GroupSummary, CapabilityView } from "@/lib/domain/capabilities";
import type { ReportPresentation } from "@/lib/domain/report-presentation";
import { formatMoney, readableDate } from "@/lib/domain/report-presentation";
import type { WorkforceData } from "@/lib/domain/workforce";
import { cn } from "@/lib/utils";
import { Badge, type Tone } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import {
  MaturityBar,
  MaturityLegend,
  StackedColumns,
  TrendLine,
  ValuesTable,
  compactMoney,
} from "@/components/analytics/visuals";

const one = (value: number | null | undefined) =>
  value == null ? "—" : value.toFixed(1);

/** Current-versus-target dot plots, one row per group (functions or pillars). */
export function GroupMaturity({
  groups,
  href,
  pillarLabels = false,
}: {
  groups: GroupSummary[];
  href: (group: GroupSummary) => string;
  pillarLabels?: boolean;
}) {
  return (
    <div>
      <div className="grid grid-cols-[minmax(8rem,12rem)_1fr_6.5rem_5.5rem] items-center gap-x-4 border-b border-hairline pb-2 text-meta font-medium text-muted-foreground">
        <span>{pillarLabels ? "Pillar" : "Function"}</span>
        <span className="flex justify-between tabular" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <span key={n}>{n}</span>
          ))}
        </span>
        <span className="text-right whitespace-nowrap">Current → target</span>
        <span className="text-right whitespace-nowrap">Below target</span>
      </div>
      <ul>
        {groups.map((group) => (
          <li key={group.key}>
            <Link
              href={href(group)}
              className="-mx-2 grid grid-cols-[minmax(8rem,12rem)_1fr_6.5rem_5.5rem] items-center gap-x-4 rounded-md px-2 py-2.5 transition-colors hover:bg-hover"
            >
              <span className="min-w-0">
                <span className="block truncate text-dense font-medium text-foreground">
                  {group.name}
                </span>
                <span className="block text-meta text-muted-foreground tabular">
                  {group.assessed} of {group.count} assessed
                </span>
              </span>
              <MaturityBar
                current={group.averageCurrent}
                target={group.averageTarget}
              />
              <span className="text-right text-dense tabular">
                <span className="font-medium text-foreground">
                  {one(group.averageCurrent)}
                </span>
                <span className="text-subtle-foreground"> → </span>
                <span className="text-muted-foreground">
                  {one(group.averageTarget)}
                </span>
              </span>
              <span
                className={cn(
                  "text-right text-dense tabular",
                  group.belowTarget
                    ? "font-medium text-caution"
                    : "text-muted-foreground",
                )}
              >
                {group.belowTarget || "—"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <MaturityLegend className="mt-3" />
    </div>
  );
}

export type Deficiency = { item: CapabilityView; reason: string; tone: Tone };

/** Ranked list of the capabilities that most need a planning decision. */
export function DeficiencyList({
  entries,
  href,
}: {
  entries: Deficiency[];
  href: (item: CapabilityView) => string;
}) {
  if (!entries.length)
    return (
      <EmptyState
        title="Nothing needs attention"
        description="No assessed capability is deficient, overdue or unowned."
      />
    );
  return (
    <ol className="divide-y divide-hairline">
      {entries.map(({ item, reason, tone }, index) => (
        <li key={item.id}>
          <Link
            href={href(item)}
            className="-mx-2 grid grid-cols-[1.25rem_minmax(0,1fr)_5.5rem] items-center gap-x-3 rounded-md px-2 py-2 transition-colors hover:bg-hover"
          >
            <span className="text-meta text-subtle-foreground tabular">
              {index + 1}
            </span>
            <span className="min-w-0">
              <span className="flex items-baseline gap-2">
                <span className="shrink-0 font-mono text-meta text-muted-foreground">
                  {item.code}
                </span>
                <span className="truncate text-dense font-medium text-foreground">
                  {item.name}
                </span>
              </span>
              <Badge tone={tone} className="mt-1">
                {reason}
              </Badge>
            </span>
            <MaturityBar
              current={item.currentLevel}
              target={item.targetLevel}
              size="sm"
            />
          </Link>
        </li>
      ))}
    </ol>
  );
}

const stateTone = (state: string): Tone =>
  state === "in-progress"
    ? "accent"
    : state === "completed"
      ? "positive"
      : state === "blocked"
        ? "critical"
        : "muted";
const humanize = (value: string) => {
  const text = value.replaceAll("-", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** First three years of included initiatives on a shared time axis. */
export function RoadmapStrip({
  model,
  href,
  limit = 6,
}: {
  model: ReportPresentation;
  href: (path: string) => string;
  limit?: number;
}) {
  if (!model.priorities.length)
    return (
      <EmptyState
        title="No initiatives in the plan"
        description="Add initiatives on the Roadmap or include them in the active funding scenario to show delivery commitments here."
      />
    );
  const start = Date.UTC(model.startYear, 0, 1);
  const end = Date.UTC(model.startYear + 3, 0, 1);
  const position = (date: string) =>
    Math.max(
      0,
      Math.min(100, ((new Date(date).getTime() - start) / (end - start)) * 100),
    );
  const rows = model.priorities.slice(0, limit);
  return (
    <div>
      <div className="grid grid-cols-[minmax(12rem,18rem)_1fr] gap-x-4 border-b border-hairline pb-2 text-meta font-medium text-muted-foreground">
        <span>Initiative</span>
        <span className="grid grid-cols-3">
          {[0, 1, 2].map((i) => (
            <span key={i} className="border-l border-hairline pl-2 tabular">
              {model.startYear + i}
            </span>
          ))}
        </span>
      </div>
      <ul>
        {rows.map((p) => (
          <li
            key={p.id}
            className="grid grid-cols-[minmax(12rem,18rem)_1fr] items-center gap-x-4 py-2"
          >
            <span className="min-w-0">
              <Link
                href={href(p.href)}
                className="block truncate text-dense font-medium text-foreground hover:underline"
              >
                {p.title}
              </Link>
              <span className="block truncate text-meta text-muted-foreground">
                {p.owner}
              </span>
            </span>
            <span className="relative h-6">
              <span
                aria-hidden="true"
                className="absolute inset-0 grid grid-cols-3"
              >
                {[0, 1, 2].map((i) => (
                  <span key={i} className="border-l border-hairline" />
                ))}
              </span>
              {p.start && p.end ? (
                <span
                  className="absolute top-1 flex h-4 items-center overflow-hidden rounded-sm bg-level-2 px-1.5 text-[11px] font-medium text-level-ink-2"
                  style={{
                    left: `${position(p.start)}%`,
                    width: `${Math.max(2, position(p.end) - position(p.start))}%`,
                  }}
                  aria-label={`${p.title}: ${readableDate(p.start)} to ${readableDate(p.end)}, ${humanize(p.state)}`}
                >
                  <span className="truncate">{humanize(p.state)}</span>
                </span>
              ) : (
                <span className="absolute top-1 left-2">
                  <Badge tone="caution">Dates needed</Badge>
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-meta text-muted-foreground">
        {rows.length < model.priorities.length
          ? `Highest-priority ${rows.length} of ${model.priorities.length} initiatives in scope.`
          : `${model.priorities.length} initiative${model.priorities.length === 1 ? "" : "s"} in scope.`}{" "}
        Status:{" "}
        {[...new Set(model.priorities.map((p) => p.state))].map((s, i) => (
          <span key={s}>
            {i ? ", " : ""}
            <Badge tone={stateTone(s)} className="h-4 px-1">
              {humanize(s)}
            </Badge>{" "}
            {model.priorities.filter((p) => p.state === s).length}
          </span>
        ))}
      </p>
    </div>
  );
}

/** Five-year baseline + incremental investment with the entered budget marker. */
export function InvestmentOutlook({ model }: { model: ReportPresentation }) {
  if (!model.hasCosts)
    return (
      <EmptyState
        title="No funded scenario yet"
        description="Create or activate a five-year funding scenario to compare investment with budget."
      />
    );
  const currency = model.currency;
  const data = model.annual.map((a) => ({
    label: String(a.year),
    segments: [
      { key: "baseline", value: Number(a.baseline) },
      { key: "incremental", value: Number(a.incremental) },
    ],
    marker: a.budget != null ? Number(a.budget) : null,
    note: a.incomplete ? "*" : "",
  }));
  const incomplete = model.annual.some((a) => a.incomplete);
  return (
    <div>
      <StackedColumns
        title={`Annual investment by year for ${model.title}, baseline and incremental, ${currency}`}
        data={data}
        format={(v) => compactMoney(v, currency)}
        series={[
          { key: "baseline", label: "Baseline", className: "fill-level-1" },
          {
            key: "incremental",
            label: "Incremental",
            className: "fill-primary",
          },
        ]}
        markerLabel={
          model.annual.some((a) => a.budget != null) ? "Budget" : undefined
        }
      />
      {incomplete ? (
        <p className="mt-1 text-meta text-muted-foreground">
          * Year has missing cost lines; totals are incomplete.
        </p>
      ) : null}
      <ValuesTable
        summary="Investment values"
        columns={["Year", "Baseline", "Incremental", "Total", "Budget"]}
        rows={model.annual.map((a) => [
          String(a.year),
          formatMoney(a.baseline, currency),
          formatMoney(a.incremental, currency),
          formatMoney(a.total, currency),
          a.budget != null ? formatMoney(a.budget, currency) : "Not entered",
        ])}
      />
    </div>
  );
}

/**
 * Authorized FTE plus proposed positions by start year. Proposed roles are
 * labelled as not approved; conditional and reconstructed role groups are
 * reported separately rather than counted as staff.
 */
export function StaffingOutlook({
  workforce,
  scopeKey,
  startYear,
}: {
  workforce: WorkforceData | null;
  scopeKey: string | null;
  startYear: number;
}) {
  if (!workforce || !workforce.positions.length)
    return (
      <EmptyState
        title="No positions recorded"
        description="Add authorized and proposed positions in Workforce to show staffing needs."
      />
    );
  const pillarId = scopeKey
    ? workforce.pillars.find((p) => p.key === scopeKey)?.id
    : null;
  const positions = workforce.positions.filter(
    (p) => p.state !== "retired" && (!scopeKey || p.pillarId === pillarId),
  );
  const sum = (list: typeof positions) => list.reduce((s, p) => s + p.fte, 0);
  const authorized = sum(positions.filter((p) => p.state === "authorized"));
  const proposed = positions.filter((p) => p.state === "proposed");
  const conditional = sum(positions.filter((p) => p.state === "conditional"));
  const reconstructed = sum(
    positions.filter((p) => p.state === "reconstructed"),
  );
  const undated = proposed.filter((p) => p.startYear == null);
  const years = [0, 1, 2, 3, 4].map((i) => startYear + i);
  const data = years.map((year) => ({
    label: String(year),
    segments: [
      { key: "authorized", value: authorized },
      {
        key: "proposed",
        value: sum(
          proposed.filter((p) => p.startYear != null && p.startYear <= year),
        ),
      },
    ],
  }));
  const fte = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  if (!authorized && !proposed.length)
    return (
      <EmptyState
        title="No authorized or proposed positions"
        description={`${fte(reconstructed)} reconstructed and ${fte(conditional)} conditional FTE are recorded; they are not counted as staff.`}
      />
    );
  return (
    <div>
      <StackedColumns
        title="Authorized FTE and cumulative proposed FTE by start year"
        data={data}
        format={fte}
        series={[
          { key: "authorized", label: "Authorized", className: "fill-level-3" },
          {
            key: "proposed",
            label: "Proposed — not approved",
            className: "fill-level-1",
          },
        ]}
      />
      <p className="mt-1 text-meta text-muted-foreground">
        {conditional ? `${fte(conditional)} conditional FTE not shown. ` : ""}
        {reconstructed
          ? `${fte(reconstructed)} reconstructed role-group FTE are planning reconstructions, not staff. `
          : ""}
        {undated.length
          ? `${undated.length} proposed position${undated.length === 1 ? " has" : "s have"} no start year.`
          : ""}
      </p>
      <ValuesTable
        summary="Staffing values"
        columns={[
          "Year",
          "Authorized FTE",
          "Proposed FTE (cumulative)",
          "Total",
        ]}
        rows={data.map((d) => [
          d.label,
          fte(d.segments[0].value),
          fte(d.segments[1].value),
          fte(d.segments[0].value + d.segments[1].value),
        ])}
      />
    </div>
  );
}

/** Observed average plus scenario year-end projections; honest when sparse. */
export function TrajectoryOutlook({ model }: { model: ReportPresentation }) {
  const current = model.summary.averageCurrent;
  const projected = model.trajectory.filter((t) => t.projected != null);
  if (current == null || !model.cohortCount)
    return (
      <EmptyState
        title="No trajectory yet"
        description="Assess capabilities to establish the observed starting point."
      />
    );
  if (!projected.length)
    return (
      <EmptyState
        title="Projection not available"
        description={`Observed average is ${current.toFixed(1)}. A funded scenario with initiative-to-capability mappings is needed to project year-end maturity.`}
      />
    );
  return (
    <div>
      <TrendLine
        title={`Observed average maturity ${current.toFixed(1)} and scenario year-end projections for ${model.cohortCount} assessed capabilities`}
        points={[
          { label: "Now", value: current },
          ...model.trajectory.map((t) => ({
            label: String(t.year),
            value: t.projected,
            projected: true,
          })),
        ]}
      />
      <p className="mt-1 text-meta text-muted-foreground">
        Solid point observed; dashed points are scenario projections across{" "}
        {model.cohortCount} assessed capabilities. Projections never change
        observations.
      </p>
    </div>
  );
}

export type Milestone = {
  date: string;
  label: string;
  detail: string;
  href: string;
};

export function MilestoneList({ items }: { items: Milestone[] }) {
  if (!items.length)
    return (
      <EmptyState
        title="No milestones in the next 180 days"
        description="Capability target dates and initiative end dates appear here as they approach."
      />
    );
  return (
    <ul className="divide-y divide-hairline">
      {items.map((m) => (
        <li key={`${m.href}-${m.date}`}>
          <Link
            href={m.href}
            className="-mx-2 grid grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-x-3 rounded-md px-2 py-2 transition-colors hover:bg-hover"
          >
            <span className="text-meta text-muted-foreground tabular">
              {readableDate(m.date)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-dense font-medium text-foreground">
                {m.label}
              </span>
              <span className="block truncate text-meta text-muted-foreground">
                {m.detail}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export type AlignmentRow = {
  id: string;
  name: string;
  covered: number;
  applicable: number;
  unknown: number;
  unmapped: number;
  href: string;
};

export function AlignmentTable({ rows }: { rows: AlignmentRow[] }) {
  return (
    <table className="w-full text-left text-dense">
      <thead>
        <tr className="border-b text-meta text-muted-foreground">
          <th className="py-2 font-medium">Framework</th>
          <th className="w-[40%] py-2 font-medium">
            Covered / applicable requirements
          </th>
          <th className="py-2 text-right font-medium">Unknown applicability</th>
          <th className="py-2 text-right font-medium">Unmapped applicable</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const percent = r.applicable
            ? Math.round((r.covered / r.applicable) * 100)
            : null;
          return (
            <tr key={r.id} className="border-b border-hairline">
              <th className="py-2 pr-4 font-medium">
                <Link
                  href={r.href}
                  className="inline-flex items-center gap-1 text-foreground hover:underline"
                >
                  {r.name}
                  <ArrowRight
                    aria-hidden="true"
                    className="size-3 text-subtle-foreground"
                  />
                </Link>
              </th>
              <td className="py-2 pr-4">
                <span className="flex items-center gap-3">
                  <span
                    role="meter"
                    aria-label={`${r.name} indicative coverage`}
                    aria-valuemin={0}
                    aria-valuemax={r.applicable}
                    aria-valuenow={r.covered}
                    className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
                  >
                    <span
                      className="absolute inset-y-0 left-0 rounded-full bg-primary"
                      style={{ width: `${percent ?? 0}%` }}
                    />
                  </span>
                  <span className="w-24 shrink-0 text-right tabular">
                    {r.covered} / {r.applicable}
                    <span className="text-muted-foreground">
                      {percent != null ? ` · ${percent}%` : ""}
                    </span>
                  </span>
                </span>
              </td>
              <td
                className={cn(
                  "py-2 text-right tabular",
                  r.unknown ? "text-caution" : "text-muted-foreground",
                )}
              >
                {r.unknown}
              </td>
              <td
                className={cn(
                  "py-2 text-right tabular",
                  r.unmapped ? "text-caution" : "text-muted-foreground",
                )}
              >
                {r.unmapped}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
