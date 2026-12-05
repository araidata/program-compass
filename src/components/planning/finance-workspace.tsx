"use client";
import { MAX_LEVEL } from "@/lib/domain/maturity";
import { CompensationToggle } from "@/components/compensation-visibility";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActions } from "@/components/ui/row-actions";
import { Badge } from "@/components/ui/badge";
import { Metric, MetricStrip } from "@/components/ui/metric";
import { Section } from "@/components/ui/section";
import { EmptyState, InlineNotice } from "@/components/ui/states";
import { DataTable, RowHeader, Td, Th, Tr } from "@/components/ui/table";
import {
  FilterSelect,
  SearchField,
  Toolbar,
  ViewTabs,
} from "@/components/ui/toolbar";
import { humanize } from "@/lib/presentation/labels";
import { cn } from "@/lib/utils";
import { RecordEditor, editorTitle, type RecordDraft } from "./record-editor";
import { RecordHistory } from "./record-history";
import { PlanBuilder } from "./plan-builder";
import { InvestmentChart } from "@/components/analytics/decision-charts";
import { investmentYears } from "@/lib/domain/report-presentation";
import { financeFields, newFinanceDraft } from "./finance-fields";
import { useMethods } from "./method-provider";
import { useHistorical } from "./historical-provider";
import { useUrlFilters, useHydrated } from "@/components/use-url-filters";
import { downloadCsv } from "@/lib/domain/csv";
import {
  scenarioReport,
  type FinanceData,
  type FinanceKind,
  type FinanceRow,
  type CostLine,
  type ResolvedCostLine,
} from "@/lib/domain/finance";
import type { PlanningData } from "@/lib/domain/planning";
import type { WorkforceData } from "@/lib/domain/workforce";
import type { CapabilityView } from "@/lib/domain/capabilities";
const models = {
  scenario: "planningScenario",
  item: "scenarioItem",
  target: "annualCapabilityTarget",
  budget: "scenarioBudget",
  cost: "financialCost",
};
export function FinanceWorkspace({
  initial,
  planning,
  workforce,
  capabilities,
  canEdit,
}: {
  initial: FinanceData;
  planning: PlanningData;
  workforce: WorkforceData;
  capabilities: CapabilityView[];
  canEdit: boolean;
}) {
  const [showCompensation, setShowCompensation] = useState(false);
  const [data, setData] = useState(initial);
  const [draft, setDraft] = useState<RecordDraft | null>(null);
  const [status, setStatus] = useState("");
  const router = useRouter();
  const methods = useMethods();
  const historical = useHistorical();
  const hydrated = useHydrated();
  const { params, setFilters } = useUrlFilters();
  const scenarios = data.rows.filter((r) => r.kind === "scenario");
  const selected =
    scenarios.find((r) => r.id === params.get("scenario")) ??
    scenarios.find((r) => r.values.active && r.values.isDefault) ??
    scenarios.find((r) => r.values.active) ??
    scenarios[0];
  const compare = scenarios.find((r) => r.id === params.get("compare"));
  const query = (params.get("search") ?? "").toLowerCase();
  const view = params.get("view") ?? "plan";
  const report = selected
    ? scenarioReport(data, planning, workforce, capabilities, selected)
    : null;
  const comparison = compare
    ? scenarioReport(data, planning, workforce, capabilities, compare)
    : null;
  const rows = data.rows.filter(
    (r) =>
      r.kind !== "scenario" &&
      (r.kind === "cost" || r.values.scenarioId === selected?.id) &&
      `${r.values.title} ${r.values.source}`.toLowerCase().includes(query),
  );
  const edit = (r: FinanceRow) =>
    setDraft({
      kind: r.kind,
      id: r.id,
      revision: r.revision,
      values: r.values,
    });
  function editCost(line: ResolvedCostLine) {
    if (line.renewalBasis) {
      router.push(
        `/renewals?renewal=${line.renewalBasis.cycleId}${historical ? `&cycle=${historical.cycleId}` : ""}`,
      );
      return;
    }
    if (!canEdit) return;
    if (line.identity === "scenario:reported-baseline" && selected)
      return edit(selected);
    const r = data.rows.find(
      (r) => r.kind === "cost" && r.values.identity === line.identity,
    );
    if (r) return edit(r);
    const { derived, excludedPeriods, renewalBasis, ...values } = line;
    void derived;
    void excludedPeriods;
    void renewalBasis;
    setDraft({ kind: "cost", values });
  }
  async function saved(
    message = "Saved scenario planning record; shared baseline records are unchanged.",
  ) {
    setDraft(null);
    try {
      const r = await fetch("/api/finance", { cache: "no-store" });
      if (!r.ok) throw new Error();
      setData((await r.json()).data);
      setStatus(message);
      router.refresh();
    } catch {
      setStatus("Saved. Reload to refresh this view.");
    }
  }
  const deleted = () => void saved("Deleted.");
  const savedCost = (line: CostLine) =>
    line.identity === "scenario:reported-baseline"
      ? undefined
      : data.rows.find(
          (r) => r.kind === "cost" && r.values.identity === line.identity,
        );
  function add(kind: FinanceKind) {
    const draft = newFinanceDraft(
      kind,
      report?.methods ?? methods,
      selected?.id ?? "",
    );
    if (report && ["target", "budget"].includes(kind))
      draft.values.year = report.scenario.startYear;
    setDraft(draft);
  }
  function exportPlan() {
    if (!report) return;
    downloadCsv(`five-year-plan-${selected.id}.csv`, [
      [
        "Scenario",
        report.scenario.title,
        "Currency",
        report.scenario.currency,
        "Method",
        report.methods.id,
        "Fiscal start",
        report.scenario.fiscalStartMonth,
      ],
      [
        "Year",
        "Detail",
        "Known baseline",
        "Known incremental",
        "Known total",
        "Budget",
        "Incomplete lines",
      ],
      ...report.annual.map((a) => [
        a.year,
        a.detail,
        a.baseline,
        a.incremental,
        a.total,
        a.budget,
        a.missing
          .map((m) => `${m.identity}: ${m.fields.join("; ")}`)
          .join(" | "),
      ]),
      [],
      ["Constraint", "Record", "Consequence"],
      ...report.constraints.map((c) => [c.type, c.recordId, c.message]),
      [],
      [
        "Cost identity",
        "Title",
        "Category",
        "Amount",
        "Frequency",
        "Currency",
        "Start",
        "End",
        "Source",
      ],
      ...report.lines.map((l) => [
        l.identity,
        l.title,
        l.category,
        !showCompensation && l.positionId ? "Hidden" : l.amount,
        l.frequency,
        l.currency,
        l.startDate,
        l.endDate,
        l.source,
      ]),
    ]);
  }
  const link = (path: string) =>
    historical
      ? `${path}${path.includes("?") ? "&" : "?"}cycle=${historical.cycleId}`
      : path;
  if (view === "builder" && canEdit && !historical)
    return (
      <PlanBuilder
        data={data}
        planning={planning}
        workforce={workforce}
        capabilities={capabilities}
        selected={selected}
        onChange={setData}
      />
    );
  const fmt = (v: unknown) => {
    if (v === null || v === undefined || v === "") return "—";
    const n = Number(v);
    return Number.isFinite(n)
      ? n.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : String(v);
  };
  const viewLabels: Record<string, string> = {
    plan: "Plan",
    resources: "Resources",
    targets: "Targets",
    costs: "Costs",
    constraints: "Constraints",
  };
  return (
    <fieldset disabled={!hydrated} className="min-w-0 space-y-6">
      <CompensationToggle
        visible={showCompensation}
        onChange={setShowCompensation}
      />
      <Toolbar
        actions={
          <>
            {selected && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => edit(selected)}
              >
                Scenario assumptions
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={exportPlan}
              disabled={!report}
            >
              <Download aria-hidden="true" />
              Export planning CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer aria-hidden="true" />
              Print plan
            </Button>
          </>
        }
      >
        <FilterSelect
          label="Scenario"
          value={selected?.id ?? ""}
          onChange={(v) => setFilters({ scenario: v })}
          className="[&_select]:max-w-72 [&_select]:border-input [&_select]:bg-card"
        >
          <option value="">Select scenario</option>
          {scenarios.map((s) => (
            <option key={s.id} value={s.id}>
              {String(s.values.title)}
              {!s.values.active ? " (archived)" : ""}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          label="Compare with"
          value={compare?.id ?? ""}
          onChange={(v) => setFilters({ compare: v })}
        >
          <option value="">Compare with…</option>
          {scenarios
            .filter((s) => s.id !== selected?.id)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {String(s.values.title)}
              </option>
            ))}
        </FilterSelect>
        {canEdit && (
          <>
            <Button
              size="sm"
              onClick={() =>
                setFilters({ view: "builder", step: "1", scenario: "new" })
              }
            >
              <Plus aria-hidden="true" />
              Create three-year plan
            </Button>
            <Button variant="outline" size="sm" onClick={() => add("scenario")}>
              Add scenario
            </Button>
            {selected && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setFilters({
                    view: "builder",
                    step: "1",
                    scenario: selected.id,
                  })
                }
              >
                Continue guided plan
              </Button>
            )}
          </>
        )}
        <p
          role="status"
          aria-live="polite"
          className="text-dense text-positive"
        >
          {status}
        </p>
      </Toolbar>
      {!report ? (
        <EmptyState
          title="No funding scenario yet"
          description="Create a scenario to compare funding options, such as current budget, minimum requirements or target maturity. Add budgets and choose which improvements, positions and technology it includes."
        />
      ) : (
        <>
          <section className="space-y-4">
            <div className="flex items-start justify-between gap-6">
              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone="neutral">{humanize(report.scenario.kind)}</Badge>
                  <Badge tone="muted">
                    {humanize(report.scenario.evidenceStatus ?? "proposed")}
                  </Badge>
                  {report.scenario.conditional && (
                    <Badge tone="caution">Conditional alternative</Badge>
                  )}
                </div>
                <h2 className="text-section">{report.scenario.title}</h2>
                <p className="mt-0.5 text-dense text-muted-foreground">
                  {report.scenario.startYear}–{report.scenario.startYear + 4} ·{" "}
                  {report.scenario.currency} · fiscal month{" "}
                  {report.scenario.fiscalStartMonth} · Assumption version{" "}
                  {report.methods.id} ·{" "}
                  {report.methods.provisional
                    ? "Provisional"
                    : "Organization approved"}{" "}
                  · {report.methods.basis}
                </p>
              </div>
            </div>
            <MetricStrip columns={4}>
              <Metric
                label={
                  report.complete
                    ? "Five-year total"
                    : "Five-year known subtotal (incomplete)"
                }
                value={fmt(report.cumulative)}
                unit={report.scenario.currency}
              />
              <Metric
                label="Remaining capability deficiencies"
                value={report.remainingDeficiencies.length}
              />
              <Metric
                label="Years over budget"
                value={report.annual.filter((a) => a.overBudget).length}
                detail={`of ${report.annual.length}`}
              />
              <Metric
                label="Constraints / warnings"
                value={report.constraints.length}
                onSelect={() => setFilters({ view: "constraints" })}
                active={view === "constraints"}
              />
            </MetricStrip>
            <details className="pc-disclosure [overflow-wrap:anywhere]">
              <summary>Cost scope, sources and exclusions</summary>
              <p className="mt-2 text-dense whitespace-pre-line text-muted-foreground">
                {report.scenario.source}
              </p>
              {report.scenario.baselineSource && (
                <p className="mt-2 text-dense text-muted-foreground">
                  {report.scenario.baselineSource}
                </p>
              )}
            </details>
            <p className="text-meta text-muted-foreground">
              Enterprise financial scope · Five years with detailed years 1–3
              and directional years 4–5. Scenario membership changes
              inclusion/timing only; assessed maturity and shared resource
              estimates stay unchanged. Unknown costs produce incomplete known
              subtotals, never an assumed zero. No automatic currency conversion
              or optimization.
            </p>
          </section>

          <Toolbar
            actions={
              canEdit ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => add("item")}
                  >
                    Include / defer resource
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => add("target")}
                  >
                    Add annual target
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => add("budget")}
                  >
                    Set annual budget
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => add("cost")}
                  >
                    Add distinct cost / savings
                  </Button>
                </>
              ) : null
            }
          >
            <ViewTabs
              mode="toggle"
              label="Plan view"
              value={view in viewLabels ? view : "plan"}
              options={Object.entries(viewLabels).map(([value, label]) => ({
                value,
                label,
              }))}
              onChange={(v) => setFilters({ view: v })}
            />
            <SearchField
              label="Filter displayed records"
              value={params.get("search") ?? ""}
              onChange={(v) => setFilters({ search: v })}
              placeholder="Filter records"
            />
          </Toolbar>

          {view === "plan" && report.lines.length > 0 && (
            <Section
              title="Funding the next five years"
              description="Investment composition by year; budget shown where supplied."
            >
              <div className="max-w-4xl rounded-lg border bg-card p-4">
                <InvestmentChart
                  years={investmentYears(report)}
                  currency={report.scenario.currency}
                />
              </div>
            </Section>
          )}
          <Section
            title="Annual finances"
            description="Decimal arithmetic, calendar-month proration and anniversary escalation. Each line is rounded annually to cents; totals reconcile to the displayed lines."
          >
            <DataTable caption="Annual finances">
              <thead>
                <tr>
                  <Th>Year</Th>
                  <Th align="right">Baseline</Th>
                  <Th align="right">Incremental / savings</Th>
                  <Th align="right">Scenario total</Th>
                  <Th align="right">Budget</Th>
                  <Th>Input status</Th>
                  {comparison && (
                    <Th align="right">
                      {comparison.scenario.title} (
                      {comparison.scenario.currency})
                    </Th>
                  )}
                </tr>
              </thead>
              <tbody>
                {report.annual.map((a, i) => (
                  <Tr key={a.year}>
                    <RowHeader className="whitespace-nowrap">
                      <span className="font-medium tabular">{a.year}</span>{" "}
                      <span className="text-meta text-muted-foreground">
                        · {a.detail}
                      </span>
                    </RowHeader>
                    <Td align="right">{fmt(a.baseline)}</Td>
                    <Td align="right">{fmt(a.incremental)}</Td>
                    <Td align="right" className="font-medium">
                      {fmt(a.total)}
                    </Td>
                    <Td align="right">
                      {a.budget != null ? (
                        fmt(a.budget)
                      ) : (
                        <span className="text-subtle-foreground">
                          Not supplied
                        </span>
                      )}
                      {a.overBudget ? (
                        <Badge tone="critical" className="ml-2">
                          Exceeded
                        </Badge>
                      ) : null}
                    </Td>
                    <Td>
                      {a.missing.length ? (
                        <span className="text-caution">
                          {a.missing.length} incomplete lines
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          Complete inputs
                        </span>
                      )}
                    </Td>
                    {comparison && (
                      <Td align="right">
                        {comparison.annual[i].year}:{" "}
                        {fmt(comparison.annual[i].total)}
                        {comparison.annual[i].missing.length
                          ? " · incomplete"
                          : ""}
                      </Td>
                    )}
                  </Tr>
                ))}
              </tbody>
            </DataTable>
          </Section>
          {view === "costs" ? (
            <Section
              title="Unique cost identities"
              description="Primary lines derive from shared positions, technology and improvements. Financial overrides replace that identity once; they do not duplicate the underlying amount. Additional lines require a distinct sourced identity. Unselected proposals are shown for review and excluded from totals."
            >
              <DataTable caption="Unique cost identities">
                <thead>
                  <tr>
                    <Th className="w-[28%]">Identity / source</Th>
                    <Th>Amount</Th>
                    <Th>Timing / baseline</Th>
                    {report.annual.map((a) => (
                      <Th key={a.year} align="right">
                        {a.year}
                      </Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.lines
                    .filter((l) =>
                      `${l.title} ${l.identity}`.toLowerCase().includes(query),
                    )
                    .map((l) => (
                      <Tr key={l.identity}>
                        <Td>
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              className="text-left font-medium text-foreground hover:text-primary hover:underline"
                              onClick={() => editCost(l)}
                            >
                              {l.title}
                            </button>
                            {canEdit &&
                              !l.renewalBasis &&
                              (() => {
                                const r = savedCost(l);
                                return (
                                  <RowActions
                                    name={l.title}
                                    onEdit={() => editCost(l)}
                                    url={r ? `/api/finance/${r.id}` : undefined}
                                    body={
                                      r
                                        ? { kind: "cost", revision: r.revision }
                                        : undefined
                                    }
                                    warning={
                                      l.derived
                                        ? "The shared resource estimate is used again."
                                        : undefined
                                    }
                                    onDeleted={deleted}
                                  />
                                );
                              })()}
                          </div>
                          <p className="text-meta break-all text-muted-foreground">
                            {l.identity} ·{" "}
                            {l.derived
                              ? "Shared resource estimate"
                              : "Financial override / distinct line"}
                          </p>
                          <p className="text-meta text-subtle-foreground">
                            {l.source}
                          </p>
                        </Td>
                        <Td className="min-w-24">
                          {!showCompensation && l.positionId
                            ? "Hidden"
                            : `${l.amount ?? "Unknown"} ${l.currency} / ${l.frequency}`}
                          {l.saving ? " savings" : ""}
                        </Td>
                        <Td className="text-meta">
                          {l.startDate ?? "Unscheduled"} →{" "}
                          {l.endDate ?? "ongoing"} ·{" "}
                          {l.baseline ? "Baseline" : "Incremental"}
                        </Td>
                        {report.annual.map((a) => {
                          const d = a.details.find(
                            (d) => d.identity === l.identity,
                          );
                          return (
                            <Td
                              key={a.year}
                              align="right"
                              className={cn(!d && "text-subtle-foreground")}
                            >
                              {!showCompensation && l.positionId
                                ? "Hidden"
                                : d
                                  ? (d.total ?? "Incomplete")
                                  : "Not included"}
                            </Td>
                          );
                        })}
                      </Tr>
                    ))}
                </tbody>
              </DataTable>
            </Section>
          ) : view === "constraints" ? (
            <Section
              title="Infeasibility, incomplete inputs and unfunded requirements"
              description="Constraints remain explicit; funding limits do not silently remove mandatory requirements or dependencies."
            >
              {report.constraints.length ? (
                <ul className="divide-y divide-hairline rounded-lg border bg-card">
                  {report.constraints.map((c, i) => (
                    <li
                      key={`${c.type}-${c.recordId}-${i}`}
                      className="flex gap-3 px-4 py-2.5 text-dense"
                    >
                      <Badge tone="caution" className="shrink-0">
                        {humanize(c.type)}
                      </Badge>
                      <span>{c.message}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-dense text-muted-foreground">
                  No constraints recorded for this scenario.
                </p>
              )}
              <div className="mt-3 space-y-1.5">
                {report.annual.map(
                  (a) =>
                    a.missing.length > 0 && (
                      <details className="pc-disclosure" key={a.year}>
                        <summary>{a.year} missing cost inputs</summary>
                        {a.missing.map((m) => (
                          <p
                            className="mt-1 text-dense text-muted-foreground"
                            key={m.identity}
                          >
                            {m.title} ({m.identity}): {m.fields.join(", ")}
                          </p>
                        ))}
                      </details>
                    ),
                )}
              </div>
            </Section>
          ) : view === "resources" ? (
            <div className="space-y-8">
              <Section title="Scenario inclusion and timing">
                <ul className="divide-y divide-hairline rounded-lg border bg-card">
                  {rows
                    .filter((r) => r.kind === "item")
                    .map((r) => (
                      <li
                        className="flex items-start gap-3 px-4 py-2.5"
                        key={r.id}
                      >
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            className="text-left font-medium text-foreground hover:text-primary hover:underline"
                            onClick={() => edit(r)}
                          >
                            {String(r.values.title)}
                          </button>
                          <p className="text-meta text-muted-foreground">
                            {r.values.included
                              ? "Included"
                              : "Excluded / deferred"}{" "}
                            ·{" "}
                            {String(
                              r.values.startDate ?? "shared activation date",
                            )}{" "}
                            →{" "}
                            {String(r.values.endDate ?? "shared end / ongoing")}{" "}
                            · Consequence: {String(r.values.deferral)}
                          </p>
                        </div>
                        {canEdit && (
                          <RowActions
                            name={String(r.values.title)}
                            onEdit={() => edit(r)}
                            url={`/api/finance/${r.id}`}
                            body={{ kind: r.kind, revision: r.revision }}
                            onDeleted={deleted}
                          />
                        )}
                      </li>
                    ))}
                </ul>
              </Section>
              <Section title="Shared improvement schedule">
                <ul className="divide-y divide-hairline rounded-lg border bg-card">
                  {report.planningRows
                    .filter((r) => r.kind === "initiative")
                    .map((r) => (
                      <li className="px-4 py-2.5 text-dense" key={r.id}>
                        <Link
                          className="font-medium hover:underline"
                          href={link(
                            `/roadmap?search=${encodeURIComponent(String(r.values.title))}`,
                          )}
                        >
                          {String(r.values.title)}
                        </Link>{" "}
                        <span className="text-meta text-muted-foreground">
                          · {humanize(r.values.investmentState)} /{" "}
                          {humanize(r.values.status)} ·{" "}
                          {String(r.values.startDate ?? "undated")} →{" "}
                          {String(r.values.endDate ?? "undated")}
                        </span>
                      </li>
                    ))}
                </ul>
              </Section>
            </div>
          ) : (
            <Section
              title="Annual capability targets and projected deficiencies"
              description={`Actual observations never change from improvement completion. Projection uses the strongest uplift eligible under the scenario method version, capped at ${report.methods.values.projectionCap ?? MAX_LEVEL}; unknown actual maturity remains unknown.`}
            >
              <DataTable caption="Annual capability targets">
                <thead>
                  <tr>
                    <Th className="w-[30%]">Capability</Th>
                    <Th align="right">Actual</Th>
                    {report.annual.map((a) => (
                      <Th key={a.year} align="center">
                        {a.year}
                        <span className="block font-normal text-subtle-foreground">
                          projected → target
                        </span>
                      </Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {capabilities
                    .filter(
                      (c) =>
                        c.applicable &&
                        `${c.code} ${c.name}`.toLowerCase().includes(query),
                    )
                    .map((c) => (
                      <Tr key={c.id}>
                        <RowHeader>
                          <Link
                            className="hover:underline"
                            href={link(`/capabilities?topic=${c.id}`)}
                          >
                            {c.name}
                          </Link>
                        </RowHeader>
                        <Td align="right">{c.currentLevel ?? "Unknown"}</Td>
                        {report.annual.map((a) => {
                          const g = a.gaps.find((g) => g.id === c.id)!;
                          const t = rows.find(
                            (r) =>
                              r.kind === "target" &&
                              r.values.capabilityId === c.id &&
                              r.values.year === a.year,
                          );
                          const gap =
                            g.target !== null &&
                            (g.projected === null || g.projected < g.target);
                          const text = `${g.projected ?? "?"} → ${g.target ?? "?"}`;
                          return (
                            <Td
                              key={a.year}
                              align="center"
                              className={cn(
                                "whitespace-nowrap",
                                gap && "bg-caution-subtle/60",
                              )}
                            >
                              {t ? (
                                <button
                                  type="button"
                                  className="text-primary hover:underline"
                                  onClick={() => edit(t)}
                                >
                                  {text}
                                </button>
                              ) : (
                                <span>{text}</span>
                              )}
                              {gap ? (
                                <span className="ml-1 text-meta text-caution">
                                  · gap
                                </span>
                              ) : null}
                            </Td>
                          );
                        })}
                      </Tr>
                    ))}
                </tbody>
              </DataTable>
            </Section>
          )}
          {view !== "constraints" && report.constraints.length > 0 && (
            <InlineNotice tone="caution">
              {report.constraints.length} constraints / missing-input warnings.
              Open Constraints to review dependency, deadline, funding and
              completeness problems.
            </InlineNotice>
          )}
          <details className="pc-disclosure">
            <summary>
              Saved annual budgets, targets and financial records
            </summary>
            <ul className="mt-2 space-y-1">
              {rows
                .filter((r) => r.kind !== "item")
                .map((r) => (
                  <li
                    className="flex items-center justify-between gap-3 text-dense"
                    key={r.id}
                  >
                    <button
                      type="button"
                      className="text-left text-primary hover:underline"
                      onClick={() => edit(r)}
                    >
                      {r.kind} · {String(r.values.title)}
                    </button>
                    {canEdit && (
                      <RowActions
                        name={String(r.values.title)}
                        onEdit={() => edit(r)}
                        url={`/api/finance/${r.id}`}
                        body={{ kind: r.kind, revision: r.revision }}
                        onDeleted={deleted}
                      />
                    )}
                  </li>
                ))}
            </ul>
          </details>
        </>
      )}
      {draft && (
        <RecordEditor
          key={draft.id ?? draft.kind}
          draft={draft}
          fields={financeFields(
            draft.kind as FinanceKind,
            data,
            planning,
            workforce,
          )}
          title={editorTitle(draft.kind, !!draft.id)}
          endpoint="/api/finance"
          hideCompensation={!showCompensation}
          readOnly={!canEdit}
          onDeleted={deleted}
          onClose={() => setDraft(null)}
          onSaved={() => void saved()}
        >
          <CompensationToggle
            visible={showCompensation}
            onChange={setShowCompensation}
          />
          {draft.id && (
            <RecordHistory
              hideDetails={!showCompensation && draft.kind === "cost"}
              entityType={models[draft.kind as FinanceKind]}
              id={draft.id}
              endpoint={`/api/finance/${draft.id}/history`}
            />
          )}
        </RecordEditor>
      )}
    </fieldset>
  );
}
