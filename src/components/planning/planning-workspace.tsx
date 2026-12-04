"use client";
import {
  buildImprovementPlan,
  improvementTiming,
} from "@/lib/domain/improvement-plan";
import {
  improvementFromRow,
  improvementLabor,
  forecastLabels,
  quarterLabel,
  parsePeriod,
  type ImprovementPlan,
} from "@/lib/domain/improvements";
import type { WorkforceData } from "@/lib/domain/workforce";
import { ImprovementForecast } from "./improvement-forecast";
import { RecordHistory } from "./record-history";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActions } from "@/components/ui/row-actions";
import { Badge } from "@/components/ui/badge";
import { Metric, MetricStrip } from "@/components/ui/metric";
import { Section } from "@/components/ui/section";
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
import { RecordEditor, type RecordDraft } from "./record-editor";
import { TeamEffortEditor } from "./team-effort-editor";
import type { TeamEffort } from "@/lib/domain/planning";
import { planningFields, newPlanningValues } from "./planning-fields";
import { useMethods } from "./method-provider";
import { useHistorical } from "./historical-provider";
import { useUrlFilters, useHydrated } from "@/components/use-url-filters";
import { useScope } from "@/components/use-scope";
import { withScope, withCycle } from "@/lib/pillars";
import { downloadCsv } from "@/lib/domain/csv";
import { humanize, stateTone } from "@/lib/presentation/labels";
import { cn } from "@/lib/utils";
import {
  projectedLevel,
  planningAccountability,
  type PlanningKind,
  type PlanningData,
  type PlanningRow,
  type FieldValue,
} from "@/lib/domain/planning";
const labels: Record<PlanningKind, string> = {
  responsibility: "Responsibilities",
  issue: "Deficiencies",
  initiative: "Initiatives",
  technology: "Technology portfolio",
};
const singular: Record<PlanningKind, string> = {
  responsibility: "responsibility",
  issue: "deficiency",
  initiative: "initiative",
  technology: "technology",
};
const rowState = (r: PlanningRow) =>
  String(
    r.values.status ??
      r.values.state ??
      (r.values.active ? "active" : "inactive"),
  );
const money = (value: unknown, currency: unknown) =>
  value === null || value === undefined || value === ""
    ? "—"
    : `${currency ? `${String(currency)} ` : ""}${Number(value).toLocaleString()}`;

