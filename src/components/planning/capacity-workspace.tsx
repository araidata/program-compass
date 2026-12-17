"use client";
import { InitiativeLink } from "@/components/planning/initiative-link";

import { capturedCapacityResult } from "@/lib/domain/captured-capacity";
import { resourceInScope, capacityDataInScope } from "@/lib/domain/context";
import { CompensationToggle } from "@/components/compensation-visibility";
import { useState } from "react";
import { SkillsMatrix } from "./skills-matrix";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActions } from "@/components/ui/row-actions";
import { Badge } from "@/components/ui/badge";
import { Metric, MetricStrip } from "@/components/ui/metric";
import { Section } from "@/components/ui/section";
import { InlineNotice } from "@/components/ui/states";
import { DataTable, EmptyRow, Td, Th, Tr } from "@/components/ui/table";
import {
  FilterSelect,
  SearchField,
  Toolbar,
  ViewTabs,
} from "@/components/ui/toolbar";
import { positionStatusMeta, statusLabel } from "@/lib/domain/position-status";
import { humanize } from "@/lib/presentation/labels";
import { cn } from "@/lib/utils";
import { RecordEditor, editorTitle, type RecordDraft } from "./record-editor";
import { RecordHistory } from "./record-history";
import { capacityFields, newCapacityDraft } from "./capacity-fields";
import { useHistorical } from "./historical-provider";
import { useMethods } from "./method-provider";
import { useScope } from "@/components/use-scope";
import { useUrlFilters, useHydrated } from "@/components/use-url-filters";
import { withScope, withCycle } from "@/lib/pillars";
import { downloadCsv } from "@/lib/domain/csv";
import {
  activityDemand,
  capacityReport,
  constraintStatus,
  type CapacityData,
  type CapacityKind,
  type Activity,
  type Constraint,
} from "@/lib/domain/capacity";
import type { WorkforceData } from "@/lib/domain/workforce";
import type { PlanningData } from "@/lib/domain/planning";
const models = {
  activity: "workActivity",
  assignment: "capacityAssignment",
  skill: "skillObservation",
  constraint: "workforceConstraint",
};
const display = (v: number | null, decimals = 2) =>
  v === null
    ? "Incomplete"
    : v.toLocaleString("en-US", { maximumFractionDigits: decimals });
