"use client";
import { Fragment, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RecordHistory } from "./record-history";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, type Tone } from "@/components/ui/badge";
import { Metric, MetricStrip, ProgressBar } from "@/components/ui/metric";
import { Section } from "@/components/ui/section";
import { InlineNotice } from "@/components/ui/states";
import {
  DataTable,
  EmptyRow,
  RowHeader,
  Td,
  Th,
  Tr,
} from "@/components/ui/table";
import {
  Count,
  FilterSelect,
  SearchField,
  Toolbar,
  ViewTabs,
} from "@/components/ui/toolbar";
import { MaturityBar } from "@/components/analytics/visuals";
import { humanize, stateTone } from "@/lib/presentation/labels";
import { cn } from "@/lib/utils";
import { RecordEditor, type FieldSpec } from "./record-editor";
import { useMethods } from "./method-provider";
import { useHistorical } from "./historical-provider";
import { useUrlFilters, useHydrated } from "@/components/use-url-filters";
import { useScope } from "@/components/use-scope";
import { withScope, withCycle } from "@/lib/pillars";
import { downloadCsv } from "@/lib/domain/csv";
import {
  alignmentSummary,
  requirementCoverage,
  requirementOwnerGroups,
  type AlignmentData,
  type RequirementView,
} from "@/lib/domain/alignment";
import { projectedLevel, type PlanningData } from "@/lib/domain/planning";
import type { CapabilityView } from "@/lib/domain/capabilities";
export type AlignmentTrend = {
  id: string;
  name: string;
  at: string;
  frameworkId: string;
  method: string;
  coverage: number | null;
  covered: number;
  applicable: number;
  unknown: number;
};
function coverageTone(status: string): Tone {
  return status === "Covered (indicative)"
    ? "positive"
    : status === "Partly covered"
      ? "caution"
      : status === "Gap"
        ? "critical"
        : "muted";
}
export function AlignmentWorkspace({
  initial,
  capabilities,
  planning,
  canEdit,
  trends,
}: {
  initial: AlignmentData;
  capabilities: CapabilityView[];
  planning: PlanningData | null;
  canEdit: boolean;
  trends: AlignmentTrend[];
}) {
  const [data, setData] = useState(initial);
  const [selected, setSelected] = useState<RequirementView | null>(null);
  const [status, setStatus] = useState("");
  const methods = useMethods();
  const historical = useHistorical();
  const router = useRouter();
  const scope = useScope();
  const { params, setFilters } = useUrlFilters();
  const hydrated = useHydrated();
  const framework =
    data.frameworks.find((f) => f.id === params.get("framework")) ??
    data.frameworks.find((f) => f.key === "nist-csf") ??
    data.frameworks[0];
  const view = params.get("view") ?? "requirements";
  const group = params.get("group") ?? "";
  const query = (params.get("search") ?? "").toLowerCase();
  const filter = params.get("status") ?? "";
  const date =
    params.get("asOf") ?? `${methods.values.planStartYear + 4}-12-31`;
  const frameworkRows = data.requirements.filter(
    (r) => r.frameworkId === framework?.id,
  );
  const parents = new Set(frameworkRows.map((r) => r.parentId).filter(Boolean));
  const requirementsById = new Map(frameworkRows.map((r) => [r.id, r]));
  function sectionFor(requirement: RequirementView) {
    const seen = new Set<string>();
    let section = requirement;
    while (section.parentId && !seen.has(section.id)) {
      seen.add(section.id);
      const parent = requirementsById.get(section.parentId);
      if (!parent) break;
      section = parent;
    }
    return section;
  }
  function under(r: RequirementView, id: string) {
    const seen = new Set<string>();
    let current: RequirementView | undefined = r;
    while (current) {
      if (current.id === id) return true;
      if (seen.has(current.id)) break;
      seen.add(current.id);
      current = frameworkRows.find((p) => p.id === current?.parentId);
    }
    return false;
  }
  const scopedCaps = scope
    ? capabilities.filter((c) => c.pillarKeys.includes(scope.id))
    : capabilities;
  const rows = frameworkRows.filter(
    (r) =>
      (!group || under(r, group)) &&
      (!query ||
        `${r.identifier} ${r.title} ${r.description}`
          .toLowerCase()
          .includes(query)) &&
      (!scope ||
        r.values.capabilityIds.some((id) =>
          scopedCaps.some((c) => c.id === id),
        )) &&
      (!filter ||
        requirementCoverage(r, capabilities, methods.values.coverageThreshold)
          .status === filter),
  );
  const selectedData = {
    ...data,
    requirements: scope
      ? data.requirements.filter((r) =>
          r.values.capabilityIds.some((id) =>
            scopedCaps.some((c) => c.id === id),
          ),
        )
      : data.requirements,
  };
  const summary = alignmentSummary(
    selectedData,
    capabilities,
    methods,
    framework?.id ?? "",
    data.requirements,
  );
  const projected = capabilities.map((c) => ({
    ...c,
    currentLevel: projectedLevel(
      c.currentLevel,
      planning?.rows ?? [],
      c.id,
      date,
      methods.values,
    ),
  }));
  const projection = alignmentSummary(
    selectedData,
    projected,
    methods,
    framework?.id ?? "",
    data.requirements,
  );
  const fields: FieldSpec[] = [
    {
      key: "applicability",
      label: "Organization applicability",
      type: "select",
      required: true,
      options: ["unknown", "applicable", "not-applicable"].map((id) => ({
        id,
        label: id,
      })),
    },
    {
      key: "implementation",
      label: "Observed implementation state",
      type: "select",
      required: true,
      options: [
        "unassessed",
        "not-started",
        "planned",
        "in-progress",
        "implemented",
      ].map((id) => ({ id, label: id })),
    },
    {
      key: "currentLevel",
      label: "Requirement-specific current maturity",
      type: "select",
      numeric: true,
      placeholder: "Not assessed",
      options: methods.values.levels.map((level) => ({
        id: String(level.level),
        label: `${level.level} · ${level.name}`,
      })),
    },
    {
      key: "targetLevel",
      label: "Requirement-specific target maturity",
      type: "select",
      numeric: true,
      placeholder: "Not set",
      options: methods.values.levels.map((level) => ({
        id: String(level.level),
        label: `${level.level} · ${level.name}`,
      })),
    },
    {
      key: "ownerGroup",
      label: "Requirement owner",
      type: "select",
      options: requirementOwnerGroups.map((group) => ({
        id: group,
        label: group,
      })),
    },
    {
      key: "applicableDeadline",
      label: "Applicable organizational deadline",
      type: "date",
    },
    {
      key: "notes",
      label: "Observations and assessment notes",
      type: "textarea",
    },
    {
      key: "capabilityIds",
      label: "Shared mapped capabilities",
      type: "multi",
      options: capabilities.map((c) => ({
        id: c.id,
        label: `${c.code} · ${c.name}`,
      })),
    },
    {
      key: "mappingRationale",
      label: "Mapping rationale and provenance",
      type: "textarea",
    },
    {
      key: "reviewed",
      label:
        "Organization reviewed these mappings (not compliance verification)",
      type: "checkbox",
    },
  ];
  const link = (href: string) =>
    withCycle(withScope(href, scope), historical?.cycleId ?? null);
  async function saved() {
    setSelected(null);
    setStatus(
      "Saved requirement assessment and mappings. Shared capability maturity is unchanged.",
    );
    try {
      const r = await fetch("/api/alignment", { cache: "no-store" });
      const p = await r.json();
      if (!r.ok) throw new Error();
      setData(p.data);
      router.refresh();
    } catch {
      setStatus("Saved. Reload to refresh the workspace.");
    }
  }
  function exportRows() {
    downloadCsv(`alignment-${framework?.key ?? "framework"}.csv`, [
      [
        "Framework",
        "Version",
        "Identifier",
        "Title",
        "Applicability",
        "Implementation",
        "Requirement current",
        "Requirement target",
        "Mapped minimum",
        "Mapped mean",
        "Indicative coverage",
        "Capability IDs",
        "Mapping reviewed",
        "Deadline",
        "Notes",
        "Source",
        "Scope",
        "Method version",
        "Requirement owner",
        "Individual owner",
      ],
      ...rows.map((r) => {
        const m = requirementCoverage(
          r,
          capabilities,
          methods.values.coverageThreshold,
        );
        return [
          framework?.name,
          framework?.version,
          r.identifier,
          r.title,
          r.values.applicability,
          r.values.implementation,
          r.values.currentLevel,
          r.values.targetLevel,
          m.min,
          m.mean,
          m.status,
          r.values.capabilityIds.join(";"),
          r.values.reviewed,
          r.values.applicableDeadline,
          r.values.notes,
          r.sourceUrl,
          scope?.name ?? "Enterprise",
          methods.id,
          r.values.ownerGroup ?? "",
          data.people.find((p) => p.id === r.values.ownerId)?.label ?? "",
        ];
      }),
    ]);
  }
  const coverageOf = (r: RequirementView, caps = capabilities) =>
    requirementCoverage(r, caps, methods.values.coverageThreshold);
  const pct = (v: number | null) =>
    v === null ? "Unknown" : `${v.toFixed(0)}%`;
  const frameworkTrends = trends.filter((t) => t.frameworkId === framework?.id);
  const statusOptions = [
    "Unknown applicability",
    "Not applicable",
    "Unmapped",
    "Incomplete",
    "Covered (indicative)",
    "Partly covered",
    "Gap",
  ];
  return (
    <fieldset
      disabled={!hydrated}
      className="min-w-0 space-y-6"
      aria-label="Framework alignment workspace"
    >
      <header className="framework-heading flex items-end justify-between gap-6">
        <div className="min-w-0">
          <h2 className="text-section">
            {framework?.name}{" "}
            <span className="ml-1.5 text-dense font-normal text-muted-foreground">
              Version {framework?.version}
            </span>
          </h2>
          <p className="mt-0.5 text-dense text-muted-foreground">
            {frameworkRows.length} reference items · {rows.length} match the
            current filters
            {framework?.sourceUrl ? (
              <>
                {" · "}
                <a
                  className="text-primary hover:underline"
                  href={framework.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open official framework
                </a>
              </>
            ) : null}
          </p>
        </div>
        <div className="print-hidden flex shrink-0 items-center gap-2">
          <FilterSelect
            label="Framework"
            value={framework?.id ?? ""}
            onChange={(v) =>
              setFilters({ framework: v, group: "", status: "" })
            }
            className="[&_select]:max-w-80 [&_select]:min-w-64 [&_select]:border-input [&_select]:bg-card"
          >
            {data.frameworks.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} {f.version}
              </option>
            ))}
          </FilterSelect>
        </div>
      </header>

      <MetricStrip columns={6}>
        <Metric
          label="Applicable leaf requirements"
          value={summary.applicable}
        />
        <Metric
          label="Indicative coverage"
          value={pct(summary.coverage)}
          detail={`Threshold ${methods.values.coverageThreshold}`}
        >
          {summary.coverage !== null && (
            <ProgressBar
              value={summary.coverage}
              max={100}
              label="Indicative coverage"
            />
          )}
        </Metric>
        <Metric label="Unknown applicability" value={summary.unknown} />
        <Metric label="Not applicable" value={summary.notApplicable} />
        <Metric label="Unmapped applicable" value={summary.unmapped} />
        <Metric
          label="Implementation observed"
          value={summary.implemented}
          unit={`/ ${summary.applicable}`}
        />
      </MetricStrip>

      <InlineNotice>
        Maturity-based coverage and implementation observations support
        planning. They do not establish verified regulatory compliance.
        Requirement scores and shared capability scores are separate.{" "}
        <span className="text-subtle-foreground">
          Coverage denominator: applicable leaf requirements; unknown
          applicability is reported separately. Unmapped/unassessed applicable
          requirements remain uncovered. Method {methods.id}
          {methods.provisional ? " · provisional" : ""}. Draft mappings do not
          contribute.{" "}
          {scope
            ? "Pillar scope includes requirements mapped to this pillar; unmapped requirements are visible in Enterprise scope."
            : "Enterprise scope includes all reference requirements."}
        </span>
      </InlineNotice>

      <div className="space-y-3">
        <Toolbar
          actions={
            <>
              <Button variant="outline" size="sm" onClick={exportRows}>
                <Download aria-hidden="true" />
                Export CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer aria-hidden="true" />
                Print
              </Button>
            </>
          }
        >
          <ViewTabs
            label="Alignment view"
            value={
              ["analysis", "trends", "projections"].includes(view)
                ? view
                : "requirements"
            }
            options={[
              { value: "requirements", label: "Requirements" },
              { value: "analysis", label: "Analysis" },
              { value: "trends", label: "Trends" },
              { value: "projections", label: "Projections" },
            ]}
            onChange={(v) => setFilters({ view: v })}
          />
        </Toolbar>
        <Toolbar>
          <SearchField
            label="Search"
            value={params.get("search") ?? ""}
            onChange={(v) => setFilters({ search: v })}
            placeholder="Search requirements"
          />
          <FilterSelect
            label="Hierarchy"
            value={group}
            onChange={(v) => setFilters({ group: v })}
          >
            <option value="">All functions/categories</option>
            {frameworkRows
              .filter((r) => parents.has(r.id))
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.identifier} · {r.title}
                </option>
              ))}
          </FilterSelect>
          <FilterSelect
            label="Coverage status"
            value={filter}
            onChange={(v) => setFilters({ status: v })}
          >
            <option value="">All coverage states</option>
            {statusOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </FilterSelect>
          {(params.get("search") || group || filter) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFilters({ search: "", group: "", status: "" })}
            >
              Clear filters
            </Button>
          )}
          <Count>
            {rows.length} of {frameworkRows.length}
          </Count>
          <p role="status" className="text-dense text-positive">
            {status}
          </p>
        </Toolbar>
      </div>
      <p className="print-only text-xs">
        {framework?.name} {framework?.version} · {scope?.name ?? "Enterprise"} ·
        method {methods.id}
      </p>

      {view === "trends" ? (
        <Section
          title="Captured-cycle alignment trends"
          description="Latest 30 captured cycles. Each uses its captured applicability, mappings, capability observations and threshold; method changes are disclosed, never interpolated."
        >
          <DataTable caption="Captured-cycle alignment trends">
            <thead>
              <tr>
                <Th>Cycle</Th>
                <Th>Captured</Th>
                <Th>Method</Th>
                <Th align="right">Covered / applicable</Th>
                <Th className="w-64">Coverage</Th>
                <Th align="right">Unknown applicability</Th>
              </tr>
            </thead>
            <tbody>
              {frameworkTrends.map((t) => (
                <Tr key={t.id}>
                  <RowHeader>
                    <Link
                      className="font-medium hover:underline"
                      href={withScope(
                        `/compliance?cycle=${t.id}&framework=${framework?.id}&view=analysis`,
                        scope,
                      )}
                    >
                      {t.name}
                    </Link>
                  </RowHeader>
                  <Td className="whitespace-nowrap">{t.at.slice(0, 10)}</Td>
                  <Td className="text-muted-foreground">{t.method}</Td>
                  <Td align="right">
                    {t.covered} / {t.applicable}
                  </Td>
                  <Td>
                    <div className="flex items-center gap-3">
                      <ProgressBar
                        value={t.coverage ?? 0}
                        max={100}
                        label={`${t.name} coverage`}
                        className="flex-1"
                      />
                      <span className="w-12 text-right font-medium">
                        {pct(t.coverage)}
                      </span>
                    </div>
                  </Td>
                  <Td align="right">{t.unknown}</Td>
                </Tr>
              ))}
              {!frameworkTrends.length && (
                <EmptyRow
                  colSpan={6}
                  title="No framework assessments captured yet"
                  description="Legacy capability-only cycles cannot supply framework trends. Capture a cycle to start the trend."
                />
              )}
            </tbody>
          </DataTable>
        </Section>
      ) : view === "projections" ? (
        <Section
          title="Indicative future-state alignment"
          description="Initiatives eligible under the captured method version and finishing by this date contribute their strongest capability-specific uplift, capped by the configured limit, up to level 5. Unknown scores stay unknown. Requirement-specific current scores and implementation observations are never changed by projections."
        >
          <div className="mb-4 flex items-end gap-8">
            <label className="block text-meta text-muted-foreground">
              Projection as of
              <input
                type="date"
                className="form-input mt-1 block w-44"
                value={date}
                onChange={(e) => setFilters({ asOf: e.target.value })}
              />
            </label>
            <MetricStrip columns={2} className="w-[420px]">
              <Metric
                label="Actual indicative coverage"
                value={pct(summary.coverage)}
              />
              <Metric
                label={`Projected · ${date}`}
                value={pct(projection.coverage)}
              />
            </MetricStrip>
          </div>
          <DataTable caption="Projected requirement coverage">
            <thead>
              <tr>
                <Th>Requirement</Th>
                <Th align="right">Actual mapped minimum</Th>
                <Th align="right">Projected mapped minimum</Th>
                <Th>Actual coverage</Th>
                <Th>Projected coverage</Th>
              </tr>
            </thead>
            <tbody>
              {rows
                .filter((r) => !parents.has(r.id))
                .map((r) => {
                  const actual = coverageOf(r);
                  const future = coverageOf(r, projected);
                  return (
                    <Tr key={r.id}>
                      <RowHeader>
                        <span className="font-mono text-meta font-medium">
                          {r.identifier}
                        </span>
                        <span className="ml-2 text-muted-foreground">
                          {r.title}
                        </span>
                      </RowHeader>
                      <Td align="right">{actual.min ?? "Unknown"}</Td>
                      <Td align="right" className="font-medium">
                        {future.min ?? "Unknown"}
                      </Td>
                      <Td>
                        <Badge tone={coverageTone(actual.status)}>
                          {actual.status}
                        </Badge>
                      </Td>
                      <Td>
                        <Badge tone={coverageTone(future.status)}>
                          {future.status}
                        </Badge>
                      </Td>
                    </Tr>
                  );
                })}
            </tbody>
          </DataTable>
        </Section>
      ) : view === "analysis" ? (
        <div className="space-y-8">
          <Section
            title="Function/category maturity and coverage heatmap"
            description="Unique reviewed capability mappings per group. Current and target means use shared capability assessments."
          >
            <DataTable caption="Function and category maturity and coverage">
              <thead>
                <tr>
                  <Th>Group</Th>
                  <Th align="right">Mapped capabilities</Th>
                  <Th className="w-56">Current → target mean</Th>
                  <Th align="right">Current</Th>
                  <Th align="right">Target</Th>
                  <Th className="w-56">Covered leaves</Th>
                </tr>
              </thead>
              <tbody>
                {frameworkRows
                  .filter((r) => parents.has(r.id))
                  .map((g) => {
                    const descendants = frameworkRows.filter((r) =>
                      under(r, g.id),
                    );
                    const ids = new Set(
                      descendants
                        .filter(
                          (r) =>
                            r.values.applicability === "applicable" &&
                            r.values.reviewed,
                        )
                        .flatMap((r) => r.values.capabilityIds),
                    );
                    const unique = scopedCaps.filter(
                      (c) => ids.has(c.id) && c.applicable,
                    );
                    const current = unique.filter(
                      (c) => c.currentLevel !== null,
                    );
                    const target = unique.filter((c) => c.targetLevel !== null);
                    const currentMean = current.length
                      ? current.reduce((s, c) => s + c.currentLevel!, 0) /
                        current.length
                      : null;
                    const targetMean = target.length
                      ? target.reduce((s, c) => s + c.targetLevel!, 0) /
                        target.length
                      : null;
                    const leaves = descendants.filter(
                      (r) =>
                        !parents.has(r.id) &&
                        r.values.applicability === "applicable",
                    );
                    const covered = leaves.filter(
                      (r) => coverageOf(r).status === "Covered (indicative)",
                    ).length;
                    return (
                      <Tr key={g.id}>
                        <RowHeader>
                          <button
                            type="button"
                            className="text-left hover:text-primary hover:underline"
                            onClick={() =>
                              setFilters({ group: g.id, view: "requirements" })
                            }
                          >
                            <span className="font-mono text-meta font-medium text-muted-foreground">
                              {g.identifier}
                            </span>{" "}
                            · {g.title}
                          </button>
                        </RowHeader>
                        <Td align="right">{unique.length}</Td>
                        <Td className="align-middle">
                          <MaturityBar
                            current={
                              currentMean === null
                                ? null
                                : Math.round(currentMean * 10) / 10
                            }
                            target={
                              targetMean === null
                                ? null
                                : Math.round(targetMean * 10) / 10
                            }
                            size="sm"
                          />
                        </Td>
                        <Td align="right">
                          {currentMean?.toFixed(1) ?? "Unknown"}
                        </Td>
                        <Td align="right">
                          {targetMean?.toFixed(1) ?? "Unknown"}
                        </Td>
                        <Td>
                          <div className="flex items-center gap-3">
                            <ProgressBar
                              value={covered}
                              max={leaves.length}
                              tone="positive"
                              label={`${g.identifier} covered leaves`}
                              className="flex-1"
                            />
                            <span className="w-14 text-right tabular">
                              {covered} / {leaves.length}
                            </span>
                          </div>
                        </Td>
                      </Tr>
                    );
                  })}
              </tbody>
            </DataTable>
          </Section>
          <Section
            title="Requirement coverage map"
            description="Each tile is a leaf requirement in the current filter. Select one to review its assessment and mappings."
            actions={
              <span className="flex items-center gap-3 text-meta text-muted-foreground">
                {(
                  [
                    ["Covered", "bg-positive"],
                    ["Partly", "bg-caution"],
                    ["Gap", "bg-critical"],
                    ["Unknown / other", "bg-neutral"],
                  ] as const
                ).map(([l, c]) => (
                  <span key={l} className="flex items-center gap-1.5">
                    <span className={cn("size-2 rounded-full", c)} />
                    {l}
                  </span>
                ))}
              </span>
            }
          >
            <div className="grid grid-cols-6 gap-1.5 min-[1600px]:grid-cols-8">
              {rows
                .filter((r) => !parents.has(r.id))
                .map((r) => {
                  const m = coverageOf(r);
                  const tone = coverageTone(m.status);
                  return (
                    <button
                      type="button"
                      key={r.id}
                      title={`${r.identifier} · ${r.title}`}
                      className={cn(
                        "rounded-md border px-2.5 py-2 text-left transition-colors hover:border-primary/50",
                        tone === "positive" &&
                          "border-positive/30 bg-positive-subtle",
                        tone === "caution" &&
                          "border-caution/30 bg-caution-subtle",
                        tone === "critical" &&
                          "border-critical/30 bg-critical-subtle",
                        (tone === "muted" || tone === "neutral") &&
                          "border-hairline bg-muted/50",
                      )}
                      onClick={() => setSelected(r)}
                    >
                      <span className="block font-mono text-meta font-medium">
                        {r.identifier}
                      </span>
                      <span className="block truncate text-meta text-muted-foreground">
                        {m.status} · min {m.min ?? "?"}
                      </span>
                    </button>
                  );
                })}
            </div>
          </Section>
        </div>
      ) : (
        <DataTable
          caption={`${framework?.name ?? "Framework"} requirements`}
          tableClassName="framework-requirements table-fixed [overflow-wrap:anywhere]"
        >
          <colgroup>
            <col style={{ width: "44%" }} />
            <col style={{ width: "18%" }} />
            <col style={{ width: "18%" }} />
            <col style={{ width: "20%" }} />
          </colgroup>
          <thead>
            <tr>
              <Th>Requirement and official reference</Th>
              <Th className="whitespace-normal">Organization observations</Th>
              <Th className="whitespace-normal">Shared capability alignment</Th>
              <Th className="whitespace-normal">
                Resources and initiative traces
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, index) => {
              const section = sectionFor(r);
              const startsSection =
                index === 0 || sectionFor(rows[index - 1]).id !== section.id;
              const m = coverageOf(r);
              const traces =
                planning?.rows.filter((p) =>
                  (p.values.requirementIds as string[]).includes(r.id),
                ) ?? [];
              return (
                <Fragment key={r.id}>
                  {startsSection && (
                    <tr className="framework-section-row">
                      <th
                        colSpan={4}
                        className="border-b bg-muted/60 px-4 py-2 text-left"
                      >
                        <p className="text-meta font-medium text-muted-foreground">
                          {framework?.key === "cjis"
                            ? "Policy section"
                            : "Framework function"}{" "}
                          · {section.identifier}
                        </p>
                        <h3 className="text-dense font-semibold">
                          {section.title}
                        </h3>
                      </th>
                    </tr>
                  )}
                  <Tr>
                    <Td>
                      <button
                        type="button"
                        className="text-left font-medium text-foreground hover:text-primary hover:underline"
                        onClick={() => setSelected(r)}
                      >
                        {r.identifier} · {r.title}
                      </button>
                      <p
                        className={
                          framework?.key === "cjis"
                            ? "requirement-policy-text my-2 text-dense leading-relaxed whitespace-pre-wrap"
                            : "mt-1 line-clamp-3 text-meta whitespace-pre-wrap text-muted-foreground"
                        }
                      >
                        {r.description}
                      </p>
                      {r.sourceUrl && (
                        <a
                          className="text-meta text-primary hover:underline"
                          href={r.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Official source
                          {r.sourcePage ? ` · PDF page ${r.sourcePage}` : ""}
                        </a>
                      )}
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        <Badge
                          tone={
                            r.values.applicability === "applicable"
                              ? "neutral"
                              : "muted"
                          }
                        >
                          {humanize(r.values.applicability)}
                        </Badge>
                        <Badge tone={stateTone(r.values.implementation)}>
                          {humanize(r.values.implementation)}
                        </Badge>
                      </div>
                      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-2 text-meta">
                        <dt className="text-muted-foreground">Maturity</dt>
                        <dd className="tabular">
                          {r.values.currentLevel ?? "Unknown"} →{" "}
                          {r.values.targetLevel ?? "Unknown"}
                        </dd>
                        <dt className="text-muted-foreground">Deadline</dt>
                        <dd className="tabular">
                          {r.values.applicableDeadline ??
                            r.sourceDeadline ??
                            "Not recorded"}
                        </dd>
                        <dt className="text-muted-foreground">Owner</dt>
                        <dd>
                          {r.values.ownerGroup ??
                            data.people.find((p) => p.id === r.values.ownerId)
                              ?.label ??
                            "Unassigned owner"}
                        </dd>
                      </dl>
                    </Td>
                    <Td>
                      <Badge tone={coverageTone(m.status)}>{m.status}</Badge>
                      <p className="mt-1 text-meta text-muted-foreground tabular">
                        min {m.min ?? "Unknown"} · mean{" "}
                        {m.mean?.toFixed(1) ?? "Unknown"}
                      </p>
                      <p className="text-meta text-muted-foreground">
                        {r.values.reviewed
                          ? "Organization-reviewed mappings"
                          : "Draft/unreviewed mappings"}
                      </p>
                      <ul className="mt-1 space-y-0.5">
                        {r.values.capabilityIds.map((id) => {
                          const c = capabilities.find((c) => c.id === id);
                          return (
                            <li key={id} className="truncate text-meta">
                              <Link
                                className="hover:underline"
                                href={link(`/capabilities?topic=${id}`)}
                                title={c?.name}
                              >
                                <span className="font-mono text-muted-foreground">
                                  {c?.code}
                                </span>{" "}
                                {c?.name}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </Td>
                    <Td className="text-meta">
                      <Link
                        href={link(`/workforce/planning?requirement=${r.id}`)}
                        className="mb-1.5 block text-primary hover:underline"
                      >
                        Workload / workforce drivers
                      </Link>
                      {traces.length ? (
                        <ul className="space-y-0.5">
                          {traces.map((t) => (
                            <li key={t.id}>
                              <Link
                                className="hover:underline"
                                href={link(
                                  `${t.kind === "initiative" ? "/roadmap" : t.kind === "technology" ? "/technology" : "/capabilities/planning"}?view=${t.kind}&search=${encodeURIComponent(String(t.values.title))}`,
                                )}
                              >
                                {String(t.values.title)}{" "}
                                <span className="text-muted-foreground">
                                  · {t.kind}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-subtle-foreground">
                          No linked resource/initiative recorded
                        </span>
                      )}
                    </Td>
                  </Tr>
                </Fragment>
              );
            })}
            {!rows.length && (
              <EmptyRow
                colSpan={4}
                title="No matching requirements"
                description="Clear filters or select Enterprise to inspect unmapped requirements."
              />
            )}
          </tbody>
        </DataTable>
      )}
      {selected && (
        <RecordEditor
          key={selected.id}
          draft={{
            kind: "assessment",
            id: selected.id,
            revision: selected.revision,
            values: {
              ...selected.values,
              ownerGroup: selected.values.ownerGroup ?? null,
            },
          }}
          fields={fields}
          title={`${selected.identifier} · Requirement assessment and mapping`}
          endpoint="/api/alignment"
          readOnly={!canEdit}
          onClose={() => setSelected(null)}
          onSaved={() => void saved()}
        >
          {selected.values.ownerId && (
            <p className="rounded-md border p-3 text-dense">
              Existing individual assignment:{" "}
              {data.people.find((p) => p.id === selected.values.ownerId)
                ?.label ?? "Previously assigned person"}
              . The team owner is maintained separately.
            </p>
          )}
          <details
            open={framework?.key === "cjis"}
            className="rounded-md border p-3 text-dense"
          >
            <summary className="cursor-pointer font-medium">
              Official requirement text and provenance
            </summary>
            <p className="mt-2 whitespace-pre-wrap">{selected.description}</p>
            <p className="mt-2 text-meta text-muted-foreground">
              Reference source is immutable; organizational applicability,
              observations and mappings are maintained separately.
            </p>
            {selected.sourceUrl && (
              <a
                className="text-primary hover:underline"
                href={selected.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                Open official source
              </a>
            )}
          </details>
          <RecordHistory
            entityType="RequirementAssessment"
            id={selected.id}
            endpoint={`/api/alignment/${selected.id}/history`}
          />
        </RecordEditor>
      )}
    </fieldset>
  );
}