export function PlanningWorkspace({
  initial,
  workforce,
  kinds,
  canEdit,
  now,
}: {
  initial: PlanningData;
  workforce: WorkforceData | null;
  kinds: PlanningKind[];
  canEdit: boolean;
  now: string;
}) {
  const [data, setData] = useState(initial);
  const [previousInitial, setPreviousInitial] = useState(initial);
  if (initial !== previousInitial) {
    setPreviousInitial(initial);
    setData(initial);
  }
  const [draft, setDraft] = useState<RecordDraft | null>(null);
  const [teamEfforts, setTeamEfforts] = useState<TeamEffort[]>([]);
  const [laborDraftOpen, setLaborDraftOpen] = useState(false);
  const [status, setStatus] = useState("");
  const methods = useMethods();
  const historical = useHistorical();
  const scope = useScope();
  const { params, setFilters } = useUrlFilters();
  const router = useRouter();
  const hydrated = useHydrated();
  const kind = kinds.includes(params.get("view") as PlanningKind)
    ? (params.get("view") as PlanningKind)
    : kinds[0];
  const search = params.get("search") ?? "";
  const state = params.get("state") ?? "";
  const capability = params.get("capability") ?? "";
  const owner = params.get("owner") ?? "";
  const mode = params.get("mode") ?? "list";
  const scopedCapIds = new Set(
    data.options.capabilities
      .filter((c) => !scope || c.pillars.includes(scope.id))
      .map((c) => c.id),
  );
  const scopedRows = data.rows.filter(
    (r) =>
      !scope ||
      (r.values.capabilityIds as string[]).some((id) => scopedCapIds.has(id)),
  );
  const kindRows = scopedRows.filter((r) => r.kind === kind);
  const rows = kindRows.filter(
    (r) =>
      (!capability ||
        (r.values.capabilityIds as string[]).includes(capability)) &&
      (!owner || r.values.ownerId === owner) &&
      `${r.values.title} ${r.values.description}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!state || rowState(r) === state),
  );
  const link = (href: string) =>
    withCycle(withScope(href, scope), historical?.cycleId ?? null);
  const today = now.slice(0, 10);
  const improvementPlan = kinds.includes("initiative")
    ? buildImprovementPlan(
        data,
        workforce,
        { ...methods, values: methods.values },
        today,
      )
    : null;
  useEffect(() => {
    if (historical) return;
    let active = true;
    const reload = () => {
      void fetch("/api/planning", { cache: "no-store" })
        .then((r) => {
          if (!r.ok) throw new Error();
          return r.json();
        })
        .then((r) => {
          if (active) setData(r.data);
        })
        .catch(() => {
          if (active)
            setStatus("Unable to refresh planning records. Reload to retry.");
        });
    };
    reload();
    window.addEventListener("focus", reload);
    return () => {
      active = false;
      window.removeEventListener("focus", reload);
    };
  }, [historical]);
  async function refresh(message = "Saved") {
    setDraft(null);
    setStatus(message);
    try {
      const r = await fetch("/api/planning", { cache: "no-store" });
      const result = await r.json();
      if (!r.ok) throw new Error();
      setData(result.data);
      router.refresh();
    } catch {
      setStatus(`${message}. Reload to refresh the workspace.`);
    }
  }
  function edit(row?: PlanningRow) {
    setStatus("");
    setTeamEfforts(row?.teamEfforts ?? []);
    setLaborDraftOpen(false);
    setDraft(
      row
        ? {
            kind: row.kind,
            id: row.id,
            revision: row.revision,
            values: { ...row.values },
          }
        : {
            kind,
            values: newPlanningValues(kind, methods.values, today),
          },
    );
  }
  const overdue = (r: PlanningRow) =>
    r.kind === "issue" &&
    ["open", "in-progress"].includes(String(r.values.status)) &&
    typeof r.values.dueDate === "string" &&
    r.values.dueDate < today;
  function flagList(r: PlanningRow) {
    const found: string[] = [];
    if (overdue(r)) found.push("Overdue");
    if (!planningAccountability(r.values, data.options.people))
      found.push("No owner");
    if (r.kind === "initiative") {
      if (!r.values.startDate || !r.values.endDate)
        found.push("No committed dates");
      if (
        r.values.status !== "completed" &&
        r.values.status !== "cancelled" &&
        typeof r.values.endDate === "string" &&
        r.values.endDate < today
      )
        found.push("Past planned finish");
      for (const id of r.values.dependencyIds as string[]) {
        const dep = data.rows.find((d) => d.id === id);
        if (dep && dep.values.status !== "completed")
          found.push(`Prerequisite outstanding: ${dep.values.title}`);
        if (
          dep &&
          (!dep.values.endDate ||
            !r.values.startDate ||
            String(dep.values.endDate) > String(r.values.startDate))
        )
          found.push(`Dependency timing unresolved: ${dep.values.title}`);
      }
    }
    return found;
  }
  const alerts = (r: PlanningRow) =>
    flagList(r).join(" · ") || "No planning flags";
  function exportRows() {
    downloadCsv(`${kind}.csv`, [
      [
        "ID",
        "Title",
        "Owner",
        "State",
        "Capabilities",
        "Planning flags",
        "Details JSON",
        "Scope",
        "Method version",
        "As of",
      ],
      ...rows.map((r) => [
        r.id,
        r.values.title,
        planningAccountability(r.values, data.options.people),
        rowState(r),
        (r.values.capabilityIds as string[]).join(";"),
        alerts(r),
        JSON.stringify(r.values),
        scope?.name ?? "Enterprise",
        methods.id,
        now,
      ]),
    ]);
  }
  const capLabel = (id: string) =>
    data.options.capabilities.find((c) => c.id === id)?.label ?? id;
  const states = [...new Set(kindRows.map(rowState))].sort();
  const isTimeline = kind === "initiative" && mode === "timeline";
  const isGaps = kind === "initiative" && mode === "gaps";

  const kindMetric =
    kind === "initiative"
      ? {
          label: "Undated initiatives",
          value: rows.filter((r) => !r.values.startDate || !r.values.endDate)
            .length,
        }
      : kind === "technology"
        ? {
            label: "Existing tools",
            value: rows.filter((r) => r.values.state === "existing").length,
          }
        : {
            label: "Capabilities linked",
            value: new Set(
              rows.flatMap((r) => r.values.capabilityIds as string[]),
            ).size,
          };

  return (
    <fieldset
      disabled={!hydrated}
      className="min-w-0 space-y-6"
      aria-label="Planning workspace"
    >
      <MetricStrip columns={4} className="print-hidden">
        <Metric label="Matching records" value={rows.length} />
        <Metric
          label="Unassigned"
          value={
            rows.filter(
              (r) => !planningAccountability(r.values, data.options.people),
            ).length
          }
          detail="No accountable owner"
        />
        <Metric
          label="Overdue deficiencies"
          value={scopedRows.filter(overdue).length}
          detail="Open deficiencies past due date"
        />
        <Metric label={kindMetric.label} value={kindMetric.value} />
      </MetricStrip>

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
              {canEdit && (
                <Button size="sm" onClick={() => edit()}>
                  <Plus aria-hidden="true" />
                  Add {singular[kind]}
                </Button>
              )}
            </>
          }
        >
          {kinds.length > 1 && (
            <ViewTabs
              label="Record type"
              value={kind}
              options={kinds.map((k) => ({ value: k, label: labels[k] }))}
              onChange={(k) => setFilters({ view: k, state: "", mode: "list" })}
            />
          )}
          {kind === "initiative" && (
            <ViewTabs
              label="Initiative view"
              value={mode === "timeline" || mode === "gaps" ? mode : "list"}
              options={[
                { value: "list", label: "List" },
                { value: "timeline", label: "Timeline" },
                { value: "gaps", label: "Gap coverage" },
              ]}
              onChange={(m) => setFilters({ mode: m })}
            />
          )}
        </Toolbar>
        {!isGaps && (
          <Toolbar>
            <SearchField
              label="Search"
              value={search}
              onChange={(v) => setFilters({ search: v })}
              placeholder={`Search ${labels[kind].toLowerCase()}`}
            />
            <FilterSelect
              label="Capability"
              value={capability}
              onChange={(v) => setFilters({ capability: v })}
            >
              <option value="">All capabilities</option>
              {data.options.capabilities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Status"
              value={state}
              onChange={(v) => setFilters({ state: v })}
            >
              <option value="">All states</option>
              {states.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </FilterSelect>
            {(search || capability || state) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setFilters({ search: "", capability: "", state: "" })
                }
              >
                Clear filters
              </Button>
            )}
            <Count>
              {rows.length} of {kindRows.length}
            </Count>
            <p role="status" className="text-dense text-positive">
              {status}
            </p>
          </Toolbar>
        )}
      </div>
      <p className="print-only text-xs">
        {labels[kind]} · {scope?.name ?? "Enterprise"} · Method {methods.id} ·
        As of {today}
      </p>

      {isGaps ? (
        <Section
          title="Planned maturity coverage"
          description={`Configured eligible improvement states only; strongest uplift per capability, capped at ${methods.values.projectionCap ?? 5}. Completed work does not change observed maturity. Unknown current scores remain unknown.`}
        >
          <DataTable caption="Planned maturity coverage by capability">
            <thead>
              <tr>
                <Th>Capability</Th>
                <Th className="w-56">Current → target</Th>
                <Th align="right">Current</Th>
                <Th align="right">Target</Th>
                <Th align="right">
                  Projected {methods.values.planStartYear + 4}
                </Th>
                <Th align="right">Remaining gap</Th>
              </tr>
            </thead>
            <tbody>
              {data.options.capabilities
                .filter((c) => scopedCapIds.has(c.id) && c.applicable)
                .map((c) => {
                  const projected = projectedLevel(
                    c.current,
                    rows,
                    c.id,
                    `${methods.values.planStartYear + 4}-12-31`,
                    methods.values,
                  );
                  const remaining =
                    projected === null || c.target === null
                      ? null
                      : Math.max(0, c.target - projected);
                  const name = c.label;
                  return (
                    <Tr key={c.id}>
                      <RowHeader>
                        <Link
                          className="hover:underline"
                          href={link(`/capabilities?topic=${c.id}`)}
                        >
                          {name}
                        </Link>
                      </RowHeader>
                      <Td className="align-middle">
                        <MaturityBar
                          current={c.current}
                          target={c.target}
                          size="sm"
                        />
                      </Td>
                      <Td align="right">{c.current ?? "Unknown"}</Td>
                      <Td align="right">{c.target ?? "Unknown"}</Td>
                      <Td align="right" className="font-medium">
                        {projected ?? "Unknown"}
                      </Td>
                      <Td
                        align="right"
                        className={cn(remaining && "font-medium text-caution")}
                      >
                        {remaining ?? "Unknown"}
                      </Td>
                    </Tr>
                  );
                })}
            </tbody>
          </DataTable>
        </Section>
      ) : isTimeline ? (
        <Timeline
          plan={improvementPlan!}
          rows={rows}
          startYear={methods.values.planStartYear}
          today={today}
          canEdit={canEdit}
          onOpen={edit}
          flagList={flagList}
        />
      ) : (
        <DataTable caption={labels[kind]} minWidth={940}>
          <thead>
            <tr>
              <Th className="w-[38%]">
                {kind === "technology" ? "Technology" : "Title"}
              </Th>
              <Th>Owner</Th>
              <Th>Status</Th>
              <Th>Capabilities</Th>
              <Th className="w-[20%]">Planning flags</Th>
              {canEdit && (
                <Th className="w-16" align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const flags = flagList(r);
              const caps = r.values.capabilityIds as string[];
              const drivers = (r.values.requirementIds as string[]).length;
              return (
                <Tr key={r.id}>
                  <Td>
                    <button
                      type="button"
                      className="text-left font-medium text-foreground hover:text-primary hover:underline"
                      onClick={() => edit(r)}
                    >
                      {String(r.values.title)}
                    </button>
                    {r.values.description ? (
                      <p className="mt-0.5 line-clamp-2 text-meta text-muted-foreground">
                        {String(r.values.description)}
                      </p>
                    ) : null}
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-meta">
                      <RowDetails row={r} data={data} />
                      {r.kind === "initiative" && improvementPlan && (
                        <p className="mt-1 text-meta text-muted-foreground">
                          Desired:{" "}
                          {String(r.values.targetPeriod ?? "Not entered")} ·
                          Forecast:{" "}
                          {improvementPlan.forecasts[r.id]?.endQ != null
                            ? quarterLabel(
                                improvementPlan.forecasts[r.id].endQ!,
                              )
                            : improvementPlan.forecasts[r.id]
                              ? forecastLabels[
                                  improvementPlan.forecasts[r.id].state
                                ]
                              : "Unavailable"}
                        </p>
                      )}
                      {r.kind === "initiative" && (
                        <Uplifts
                          row={r}
                          data={data}
                          canEdit={canEdit}
                          onSaved={() => void refresh()}
                        />
                      )}
                    </div>
                  </Td>
                  <Td className="max-w-48 break-words whitespace-normal">
                    {planningAccountability(r.values, data.options.people) ?? (
                      <span className="text-subtle-foreground">Unassigned</span>
                    )}
                  </Td>
                  <Td>
                    <Badge tone={stateTone(rowState(r))}>
                      {humanize(rowState(r))}
                    </Badge>
                    {r.kind === "initiative" && r.values.investmentState ? (
                      <p className="mt-1 text-meta whitespace-nowrap text-muted-foreground">
                        {humanize(r.values.investmentState)}
                      </p>
                    ) : null}
                    {r.kind === "initiative" &&
                    (r.teamEfforts?.length || r.values.effortHours) ? (
                      <p className="mt-1 text-meta text-muted-foreground">
                        <span className="font-medium text-foreground tabular">
                          {Number(
                            r.teamEfforts?.length
                              ? (improvementLabor(improvementFromRow(r))
                                  .totalHours ?? 0)
                              : r.values.effortHours,
                          ).toLocaleString("en-US")}{" "}
                          h
                        </span>
                        {r.teamEfforts?.length
                          ? ` · ${r.teamEfforts
                              .map(
                                (e) =>
                                  data.options.teams?.find(
                                    (t) => t.id === e.teamId,
                                  )?.label ?? "Team",
                              )
                              .join(", ")}`
                          : r.values.teamId
                            ? ` · ${
                                data.options.teams?.find(
                                  (t) => t.id === r.values.teamId,
                                )?.label ?? "Team"
                              }`
                            : " · no team assigned"}
                      </p>
                    ) : null}
                  </Td>
                  <Td>
                    {caps.length ? (
                      <ul className="space-y-0.5">
                        {caps.map((id) => {
                          const name = capLabel(id);
                          return (
                            <li key={id} className="max-w-64 truncate">
                              <Link
                                className="text-meta hover:underline"
                                href={link(`/capabilities?topic=${id}`)}
                                title={name}
                              >
                                {name}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <span className="text-subtle-foreground">—</span>
                    )}
                    <p className="mt-1 text-meta text-muted-foreground">
                      {drivers} requirement{" "}
                      {drivers === 1 ? "driver" : "drivers"}
                    </p>
                  </Td>
                  <Td>
                    {flags.length ? (
                      <ul className="space-y-1">
                        {flags.map((f) => (
                          <li
                            key={f}
                            className={cn(
                              "flex items-start gap-1.5 text-meta",
                              f === "Overdue" || f.startsWith("Past")
                                ? "text-critical"
                                : "text-caution",
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className="mt-1.5 size-1.5 shrink-0 rounded-full bg-current"
                            />
                            {f}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-meta text-subtle-foreground">
                        No planning flags
                      </span>
                    )}
                  </Td>
                  {canEdit && (
                    <Td align="right">
                      <RowActions
                        name={String(r.values.title)}
                        onEdit={() => edit(r)}
                        url={`/api/planning/${r.id}`}
                        body={{ kind: r.kind, revision: r.revision }}
                        warning={
                          r.kind === "initiative" || r.kind === "technology"
                            ? "Its scenario inclusions and cost lines go too."
                            : undefined
                        }
                        onDeleted={() => void refresh("Deleted")}
                      />
                    </Td>
                  )}
                </Tr>
              );
            })}
            {!rows.length && (
              <EmptyRow
                colSpan={canEdit ? 6 : 5}
                title={`No matching ${labels[kind].toLowerCase()}`}
                description={
                  kindRows.length
                    ? "Adjust or clear the filters to see more records."
                    : "Add a linked planning record to begin."
                }
              />
            )}
          </tbody>
        </DataTable>
      )}

      {kind === "technology" && (
        <Section
          title="Investment alternative comparison"
          description="Compare optimization, expansion, consolidation, replacement, retirement, acquisition and managed services against existing coverage. Include the selected option once in a funding scenario; schedule baseline retirement separately to expose savings."
        >
          <DataTable caption="Investment alternative comparison">
            <thead>
              <tr>
                <Th className="w-[20%]">Option</Th>
                <Th className="w-[16%]">Compared with</Th>
                <Th className="w-[18%]">Lifecycle</Th>
                <Th className="w-[16%]">Annual cost</Th>
                <Th>Planning rationale</Th>
              </tr>
            </thead>
            <tbody>
              {rows
                .filter((r) => r.kind === "technology")
                .map((r) => (
                  <Tr key={r.id}>
                    <RowHeader>
                      <span className="font-medium">
                        {String(r.values.title)}
                      </span>
                      <span className="mt-0.5 block text-meta text-muted-foreground">
                        {humanize(r.values.decision ?? "inventory")}
                      </span>
                    </RowHeader>
                    <Td className="text-meta text-muted-foreground">
                      {(r.values.alternativeIds as string[] | undefined)
                        ?.map(
                          (id) =>
                            data.rows.find((t) => t.id === id)?.values.title ??
                            id,
                        )
                        .join("; ") || "No explicit comparison linked"}
                    </Td>
                    <Td>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-meta">
                        <dt className="text-muted-foreground">Deployment</dt>
                        <dd>
                          {humanize(r.values.deploymentState ?? "unknown")}
                        </dd>
                        <dt className="text-muted-foreground">Renewal</dt>
                        <dd className="whitespace-nowrap tabular">
                          {String(r.values.renewalDate ?? "Unknown")}
                        </dd>
                        <dt className="text-muted-foreground">Retirement</dt>
                        <dd className="whitespace-nowrap tabular">
                          {String(r.values.retirementDate ?? "Not scheduled")}
                        </dd>
                      </dl>
                    </Td>
                    <Td>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-meta">
                        <dt className="text-muted-foreground">License</dt>
                        <dd className="text-right tabular">
                          {money(r.values.annualLicenseCost, r.values.currency)}
                        </dd>
                        <dt className="text-muted-foreground">Operating</dt>
                        <dd className="text-right tabular">
                          {money(
                            r.values.annualOperatingCost,
                            r.values.currency,
                          )}
                        </dd>
                        <dt className="text-muted-foreground">
                          Implementation
                        </dt>
                        <dd className="text-right tabular">
                          {money(
                            r.values.implementationCost,
                            r.values.currency,
                          )}
                        </dd>
                      </dl>
                    </Td>
                    <Td className="text-meta text-muted-foreground">
                      {r.values.alternatives
                        ? String(r.values.alternatives)
                        : "—"}
                    </Td>
                  </Tr>
                ))}
              {!rows.length && (
                <EmptyRow colSpan={5} title="No matching technology" />
              )}
            </tbody>
          </DataTable>
        </Section>
      )}
      {kind === "technology" && (
        <CoverageMatrix
          capabilities={data.options.capabilities.filter((c) =>
            scopedCapIds.has(c.id),
          )}
          rows={scopedRows}
        />
      )}
      {kind === "initiative" && (
        <p className="text-meta text-muted-foreground">
          <Link
            className="text-link underline"
            href={link("/roadmap/plan?view=builder&step=2")}
          >
            Choose a funding scenario and include improvements
          </Link>
          . Improvement costs cover additional work only. Linked personnel and
          technology costs belong to their own source records and must not be
          entered again here.
        </p>
      )}
      {kind === "initiative" && improvementPlan && (
        <ImprovementForecast planning={data} plan={improvementPlan} />
      )}
      {draft && (
        <RecordEditor
          key={`${draft.kind}-${draft.id ?? "new"}`}
          draft={draft}
          saveDisabledReason={
            laborDraftOpen
              ? "Add or cancel the labor draft before saving the improvement."
              : undefined
          }
          fields={planningFields(draft.kind as PlanningKind, data).filter(
            (f) =>
              !(
                draft.kind === "initiative" &&
                f.key === "effortHours" &&
                teamEfforts.length
              ),
          )}
          extra={
            draft.kind === "initiative" ? (
              <TeamEffortEditor
                value={teamEfforts}
                onDraftChange={setLaborDraftOpen}
                onChange={setTeamEfforts}
                teams={data.options.teams ?? []}
              />
            ) : undefined
          }
          extraBody={draft.kind === "initiative" ? { teamEfforts } : undefined}
          title={`${draft.id ? "Edit" : "Add"} ${draft.kind}`}
          endpoint="/api/planning"
          readOnly={!canEdit}
          onDeleted={() => void refresh("Deleted")}
          onClose={() => setDraft(null)}
          onSaved={() => void refresh()}
        >
          {draft.id && (
            <RecordHistory
              entityType={draft.kind === "issue" ? "planningIssue" : draft.kind}
              id={draft.id}
              endpoint={`/api/planning/${draft.id}/history`}
            />
          )}
        </RecordEditor>
      )}
    </fieldset>
  );
}

/** Portfolio timeline across the five-year horizon (years 4–5 directional). */
function Timeline({
  plan,
  rows,
  startYear,
  today,
  canEdit,
  onOpen,
  flagList,
}: {
  plan: ImprovementPlan;
  rows: PlanningRow[];
  startYear: number;
  today: string;
  canEdit: boolean;
  onOpen: (row: PlanningRow) => void;
  flagList: (row: PlanningRow) => string[];
}) {
  const years = Array.from({ length: 5 }, (_, i) => startYear + i);
  const from = Date.UTC(startYear, 0, 1);
  const to = Date.UTC(startYear + 5, 0, 1);
  const pct = (iso: string) => {
    const t = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
    return Math.min(100, Math.max(0, ((t - from) / (to - from)) * 100));
  };
  const todayPct = pct(today);
  const showToday = todayPct > 0 && todayPct < 100;
  const sortStart = (row: PlanningRow) =>
    improvementTiming(
      improvementFromRow(row),
      plan.forecasts[row.id],
      plan.fiscalStartMonth,
    ).start ?? "9999";
  const sorted = [...rows].sort((a, b) =>
    sortStart(a).localeCompare(sortStart(b)),
  );
  const barTone = (s: string) => {
    const tone = stateTone(s);
    return tone === "positive"
      ? "bg-positive-subtle text-positive ring-1 ring-inset ring-positive/40"
      : tone === "accent"
        ? "bg-primary text-primary-foreground"
        : tone === "muted"
          ? "bg-muted text-muted-foreground ring-1 ring-inset ring-border"
          : "bg-selected text-primary ring-1 ring-inset ring-primary/40";
  };
  return (
    <section aria-labelledby="initiative-timeline" className="min-w-0">
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h2 id="initiative-timeline">Improvement timeline</h2>
          <p className="mt-0.5 text-dense text-muted-foreground">
            Committed dates, otherwise forecast timing or desired period, across
            the five-year horizon. Years {startYear + 3}–{startYear + 4} are
            directional.
          </p>
        </div>
        <div className="flex items-center gap-4 text-meta text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-sm bg-primary" /> In progress
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-sm bg-selected ring-1 ring-primary/40 ring-inset" />{" "}
            Planned
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-sm bg-positive-subtle ring-1 ring-positive/40 ring-inset" />{" "}
            Completed
          </span>
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <div className="min-w-[960px]">
          <div className="grid grid-cols-[300px_1fr] border-b">
            <div className="flex h-9 items-center px-4 text-meta font-medium text-muted-foreground">
              Improvement
            </div>
            <div className="grid grid-cols-5">
              {years.map((y, i) => (
                <div
                  key={y}
                  className={cn(
                    "flex h-9 items-center border-l border-hairline px-3 text-meta font-medium whitespace-nowrap text-muted-foreground tabular",
                    i > 2 && "bg-muted/50",
                  )}
                >
                  {y}
                  {i > 2 ? (
                    <span className="ml-1.5 font-normal text-subtle-foreground">
                      · directional
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
          {sorted.map((r) => {
            const forecast = plan.forecasts[r.id];
            const desired = parsePeriod(
              String(r.values.targetPeriod ?? ""),
              plan.fiscalStartMonth,
            );
            const { start, end, basis } = improvementTiming(
              improvementFromRow(r),
              forecast,
              plan.fiscalStartMonth,
            );
            const s = rowState(r);
            const left = start ? pct(start) : 0;
            const right = end ? pct(end) : 0;
            const visible = start && end && right > left;
            const flags = flagList(r);
            return (
              <div
                key={r.id}
                className="grid grid-cols-[300px_1fr] border-b border-hairline last:border-b-0 hover:bg-hover/60"
              >
                <div className="px-4 py-2">
                  <button
                    type="button"
                    className="block text-left text-dense font-medium text-foreground hover:text-primary hover:underline disabled:text-foreground disabled:no-underline"
                    disabled={!canEdit}
                    onClick={() => onOpen(r)}
                  >
                    {String(r.values.title)}
                    <span className="block text-meta font-normal text-muted-foreground tabular">
                      Display: {basis}
                      <br />
                      Desired: {desired?.label ?? "Not entered"}
                      <br />
                      Forecast:{" "}
                      {forecast?.endQ != null
                        ? quarterLabel(forecast.endQ)
                        : forecast
                          ? forecastLabels[forecast.state]
                          : "Unavailable"}
                      <br />
                      Committed: {String(
                        r.values.startDate ?? "Not entered",
                      )} → {String(r.values.endDate ?? "Not entered")}
                      {forecast?.reasons.length ? (
                        <span className="block">
                          {forecast.reasons.join("; ")}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </div>
                <div className="relative">
                  <div className="absolute inset-0 grid grid-cols-5">
                    {years.map((y, i) => (
                      <div
                        key={y}
                        className={cn(
                          "border-l border-hairline",
                          i > 2 && "bg-muted/50",
                        )}
                      />
                    ))}
                  </div>
                  {showToday && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 z-10 w-px bg-critical/60"
                      style={{ left: `${todayPct}%` }}
                    />
                  )}
                  {visible ? (
                    <div
                      className={cn(
                        "absolute top-1/2 flex h-5 -translate-y-1/2 items-center overflow-hidden rounded-sm px-2 text-meta font-medium whitespace-nowrap",
                        barTone(s),
                        flags.some((f) => f.startsWith("Past")) &&
                          "ring-2 ring-critical/60",
                      )}
                      style={{
                        left: `${left}%`,
                        width: `${Math.max(right - left, 0.8)}%`,
                      }}
                      title={`${String(r.values.title)}: ${start} → ${end} · ${humanize(s)}`}
                    >
                      {humanize(s)}
                    </div>
                  ) : (
                    <span className="absolute top-1/2 left-3 -translate-y-1/2 text-meta text-subtle-foreground">
                      {start && end ? "Outside plan horizon" : "Undated"}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          {!rows.length && (
            <p className="px-4 py-12 text-center text-dense text-muted-foreground">
              No matching improvements.
            </p>
          )}
        </div>
      </div>
      {showToday && (
        <p className="mt-2 flex items-center gap-1.5 text-meta text-muted-foreground">
          <span aria-hidden="true" className="h-3 w-px bg-critical/50" />
          Today ({today})
        </p>
      )}
    </section>
  );
}

/** Capability × existing technology coverage, with overlap called out. */
function CoverageMatrix({
  capabilities,
  rows,
}: {
  capabilities: PlanningData["options"]["capabilities"];
  rows: PlanningRow[];
}) {
  const existing = rows.filter(
    (r) => r.kind === "technology" && r.values.state === "existing",
  );
  const covered = capabilities.filter((c) =>
    existing.some((t) => (t.values.capabilityIds as string[]).includes(c.id)),
  ).length;
  const pctText = (v: unknown) =>
    v === null || v === undefined || v === "" ? "unknown" : `${String(v)}%`;
  return (
    <Section
      title="Existing coverage and overlap"
      description={`${covered} of ${capabilities.length} capabilities have existing technology recorded. Coverage and utilization are as recorded on each technology.`}
    >
      <DataTable caption="Existing technology coverage by capability">
        <thead>
          <tr>
            <Th className="w-[34%]">Capability</Th>
            <Th>Existing technology (coverage · utilization)</Th>
            <Th className="w-48">Planning note</Th>
          </tr>
        </thead>
        <tbody>
          {capabilities.map((c) => {
            const tools = existing.filter((t) =>
              (t.values.capabilityIds as string[]).includes(c.id),
            );
            const name = c.label;
            return (
              <Tr key={c.id}>
                <RowHeader>{name}</RowHeader>
                <Td>
                  {tools.length ? (
                    <ul className="flex flex-wrap gap-1.5">
                      {tools.map((t) => (
                        <li
                          key={t.id}
                          className="rounded-sm border border-hairline bg-muted/40 px-1.5 py-0.5 text-meta"
                        >
                          <span className="font-medium">
                            {String(t.values.title)}
                          </span>
                          <span className="ml-1.5 text-muted-foreground tabular">
                            coverage {pctText(t.values.coveragePercent)} ·
                            utilization {pctText(t.values.utilizationPercent)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-meta text-subtle-foreground">
                      No existing technology recorded
                    </span>
                  )}
                </Td>
                <Td>
                  {tools.length > 1 ? (
                    <Badge tone="caution">
                      Review overlap before acquisition
                    </Badge>
                  ) : tools.length === 0 ? (
                    <span className="text-meta text-muted-foreground">
                      Coverage gap
                    </span>
                  ) : (
                    <span className="text-meta text-subtle-foreground">—</span>
                  )}
                </Td>
              </Tr>
            );
          })}
        </tbody>
      </DataTable>
    </Section>
  );
}

const detailLabels: Record<string, string> = {
  capabilityIds: "Capabilities",
  functionId: "Team",
  ownerId: "Accountable person",
  accountableTitle: "Accountable title",
  positionIds: "Positions",
  requirementIds: "Requirement drivers",
  issueIds: "Deficiencies addressed",
  initiativeIds: "Initiatives",
  objectiveIds: "Business objectives",
  technologyIds: "Technology",
  dependencyIds: "Depends on",
  alternativeIds: "Alternatives compared",
  responsibilityIds: "Responsibilities",
};
const detailLabel = (key: string) =>
  detailLabels[key] ??
  humanize(key)
    .replace(/ ids?$/, "")
    .trim();

/** Every stored field in planner terms: linked records by name, never database keys. */
function RowDetails({ row, data }: { row: PlanningRow; data: PlanningData }) {
  const names = new Map(
    [
      ...data.options.capabilities,
      ...data.options.people,
      ...data.options.positions,
      ...data.options.objectives,
      ...data.options.functions,
      ...data.options.requirements,
      ...data.rows.map((x) => ({ id: x.id, label: String(x.values.title) })),
    ].map((o) => [o.id, o.label]),
  );
  const name = (id: string) => names.get(id) ?? "Unknown record";
  const isLink = (key: string) => /Ids?$/.test(key);
  function show(key: string, value: FieldValue) {
    if (Array.isArray(value))
      return value.length ? (
        <ul className="space-y-0.5">
          {value.map((entry) =>
            typeof entry === "string" ? (
              <li key={entry}>{name(entry)}</li>
            ) : (
              <li key={entry.name}>{entry.name}</li>
            ),
          )}
        </ul>
      ) : (
        "None linked"
      );
    if (value === null || value === "")
      return key === "ownerId" ? "Unassigned" : "Not recorded";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (isLink(key)) return name(String(value));
    if (typeof value === "number") return String(value);
    if (/Date$/.test(key) || /\s/.test(value)) return value;
    return /^[a-z]+(-[a-z]+)*$/.test(value) ? humanize(value) : value;
  }
  return (
    <details className="group">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
        Details and relationships
      </summary>
      <dl className="mt-2 grid grid-cols-[minmax(120px,auto)_1fr] gap-x-4 gap-y-1 rounded-md border border-hairline bg-muted/30 p-3">
        {Object.entries(row.values)
          .filter(([k]) => !["title", "description"].includes(k))
          .map(([key, value]) => (
            <div key={key} className="contents">
              <dt className="text-muted-foreground">{detailLabel(key)}</dt>
              <dd className="min-w-0 break-words whitespace-pre-wrap">
                {show(key, value)}
              </dd>
            </div>
          ))}
      </dl>
    </details>
  );
}

function Uplifts({
  row,
  data,
  canEdit,
  onSaved,
}: {
  row: PlanningRow;
  data: PlanningData;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <details>
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
        Capability-specific expected uplift
      </summary>
      {row.uplifts?.map((u) => (
        <form
          className="mt-2 grid grid-cols-[1fr_120px] gap-x-3 gap-y-2 rounded-md border border-hairline bg-muted/30 p-3"
          key={u.capabilityId}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            const form = new FormData(e.currentTarget);
            try {
              const r = await fetch(`/api/planning/${row.id}/uplift`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  capabilityId: u.capabilityId,
                  uplift: Number(form.get("uplift")),
                  rationale: String(form.get("rationale")),
                  revision: row.revision,
                }),
              });
              const p = await r.json();
              if (!r.ok) throw new Error(p.error?.message ?? "Save failed");
              onSaved();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Save failed");
            } finally {
              setBusy(false);
            }
          }}
        >
          <p className="col-span-2 font-medium">
            {
              data.options.capabilities.find((c) => c.id === u.capabilityId)
                ?.label
            }
          </p>
          <label className="block text-meta">
            Uplift rationale
            <textarea
              name="rationale"
              disabled={!canEdit || busy}
              maxLength={4000}
              defaultValue={u.rationale}
              className="form-input mt-1"
            />
          </label>
          <label className="block text-meta">
            Expected uplift (levels)
            <input
              name="uplift"
              disabled={!canEdit || busy}
              required
              type="number"
              min={0}
              max={4}
              step={1}
              defaultValue={u.uplift}
              className="form-input mt-1"
            />
          </label>
          {canEdit && (
            <div className="col-span-2">
              <Button type="submit" size="sm" disabled={busy}>
                Save uplift
              </Button>
            </div>
          )}
        </form>
      ))}
      {error && (
        <p role="alert" className="mt-1 text-critical">
          {error}
        </p>
      )}
    </details>
  );
}