export function CapacityWorkspace({
  initial,
  workforce,
  planning,
  canEdit,
}: {
  initial: CapacityData;
  workforce: WorkforceData;
  planning: PlanningData;
  canEdit: boolean;
}) {
  const [showCompensation, setShowCompensation] = useState(false);
  const [data, setData] = useState(initial);
  const [previousInitial, setPreviousInitial] = useState(initial);
  if (initial !== previousInitial) {
    setPreviousInitial(initial);
    setData(initial);
  }
  const [draft, setDraft] = useState<RecordDraft | null>(null);
  const [status, setStatus] = useState("");
  const router = useRouter();
  const historical = useHistorical();
  const methods = useMethods();
  const scope = useScope();
  const hydrated = useHydrated();
  const { params, setFilters } = useUrlFilters();
  const view = params.get("view") ?? "workload";
  const query = (params.get("search") ?? "").toLowerCase();
  const year = Number(params.get("year") ?? methods.values.planStartYear);
  const safeYear =
    Number.isInteger(year) && year >= 2000 && year <= 2200
      ? year
      : methods.values.planStartYear;
  const asOf = params.get("asOf") ?? `${safeYear}-12-31`;
  const responsibilities = planning.rows.filter(
    (r) => r.kind === "responsibility",
  );
  const scopeKey = scope?.id ?? null;
  const scopeData = capacityDataInScope(
    data,
    planning,
    scopeKey,
    responsibilities,
  );
  const assigned = new Set(
    scopeData.rows
      .filter((r) => r.kind === "assignment")
      .map((r) => r.values.responsibilityId),
  );
  const scopedResponsibilities = responsibilities.filter(
    (r) =>
      resourceInScope(r.values.functionId, planning, scopeKey) ||
      assigned.has(r.id),
  );
  const selectedResponsibility = params.get("responsibility") ?? "";
  // Resource and skill scope follows authoritative position identities.
  const scopedPositionIds = new Set(
    workforce.positions
      .filter(
        (p) =>
          !scope ||
          workforce.pillars.some(
            (k) => k.id === p.pillarId && k.key === scope.id,
          ),
      )
      .map((p) => p.id),
  );
  const scopedData = selectedResponsibility
    ? {
        ...scopeData,
        rows: scopeData.rows.filter(
          (r) =>
            r.kind === "skill" ||
            r.values.responsibilityId === selectedResponsibility,
        ),
      }
    : scopeData;
  const frozen = historical
    ? capturedCapacityResult(
        historical.dataset ?? null,
        safeYear,
        scopeKey,
        "workspace",
        selectedResponsibility || null,
      )
    : null;
  const report = historical
    ? (frozen?.report ?? null)
    : capacityReport(scopedData, workforce, safeYear);
  const kinds: Record<string, CapacityKind> = {
    workload: "activity",
    assignments: "assignment",
    skills: "skill",
    coverage: "constraint",
  };
  const kind = kinds[view];
  const rows = scopedData.rows.filter(
    (r) =>
      (!kind || r.kind === kind) &&
      (r.kind !== "activity" || r.values.year === safeYear) &&
      `${r.values.title} ${r.values.source}`.toLowerCase().includes(query),
  );
  const label = (id: unknown) =>
    responsibilities.find((r) => r.id === id)?.values.title ??
    workforce.positions.find((r) => r.id === id)?.title ??
    workforce.positions.find((r) => r.id === id)?.title ??
    data.nice.find((r) => r.id === id)?.title ??
    String(id ?? "Unknown");
  const href = (path: string) =>
    withCycle(withScope(path, scope), historical?.cycleId ?? null);
  async function saved(message = "Saved workforce planning record.") {
    setDraft(null);
    setStatus(message);
    try {
      const r = await fetch("/api/capacity", { cache: "no-store" });
      if (!r.ok) throw new Error();
      setData((await r.json()).data);
      router.refresh();
    } catch {
      setStatus(`${message} Reload to refresh the workspace.`);
    }
  }
  function exportRows() {
    downloadCsv(`workforce-${view}-${safeYear}.csv`, [
      [
        "Method",
        methods.id,
        "Year",
        safeYear,
        "Scope",
        scope?.id ?? "Enterprise",
      ],
      ["Kind", "Identity", "Title", "Source", "Values / units"],
      ...rows.map((r) => [
        r.kind,
        r.id,
        r.values.title,
        r.values.source,
        JSON.stringify(r.values),
      ]),
    ]);
  }
  function positionTree(
    managerId: string | null,
    seen = new Set<string>(),
  ): React.ReactNode {
    return (
      <ol className="ml-3 space-y-1.5 border-l border-hairline pl-4">
        {workforce.positions
          .filter(
            (p) =>
              (p.managerPositionId === managerId ||
                (managerId === null &&
                  scope &&
                  p.managerPositionId &&
                  !scopedPositionIds.has(p.managerPositionId))) &&
              (!scope || scopedPositionIds.has(p.id)),
          )
          .map((p) => (
            <li key={p.id}>
              <p>
                <Link
                  className="font-medium text-primary hover:underline"
                  href={href(`/workforce?view=ownership&position=${p.id}`)}
                >
                  {p.title}
                </Link>{" "}
                <span className="text-muted-foreground">
                  · {p.title}
                  {p.status !== "filled" ? " · " + p.status : ""}
                </span>
              </p>
              {!seen.has(p.id) && positionTree(p.id, new Set([...seen, p.id]))}
            </li>
          ))}
      </ol>
    );
  }
  const nothingEntered =
    !report ||
    (!report.activities.length &&
      !report.capacity.some((entry) => entry.fraction > 0));
  const metric = (v: number | null) => (nothingEntered ? "—" : display(v));
  const viewLabels: Record<string, string> = {
    workload: "Workload",
    assignments: "Assignments",
    coverage: "Coverage",
    skills: "Skills",
    chart: "Chart",
    nice: "NICE framework",
    justifications: "Justifications",
  };
  const demandMax = Math.max(
    report?.knownHours ?? 0,
    report?.knownCapacity ?? 0,
  );
  return (
    <fieldset disabled={!hydrated} className="min-w-0 space-y-6">
      {report ? (
        <>
          <MetricStrip columns={6}>
            <Metric
              label="Known demand hours"
              value={metric(report.knownHours)}
            />
            <Metric
              label="Known productive hours"
              value={metric(report.knownCapacity)}
            />
            <Metric
              label="Required workload FTE"
              value={metric(report.requiredFte)}
            />
            <Metric
              label="Actual allocated FTE-years"
              value={metric(report.availableFte)}
            />
            <Metric label="Paid hours" value={metric(report.paidHours)} />
            <Metric
              label="Demand shortfall hours"
              value={metric(report.shortfall)}
            />
          </MetricStrip>

          {!nothingEntered && demandMax > 0 && (
            <div
              className="grid max-w-3xl grid-cols-[150px_1fr_110px] items-center gap-x-4 gap-y-2 text-dense"
              role="img"
              aria-label={`Known demand ${display(report.knownHours)} hours versus known productive capacity ${display(report.knownCapacity)} hours`}
            >
              {(
                [
                  ["Known demand", report.knownHours, "bg-caution"],
                  ["Productive capacity", report.knownCapacity, "bg-primary"],
                ] as const
              ).map(([label, value, color]) => (
                <div key={label} className="contents">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-track">
                    <span
                      className={cn("block h-full rounded-full", color)}
                      style={{
                        width: `${demandMax ? ((value ?? 0) / demandMax) * 100 : 0}%`,
                      }}
                    />
                  </span>
                  <span className="text-right tabular">{display(value)} h</span>
                </div>
              ))}
            </div>
          )}

          {(report.missingDemand.length > 0 ||
            report.missingCapacity.length > 0) && (
            <InlineNotice tone="caution">
              Incomplete inputs: {report.missingDemand.length} activities and{" "}
              {report.missingCapacity.length} actual capacity assignments. Known
              subtotals above exclude these records.
            </InlineNotice>
          )}
          <p className="text-meta text-muted-foreground">
            {nothingEntered
              ? "Add work activities and capacity assignments to calculate demand, capacity and any shortfall."
              : `Run work ${display(report.runDemand)} h demand / ${display(report.runCapacity)} h capacity · Change work ${display(report.changeDemand)} h / ${display(report.changeCapacity)} h.`}
          </p>
        </>
      ) : (
        <InlineNotice>
          Capacity results were not captured for this selection. Recorded inputs
          are shown below.
        </InlineNotice>
      )}

      <div className="space-y-3">
        <p className="text-dense">
          <Link
            href={withCycle(
              withScope("/roadmap/plan?view=timeline", scope),
              historical?.cycleId ?? null,
            )}
            className="text-link underline"
          >
            Resource-constrained scenario capacity
          </Link>{" "}
          · Position/team productive hours, recurring BAU and strategic
          initiative schedules are evaluated together in Planning &amp; Funding.
          Responsibility workload below is a separate diagnostic and is not
          added again.
        </p>
        <CompensationToggle
          visible={showCompensation}
          onChange={setShowCompensation}
        />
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
              {kind && canEdit && (
                <Button
                  size="sm"
                  onClick={() => setDraft(newCapacityDraft(kind, safeYear))}
                >
                  <Plus aria-hidden="true" />
                  Add {kind}
                </Button>
              )}
            </>
          }
        >
          <ViewTabs
            mode="toggle"
            label="Capacity view"
            value={view in viewLabels ? view : "workload"}
            options={Object.entries(viewLabels).map(([value, label]) => ({
              value,
              label,
            }))}
            onChange={(v) => setFilters({ view: v })}
          />
        </Toolbar>
        <Toolbar>
          <label className="flex items-center gap-2 text-dense text-muted-foreground">
            Planning year
            <input
              aria-label="Planning year"
              className="h-8 w-20 rounded-md border border-input bg-card px-2 text-dense text-foreground tabular"
              type="number"
              min="2000"
              max="2200"
              value={safeYear}
              onChange={(e) => setFilters({ year: e.target.value })}
            />
          </label>
          <SearchField
            label="Search"
            value={query}
            onChange={(v) => setFilters({ search: v })}
          />
          <FilterSelect
            label="Responsibility"
            value={selectedResponsibility}
            onChange={(v) => setFilters({ responsibility: v })}
          >
            <option value="">All responsibilities in scope</option>
            {scopedResponsibilities.map((r) => (
              <option value={r.id} key={r.id}>
                {String(r.values.title)}
              </option>
            ))}
          </FilterSelect>
          {view === "coverage" && (
            <label className="flex items-center gap-2 text-dense text-muted-foreground">
              Coverage as of
              <input
                className="h-8 rounded-md border border-input bg-card px-2 text-dense text-foreground"
                type="date"
                value={asOf}
                onChange={(e) => setFilters({ asOf: e.target.value })}
              />
            </label>
          )}
          <p
            role="status"
            aria-live="polite"
            className="text-dense text-positive"
          >
            {status}
          </p>
        </Toolbar>
      </div>

      {view === "skills" && (
        <SkillsMatrix
          data={scopedData}
          workforce={workforce}
          onSelect={(r) =>
            setDraft({
              kind: r.kind,
              id: r.id,
              revision: r.revision,
              values: r.values,
            })
          }
        />
      )}
      {view === "chart" ? (
        <Section
          title="Organization chart / accessible reporting tree"
          description="Shared position records; this hierarchy assigns no additional workload or headcount."
        >
          <div className="rounded-lg border bg-card p-4 text-dense">
            {positionTree(null)}
          </div>
        </Section>
      ) : view === "nice" ? (
        <Section
          title="NICE work roles and skills 2.2.0"
          description="Official workforce reference, not a staffing ratio. Roles may span positions; a role is not automatically one job. Showing first 150 matches; narrow Search."
        >
          <div className="space-y-1.5">
            {data.nice
              .filter((n) =>
                `${n.identifier} ${n.title} ${n.description}`
                  .toLowerCase()
                  .includes(query),
              )
              .slice(0, 150)
              .map((n) => (
                <details className="pc-disclosure" key={n.id}>
                  <summary>
                    <span className="text-meta text-muted-foreground">
                      {humanize(n.kind)}:
                    </span>{" "}
                    {n.title}
                  </summary>
                  <p className="mt-2 text-dense whitespace-pre-wrap text-muted-foreground">
                    {n.description}
                  </p>
                  <a
                    className="text-meta text-primary hover:underline"
                    href={n.sourceUrl}
                  >
                    Official {n.version} source
                  </a>
                  <ul className="mt-2 space-y-0.5 text-meta">
                    {data.niceRelations
                      .filter((r) => r.sourceId === n.id || r.targetId === n.id)
                      .map((r) => {
                        const linked = data.nice.find(
                          (e) =>
                            e.id ===
                            (r.sourceId === n.id ? r.targetId : r.sourceId),
                        );
                        return linked ? (
                          <li key={`${r.sourceId}-${r.targetId}`}>
                            {humanize(linked.kind)}: {linked.title}
                          </li>
                        ) : null;
                      })}
                  </ul>
                </details>
              ))}
          </div>
        </Section>
      ) : view === "justifications" ? (
        <div className="space-y-4">
          {workforce.positions
            .filter(
              (p) =>
                (p.status === "proposed" || p.status === "conditional") &&
                (!scope ||
                  workforce.pillars.some(
                    (k) => k.id === p.pillarId && k.key === scope.id,
                  )) &&
                p.title.toLowerCase().includes(query),
            )
            .map((p) => {
              const linked = scopedResponsibilities.filter(
                (r) =>
                  (r.values.positionIds as string[]).includes(p.id) ||
                  data.rows.some(
                    (a) =>
                      a.kind === "assignment" &&
                      a.values.positionId === p.id &&
                      a.values.responsibilityId === r.id,
                  ),
              );
              const result = historical
                ? null
                : capacityReport(
                    scopeData,
                    workforce,
                    safeYear,
                    linked.map((r) => r.id),
                  );
              const initiatives = planning.rows.filter(
                (r) =>
                  r.kind === "initiative" &&
                  (r.values.positionIds as string[]).includes(p.id),
              );
              const constraints = scopeData.rows.filter(
                (r) =>
                  r.kind === "constraint" &&
                  r.values.active &&
                  linked.some((l) => l.id === r.values.responsibilityId),
              );
              return (
                <section
                  id={`position-${p.id}`}
                  className="scroll-mt-20 space-y-3 rounded-lg border bg-card p-5"
                  key={p.id}
                >
                  <div className="flex items-start justify-between gap-4">
                    <h2 className="text-section">
                      {p.title} · position justification
                    </h2>
                    <Badge tone={positionStatusMeta[p.status].tone}>
                      {statusLabel(p.status)} {p.startYear ?? "· unscheduled"}
                    </Badge>
                  </div>
                  {p.status === "conditional" && p.triggerCondition && (
                    <p className="text-dense">
                      <span className="font-medium">Triggering condition:</span>{" "}
                      {p.triggerCondition}
                    </p>
                  )}
                  <p className="max-w-[90ch] text-dense whitespace-pre-line text-muted-foreground">
                    {p.justification ?? "Business justification not supplied"}
                  </p>
                  <dl className="grid grid-cols-4 gap-4 border-y border-hairline py-3 text-dense min-[1440px]:grid-cols-7">
                    {(
                      [
                        [
                          "Target implementation year",
                          p.startYear ?? "Unscheduled",
                        ],
                        ["Proposed FTE", p.fte],
                        [
                          "Fully Burdened Employee Cost",
                          !showCompensation
                            ? "Hidden"
                            : p.annualCost === null
                              ? "Missing financial input"
                              : `${p.currency} ${display(p.annualCost)}`,
                        ],
                        [
                          "Unique workload",
                          result
                            ? `${display(result.knownHours)} h`
                            : "Not captured",
                        ],
                        [
                          "Available productive capacity",
                          result
                            ? display(result.knownCapacity)
                            : "Not captured",
                        ],
                        [
                          "Shortfall",
                          result ? display(result.shortfall) : "Not captured",
                        ],
                        [
                          "Workload FTE",
                          result ? display(result.requiredFte) : "Not captured",
                        ],
                      ] as const
                    ).map(([k, v]) => (
                      <div key={k}>
                        <dt className="text-meta text-muted-foreground">{k}</dt>
                        <dd className="font-medium tabular">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-meta text-muted-foreground">
                    This is a linked-service shortfall, not a claim that this
                    position alone supplies every listed skill or covers every
                    gap. Shared responsibilities are not additive across
                    position proposals.
                  </p>
                  {linked.length ? (
                    <div>
                      <p className="mb-1 text-meta font-medium text-muted-foreground">
                        Linked responsibilities
                      </p>
                      <ul className="space-y-1 text-dense">
                        {linked.map((r) => (
                          <li key={r.id}>
                            <Link
                              className="text-primary hover:underline"
                              href={href(
                                `/capabilities/planning?view=responsibility&search=${encodeURIComponent(String(r.values.title))}`,
                              )}
                            >
                              {String(r.values.title)}
                            </Link>{" "}
                            <span className="text-meta text-muted-foreground">
                              · Domain drivers:{" "}
                              {[...(r.values.capabilityIds as string[])]
                                .map(
                                  (id) =>
                                    planning.options.capabilities.find(
                                      (c) => c.id === id,
                                    )?.label ?? id,
                                )
                                .join("; ")}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <details className="pc-disclosure">
                    <summary>Workload calculation and inputs</summary>
                    {scopeData.rows
                      .filter(
                        (a) =>
                          a.kind === "activity" &&
                          a.values.active &&
                          a.values.year === safeYear &&
                          linked.some(
                            (r) => r.id === a.values.responsibilityId,
                          ),
                      )
                      .map((a) => (
                        <p
                          className="mt-1.5 text-meta break-words text-muted-foreground"
                          key={a.id}
                        >
                          {String(a.values.title)} · {String(a.values.source)} ·{" "}
                          {JSON.stringify(a.values)} · Result{" "}
                          {display(
                            result?.demands.find((d) => d.id === a.id)?.hours ??
                              null,
                          )}{" "}
                          hours
                        </p>
                      ))}
                  </details>
                  <div className="text-dense">
                    <p className="text-meta font-medium text-muted-foreground">
                      Alternatives / deferral consequences:{" "}
                      {constraints.length === 0 && initiatives.length === 0 ? (
                        <span className="font-normal">
                          Not supplied — complete the linked coverage
                          constraints or initiatives before relying on this
                          justification.
                        </span>
                      ) : null}
                    </p>
                    {constraints.map((c) => (
                      <p key={c.id} className="mt-1">
                        {String(c.values.alternatives)} · Deferral:{" "}
                        {String(c.values.consequence)}
                      </p>
                    ))}
                    {initiatives.map((i) => (
                      <p key={i.id} className="mt-1">
                        <InitiativeLink id={i.id}>
                          {String(i.values.title)}
                        </InitiativeLink>{" "}
                        · Deferral: {String(i.values.deferral)}
                      </p>
                    ))}
                  </div>
                </section>
              );
            })}
        </div>
      ) : (
        <DataTable caption={`${viewLabels[view] ?? "Workload"} records`}>
          <thead>
            <tr>
              <Th className="w-[30%]">Record / source</Th>
              <Th className="w-[24%]">Relationship</Th>
              <Th>
                {view === "workload"
                  ? "Demand / calculation"
                  : "Planning observation"}
              </Th>
              <Th>State</Th>
              {canEdit && (
                <Th className="w-16" align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const demand =
                r.kind === "activity"
                  ? historical
                    ? report?.demands.find((d) => d.id === r.id)
                    : activityDemand(r.values as Activity)
                  : null;
              const coverage =
                r.kind === "constraint"
                  ? historical
                    ? asOf === `${safeYear}-12-31`
                      ? frozen?.coverage[r.id]
                      : undefined
                    : constraintStatus(
                        r.values as Constraint,
                        data,
                        workforce,
                        asOf,
                      )
                  : null;
              return (
                <Tr key={r.id}>
                  <Td>
                    <button
                      type="button"
                      className="text-left font-medium text-foreground hover:text-primary hover:underline"
                      onClick={() =>
                        setDraft({
                          kind: r.kind,
                          id: r.id,
                          revision: r.revision,
                          values: r.values,
                        })
                      }
                    >
                      {String(r.values.title)}
                    </button>
                    <p className="mt-0.5 text-meta text-muted-foreground">
                      {String(r.values.source)}
                    </p>
                    {r.kind === "activity" && (
                      <p className="text-meta text-muted-foreground">
                        {String(r.values.workKey)} · {String(r.values.year)} ·{" "}
                        {r.values.provisional
                          ? "provisional"
                          : "organization approved"}{" "}
                        · effective {String(r.values.effectiveDate)}
                      </p>
                    )}
                  </Td>
                  <Td>
                    {String(
                      label(r.values.responsibilityId ?? r.values.positionId),
                    )}
                    {r.kind === "assignment" && (
                      <p className="text-meta text-muted-foreground">
                        {String(label(r.values.positionId))} ·{" "}
                        {r.values.positionId
                          ? String(label(r.values.positionId))
                          : "Vacancy/proposal — no actual capacity"}
                      </p>
                    )}
                    {r.kind === "skill" && (
                      <p className="text-meta text-muted-foreground">
                        {String(label(r.values.niceElementId))}
                      </p>
                    )}
                    {r.kind === "activity" && (
                      <ul className="mt-0.5 text-meta text-muted-foreground">
                        {(r.values.niceIds as string[]).map((id) => (
                          <li key={id}>{String(label(id))}</li>
                        ))}
                      </ul>
                    )}
                  </Td>
                  <Td>
                    {demand ? (
                      <>
                        <p className="font-medium">
                          {display(demand.hours)} hours · {display(demand.fte)}{" "}
                          FTE
                        </p>
                        <p className="text-meta text-muted-foreground tabular">
                          ({String(r.values.volume ?? "?")} ×{" "}
                          {String(r.values.frequency ?? "?")} ×{" "}
                          {String(r.values.hoursPerUnit ?? "?")} +{" "}
                          {String(r.values.fixedHours ?? "?")} +{" "}
                          {String(r.values.projectHours ?? "?")}) ×{" "}
                          {String(r.values.growth ?? "?")} −{" "}
                          {String(r.values.outsourcedHours ?? "?")} −{" "}
                          {String(r.values.automatedHours ?? "?")}
                        </p>
                        {demand.missing.length > 0 && (
                          <p className="text-meta text-caution">
                            Missing: {demand.missing.join(", ")}
                          </p>
                        )}
                      </>
                    ) : coverage ? (
                      <>
                        <p className="font-medium">
                          {coverage.status} · {coverage.people} qualified filled
                          positions · {display(coverage.fte)} allocated FTE
                        </p>
                        <p className="text-meta text-muted-foreground">
                          {coverage.detail} · {String(r.values.consequence)}
                        </p>
                      </>
                    ) : r.kind === "skill" ? (
                      <p>
                        Current {String(r.values.currentLevel ?? "unknown")} →
                        target {String(r.values.targetLevel ?? "unknown")} ·
                        Observed {String(r.values.assessedDate)}
                      </p>
                    ) : (
                      <p>
                        {String(r.values.startDate)} →{" "}
                        {String(r.values.endDate ?? "ongoing")} ·{" "}
                        {String(r.values.allocatedFte)} FTE · Paid/productive
                        hours per FTE: {String(r.values.paidHours ?? "unknown")}{" "}
                        / {String(r.values.productiveHours ?? "unknown")} · Run
                        share {String(r.values.runShare)}
                      </p>
                    )}
                  </Td>
                  <Td>
                    <Badge tone={r.values.active ? "positive" : "muted"}>
                      {r.values.active ? "Active" : "Archived"}
                    </Badge>
                  </Td>
                  {canEdit && (
                    <Td align="right">
                      <RowActions
                        name={String(r.values.title)}
                        onEdit={() =>
                          setDraft({
                            kind: r.kind,
                            id: r.id,
                            revision: r.revision,
                            values: r.values,
                          })
                        }
                        url={`/api/capacity/${r.id}`}
                        body={{ kind: r.kind, revision: r.revision }}
                        onDeleted={() =>
                          void saved("Deleted workforce planning record.")
                        }
                      />
                    </Td>
                  )}
                </Tr>
              );
            })}
            {rows.length === 0 && (
              <EmptyRow
                colSpan={canEdit ? 5 : 4}
                title="No matching records"
                description="Enter sourced planning inputs to calculate this view."
              />
            )}
          </tbody>
        </DataTable>
      )}
      {draft && canEdit && (
        <RecordEditor
          key={draft.id ?? draft.kind}
          draft={draft}
          title={editorTitle(draft.kind, !!draft.id)}
          fields={capacityFields(
            draft.kind as CapacityKind,
            data,
            workforce,
            planning,
          )}
          endpoint="/api/capacity"
          readOnly={!canEdit}
          deletable
          onDeleted={() => void saved("Deleted workforce planning record.")}
          onClose={() => setDraft(null)}
          onSaved={() => void saved()}
        >
          {draft.id && (
            <RecordHistory
              entityType={models[draft.kind as CapacityKind]}
              id={draft.id}
              endpoint={`/api/capacity/${draft.id}/history`}
            />
          )}
        </RecordEditor>
      )}
    </fieldset>
  );
}
