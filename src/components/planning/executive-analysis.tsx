"use client";
import { scenarioHorizon } from "@/lib/domain/scenario-assumptions";
import { useMemo, useState } from "react";
import type { SnapshotDataset } from "@/lib/server/snapshots";
import {
  executiveReport,
  executiveComparison,
  strategicPresets,
  presetSections,
  type StrategicPreset,
} from "@/lib/domain/executive-report";
import { cellText, type ReportSection } from "@/lib/domain/reports";
import { downloadCsv } from "@/lib/domain/csv";
import { mean } from "@/lib/domain/capabilities";
import { useScope } from "@/components/use-scope";
import { useHydrated, useUrlFilters } from "@/components/use-url-filters";
import { ScopedLink } from "@/components/scoped-link";
import { Section } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import { TrendLine } from "@/components/analytics/visuals";
import { InitiativeTimeline } from "@/components/analytics/decision-charts";
import { ViewTabs } from "@/components/ui/toolbar";
import { CompensationToggle } from "@/components/compensation-visibility";

export function StrategicTable({ section }: { section: ReportSection }) {
  return (
    <section
      id={`strategic-${section.id}`}
      className="report-section min-w-0 overflow-x-auto rounded-lg border bg-card p-4"
    >
      <h2 className="report-heading text-section">{section.title}</h2>
      <p className="my-2 text-meta text-muted-foreground">{section.note}</p>
      <table className="pc-table">
        {section.id === "forecast" && (
          <colgroup>
            {section.columns.map((c, i) => (
              <col
                key={c}
                style={{
                  width: `${i === 0 ? 22 : i === section.columns.length - 1 ? 24 : i === section.columns.length - 2 ? 12 : 42 / (section.columns.length - 3)}%`,
                }}
              />
            ))}
          </colgroup>
        )}
        <thead>
          <tr>
            {section.columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {section.rows.map((row, i) => (
            <tr key={i}>
              {row.map((c, j) => (
                <td
                  key={j}
                  className="whitespace-pre-wrap [overflow-wrap:anywhere]"
                >
                  {typeof c === "object" && c !== null ? (
                    <ScopedLink
                      className="text-link hover:underline"
                      href={c.href}
                    >
                      {c.label}
                    </ScopedLink>
                  ) : (
                    cellText(c)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!section.rows.length && (
        <p className="mt-3 text-dense text-muted-foreground">
          Information unavailable or no records in the selected context. This
          does not establish absence of demand, costs or constraints.
        </p>
      )}
    </section>
  );
}

/** Shared executive presentation inside Overview and the existing report workspace. */
export function ExecutiveAnalysis({
  data,
  reporting = false,
}: {
  data: SnapshotDataset;
  reporting?: boolean;
}) {
  const scope = useScope(),
    hydrated = useHydrated();
  const { params, setFilters } = useUrlFilters();
  const [showCompensation, setShowCompensation] = useState(false);
  const [narrative, setNarrative] = useState("");
  const [title, setTitle] = useState("");
  const [omitted, setOmitted] = useState<string[]>([]);
  const scenarios =
    data.finance?.rows.filter((r) => r.kind === "scenario") ?? [];
  const rawScenario = params.get("scenario");
  const selectedScenarioId =
    rawScenario === "none"
      ? null
      : rawScenario
        ? (scenarios.find((s) => s.id === rawScenario)?.id ?? null)
        : null;
  const scenarioId =
    selectedScenarioId === null ? null : String(selectedScenarioId);
  const preset = (
    Object.hasOwn(strategicPresets, params.get("preset") ?? "")
      ? params.get("preset")
      : "summary"
  ) as StrategicPreset;
  const rawHorizon = Number(params.get("horizon"));
  const requestedHorizon =
    preset === "three"
      ? 3
      : preset === "five"
        ? 5
        : Number.isInteger(rawHorizon) && rawHorizon >= 1 && rawHorizon <= 5
          ? rawHorizon
          : 3;
  const selectedScenario = scenarios.find((s) => s.id === scenarioId);
  const duration = selectedScenario
    ? scenarioHorizon(selectedScenario.values)
    : 5;
  const horizon = Math.min(requestedHorizon, duration);
  const rawYear = Number(
    params.get("year") ?? data.methods.values.planStartYear,
  );
  const year =
    Number.isInteger(rawYear) && rawYear >= 2000 && rawYear <= 2200
      ? rawYear
      : data.methods.values.planStartYear;
  const selectedComparisonId =
    scenarios.find((s) => s.id === params.get("compare") && s.id !== scenarioId)
      ?.id ?? null;
  const comparisonId =
    selectedComparisonId === null ? null : String(selectedComparisonId);
  const scopeId = scope?.id ?? null;
  const result = useMemo(
    () =>
      executiveReport(data, {
        scope: scopeId,
        scenarioId,
        horizon,
        year,
        showCompensation,
      }),
    [data, scopeId, scenarioId, horizon, year, showCompensation],
  );
  const comparison = useMemo(
    () =>
      comparisonId
        ? executiveReport(data, {
            scope: scopeId,
            scenarioId: comparisonId,
            horizon,
            year,
            showCompensation,
          })
        : null,
    [data, scopeId, comparisonId, horizon, year, showCompensation],
  );
  const history = !!params.get("cycle");
  const model = result.model;
  const projection = result.projection;
  const points = [
    {
      label: history ? "Assessed in capture" : "Assessed now",
      value: model.summary.averageCurrent,
    },
    ...Array.from({ length: horizon }, (_, i) => ({
      label: `${model.startYear + i}`,
      projected: true,
      value: projection
        ? mean(
            result.capabilities
              .map((c) => c.years[i]?.projected ?? null)
              .filter((n): n is number => n !== null),
          )
        : null,
    })),
  ];
  const query = (params.get("maturitySearch") ?? "").toLowerCase();
  const status = params.get("maturityStatus") ?? "";
  const sort = params.get("maturitySort") ?? "capability";
  const owner = params.get("maturityOwner") ?? "";
  const maturity = result.sections.find((s) => s.id === "forecast")!;
  const maturityRows = result.capabilities
    .map((c, i) => ({
      c,
      row: maturity.rows[i],
      owner:
        data.capabilities.find((a) => a.id === c.id)?.ownerPositionTitle ??
        data.capabilities.find((a) => a.id === c.id)?.accountableFunctionName ??
        "Unassigned",
    }))
    .filter(({ c, owner: responsible }) => {
      const value = c.years[horizon - 1]?.projected;
      const incomplete =
        c.actual === null ||
        !c.outcomes.length ||
        c.unmapped > 0 ||
        c.outcomes.some((o) => !o.date);
      return (
        (!query || `${c.code} ${c.name}`.toLowerCase().includes(query)) &&
        (!owner || responsible === owner) &&
        (!status ||
          (status === "insufficient"
            ? incomplete
            : status === "below"
              ? value !== null && c.target !== null && value < c.target
              : status === "exceeds"
                ? value !== null && c.target !== null && value > c.target
                : value !== null && c.target !== null && value >= c.target))
      );
    })
    .sort((a, b) => {
      const key = (v: typeof a) =>
        sort === "current"
          ? v.c.actual
          : sort === "target"
            ? v.c.target
            : sort === "projected"
              ? v.c.years[horizon - 1]?.projected
              : v.c.years[horizon - 1]?.gap;
      return sort === "capability"
        ? a.c.name.localeCompare(b.c.name)
        : (key(b) ?? -1) - (key(a) ?? -1) || a.c.name.localeCompare(b.c.name);
    });
  const sections = [
    ...result.sections.filter((s) => s.id !== "forecast"),
    {
      ...maturity,
      rows: maturityRows.map(({ row, owner }) => [
        {
          ...(row[0] as { label: string; href: string }),
          label: `${cellText(row[0])}\n${owner}`,
        },
        ...row.slice(1),
      ]),
    },
    ...(comparison ? [executiveComparison(result, comparison, horizon)] : []),
  ];
  const views = {
    summary: ["executive-summary", "strategic-constraints"],
    maturity: ["forecast"],
    objectives: ["objectives-executive"],
    finance: ["financial-outlook", "financial-basis"],
    resources: [
      "resources-executive",
      "resource-bottlenecks",
      "resource-demand",
      "excluded-demand",
    ],
    investments: ["investment-outcomes"],
    comparison: ["scenario-comparison"],
  };
  const view = (
    Object.hasOwn(views, params.get("executiveView") ?? "")
      ? params.get("executiveView")
      : "summary"
  ) as keyof typeof views;
  const selectedIds = reporting ? presetSections(preset) : views[view];
  const visible = selectedIds
    .map(
      (id) =>
        sections.find((s) => s.id === id) ??
        model.report.sections.find((s) => s.id === id),
    )
    .filter((s): s is ReportSection => !!s && !omitted.includes(s.id));
  const context = `${history ? "Frozen historical capture" : "Current organizational data / live scenario calculations"} · ${scope?.name ?? "Enterprise"} · ${model.title} · ${model.startYear}–${model.startYear + horizon - 1} · fiscal start month ${model.report.financial?.scenario.fiscalStartMonth ?? data.methods.values.fiscalStartMonth} · ${model.currency}`;
  const filterNote = `Maturity detail filters: ${query || "all capabilities"}; ${status || "all statuses"}; ${owner || "all owners"}. Summary totals retain full selected scope. Financial and capacity totals cover Enterprise.`;
  function exportCsv() {
    downloadCsv(`program-compass-${preset}-${model.startYear}.csv`, [
      [title || strategicPresets[preset]],
      [context],
      ["Source captured/generated UTC", data.capturedAt],
      ["Report generated UTC", new Date().toISOString()],
      [filterNote],
      ["Optional user narrative", narrative],
      ...visible.flatMap((s) => [
        [s.title],
        [s.note],
        s.columns,
        ...s.rows.map((r) => r.map(cellText)),
        [],
      ]),
    ]);
  }
  const timelineModel = {
    ...model,
    priorities: model.priorities
      .map((p) => {
        const i = result.schedule?.improvements.find((i) => i.id === p.id);
        return result.schedule
          ? { ...p, start: i?.start ?? null, end: i?.end ?? null }
          : p;
      })
      .filter((p) => p.start && p.start <= result.end),
  };
  return (
    <div className="management-book strategic-book space-y-5">
      <fieldset
        disabled={!hydrated}
        className="print-hidden flex flex-wrap items-end gap-3 [&_label]:text-meta [&_label]:text-muted-foreground"
      >
        {reporting && (
          <label>
            Strategic report
            <select
              className="form-input mt-1 w-72"
              value={preset}
              onChange={(e) => {
                setFilters({ preset: e.target.value });
                setOmitted([]);
              }}
            >
              {Object.entries(strategicPresets).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Planning context
          <select
            className="form-input mt-1 w-64"
            value={scenarioId ?? "none"}
            onChange={(e) => setFilters({ scenario: e.target.value })}
          >
            <option value="none">Authoritative enterprise plan</option>
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {String(s.values.title)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Planning horizon
          <select
            className="form-input mt-1 w-28"
            value={horizon}
            disabled={preset === "three" || preset === "five"}
            onChange={(e) => setFilters({ horizon: e.target.value })}
          >
            {Array.from({ length: duration }, (_, i) => i + 1).map((y) => (
              <option key={y} value={y}>
                {y} year{y > 1 ? "s" : ""}
              </option>
            ))}
          </select>
        </label>
        {!scenarioId && (
          <label>
            Plan start year
            <input
              className="form-input mt-1 w-24"
              type="number"
              min={2000}
              max={2200}
              value={year}
              onChange={(e) => setFilters({ year: e.target.value })}
            />
          </label>
        )}
        <label>
          Alternative scenario
          <select
            className="form-input mt-1 w-56"
            value={comparisonId ?? ""}
            onChange={(e) => setFilters({ compare: e.target.value })}
          >
            <option value="">No comparison</option>
            {scenarios
              .filter((s) => s.id !== scenarioId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {String(s.values.title)}
                </option>
              ))}
          </select>
        </label>
        {reporting ? (
          <>
            <Button variant="outline" onClick={exportCsv}>
              Export strategic CSV
            </Button>
            <Button onClick={() => window.print()}>
              Print strategic report / PDF
            </Button>
          </>
        ) : (
          <ScopedLink
            className="text-link hover:underline"
            href={`/reports?pack=strategic&scenario=${scenarioId ?? "none"}&horizon=${horizon}&year=${year}${comparisonId ? `&compare=${comparisonId}` : ""}`}
          >
            Create strategic report
          </ScopedLink>
        )}
      </fieldset>
      {reporting && (
        <details className="pc-disclosure print-hidden">
          <summary>Report title, optional narrative and sections</summary>
          <div className="space-y-3 p-4">
            <label className="block">
              Report title
              <input
                className="form-input mt-1 w-full"
                value={title}
                maxLength={200}
                placeholder={strategicPresets[preset]}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="block">
              Optional executive narrative
              <textarea
                className="form-input mt-1 w-full"
                rows={3}
                maxLength={8000}
                value={narrative}
                onChange={(e) => setNarrative(e.target.value)}
              />
            </label>
            <CompensationToggle
              visible={showCompensation}
              onChange={setShowCompensation}
            />
            <div className="flex flex-wrap gap-4">
              {selectedIds.map((id) => (
                <label key={id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!omitted.includes(id)}
                    onChange={(e) =>
                      setOmitted(
                        e.target.checked
                          ? omitted.filter((v) => v !== id)
                          : [...omitted, id],
                      )
                    }
                  />
                  {sections.find((s) => s.id === id)?.title ?? id}
                </label>
              ))}
            </div>
            <p className="text-meta text-muted-foreground">
              Report-specific text is kept for this session and exported; source
              records are unchanged.
            </p>
          </div>
        </details>
      )}
      {!reporting && (
        <div className="print-hidden">
          <ViewTabs
            label="Executive analysis"
            value={view}
            options={Object.keys(views).map((value) => ({
              value,
              label: value.charAt(0).toUpperCase() + value.slice(1),
            }))}
            onChange={(executiveView) => setFilters({ executiveView })}
          />
        </div>
      )}
      <header className="space-y-2">
        <h2 className="text-section">
          {reporting
            ? title || strategicPresets[preset]
            : "Executive planning outlook"}
        </h2>
        <p className="text-dense">{context}</p>
        {rawScenario && rawScenario !== "none" && !scenarioId && (
          <p className="text-dense text-caution">
            Requested scenario unavailable in this dataset. No alternative
            scenario was substituted.
          </p>
        )}
        <p className="text-meta text-muted-foreground">
          Report generated date (UTC): {new Date().toISOString().slice(0, 10)}.
          Source captured/generated: {data.capturedAt}. Selecting a scenario
          changes only this analysis. Authoritative dates, assessments and
          approvals remain unchanged. {filterNote}
        </p>
        {narrative && reporting && (
          <p className="whitespace-pre-wrap text-dense">
            User-authored executive narrative: {narrative}
          </p>
        )}
        {!projection && (
          <p className="text-dense text-caution">
            Calculated maturity and resource evidence is unavailable in this
            context. Select a scenario with captured schedules. Older historical
            information is retained without current-data substitution.
          </p>
        )}
      </header>
      {((!reporting && ["summary", "maturity"].includes(view)) ||
        (reporting && ["summary", "three", "five"].includes(preset))) && (
        <Section
          title={model.maturityLabel}
          description={`Overall target: ${model.summary.averageTarget?.toFixed(2) ?? "Unknown"}. Unknown baselines are excluded from the unweighted mean. Baseline-only values remain included; mapping limitations remain visible in the matrix.`}
          surface
          bodyClassName="p-4"
        >
          <TrendLine
            title="Current assessed maturity and future projected maturity; no historical trend is inferred"
            points={points}
          />
          <p className="text-meta text-muted-foreground">
            Solid point: current assessment. Dashed: {model.maturityLabel}. No
            historical assessment values are fabricated. Projection information
            insufficient for {result.insufficient} capabilities in this scope.
          </p>
        </Section>
      )}
      {(reporting || view === "maturity") && (
        <details className="pc-disclosure print-hidden">
          <summary>Capability matrix filters and sorting</summary>
          <fieldset disabled={!hydrated} className="flex flex-wrap gap-3 p-4">
            <label>
              Capability
              <input
                className="form-input"
                value={query}
                onChange={(e) => setFilters({ maturitySearch: e.target.value })}
              />
            </label>
            <label>
              Target achievement
              <select
                className="form-input"
                value={status}
                onChange={(e) => setFilters({ maturityStatus: e.target.value })}
              >
                <option value="">All statuses</option>
                <option value="met">At/above target</option>
                <option value="exceeds">Exceeds target</option>
                <option value="below">Below target</option>
                <option value="insufficient">Insufficient information</option>
              </select>
            </label>
            <label>
              Responsible team or owner
              <select
                className="form-input"
                value={owner}
                onChange={(e) => setFilters({ maturityOwner: e.target.value })}
              >
                <option value="">All owners</option>
                {[
                  ...new Set(
                    data.capabilities
                      .filter((c) => !scopeId || c.pillarKeys.includes(scopeId))
                      .map(
                        (c) =>
                          c.ownerPositionTitle ??
                          c.accountableFunctionName ??
                          "Unassigned",
                      ),
                  ),
                ]
                  .sort()
                  .map((o) => (
                    <option key={o}>{o}</option>
                  ))}
              </select>
            </label>
            <label>
              Sort maturity matrix
              <select
                className="form-input"
                value={sort}
                onChange={(e) => setFilters({ maturitySort: e.target.value })}
              >
                {["capability", "current", "target", "projected", "gap"].map(
                  (s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ),
                )}
              </select>
            </label>
          </fieldset>
        </details>
      )}
      {visible.map((s) => (
        <StrategicTable key={s.id} section={s} />
      ))}
      {(reporting ? preset === "comparison" : view === "comparison") &&
        !comparison && (
          <p>
            Select an alternative scenario to generate comparable trade-offs.
          </p>
        )}
      {((!reporting && view === "summary") ||
        (reporting && (preset === "three" || preset === "five"))) && (
        <Section
          className="strategic-roadmap"
          title="Strategic Roadmap"
          description={`${result.schedule ? "Calculated scenario dates" : "Authoritative planned dates"}; selected horizon ends ${result.end}. Open the original Roadmap for full geometry, dependencies, maturity milestones and editing.`}
          surface
          bodyClassName="p-4"
        >
          <InitiativeTimeline model={timelineModel} horizon={horizon} />
          <ScopedLink
            className="text-link hover:underline print-hidden"
            href={`/roadmap${scenarioId ? `?scenario=${scenarioId}` : ""}`}
          >
            Open original Roadmap
          </ScopedLink>
        </Section>
      )}
      <nav
        aria-label="Executive drill-down"
        className="print-hidden flex flex-wrap gap-4 text-dense"
      >
        {[
          ["/capabilities", "Capability assessment"],
          ["/objectives", "Strategic Objectives"],
          ["/workforce/planning", "Workload & capacity"],
          ["/budgets", "Budget"],
          ["/renewals", "Maintenance"],
          ["/technology", "Technology"],
          [
            `/roadmap/plan${scenarioId ? `?scenario=${scenarioId}` : ""}`,
            "Scenario Summary, Outcomes and Compare",
          ],
        ].map(([href, label]) => (
          <ScopedLink
            key={href}
            className="text-link hover:underline"
            href={href}
          >
            {label}
          </ScopedLink>
        ))}
      </nav>
    </div>
  );
}
