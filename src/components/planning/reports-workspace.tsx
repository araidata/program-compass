"use client";
import { InitiativeLink } from "@/components/planning/initiative-link";
import { useState } from "react";
import { CompensationToggle } from "@/components/compensation-visibility";
import { useScope } from "@/components/use-scope";
import { useUrlFilters, useHydrated } from "@/components/use-url-filters";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Toolbar, ViewTabs } from "@/components/ui/toolbar";
import { ScopedLink } from "@/components/scoped-link";
import {
  buildReport,
  cellText,
  type ReportSection,
} from "@/lib/domain/reports";
import { downloadCsv } from "@/lib/domain/csv";
import type { SnapshotDataset } from "@/lib/server/snapshots";
import {
  buildPresentation,
  readableDate,
} from "@/lib/domain/report-presentation";
import { ExecutiveBoard } from "./executive-board";
import { ExecutiveAnalysis } from "./executive-analysis";
function ReportTable({ section }: { section: ReportSection }) {
  return (
    <section
      id={`report-${section.id}`}
      className="report-section overflow-x-auto rounded-lg border bg-card p-4"
    >
      <h2 className="report-heading">{section.title}</h2>
      <p className="mt-1 mb-3 text-meta text-muted-foreground">
        {section.note}
      </p>
      <table className="pc-table">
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
              {row.map((cell, k) => (
                <td
                  className={cn(
                    "whitespace-pre-wrap [overflow-wrap:anywhere]",
                    k === 0 && "min-w-36",
                  )}
                  key={k}
                >
                  {typeof cell === "object" && cell !== null ? (
                    cell.initiativeId ? (
                      <InitiativeLink
                        id={cell.initiativeId}
                        scenarioId={cell.scenarioId}
                      >
                        {cell.label}
                      </InitiativeLink>
                    ) : (
                      <ScopedLink
                        className="text-primary hover:underline"
                        href={cell.href}
                      >
                        {cell.label}
                      </ScopedLink>
                    )
                  ) : (
                    cellText(cell)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {section.rows.length === 0 && (
        <p className="mt-3 text-dense text-muted-foreground">
          No records in this scope/filter. This does not establish that
          requirements are satisfied.
        </p>
      )}
    </section>
  );
}
export function ReportsWorkspace({ data }: { data: SnapshotDataset }) {
  const [showCompensation, setShowCompensation] = useState(false);
  const scope = useScope();
  const hydrated = useHydrated();
  const { params, setFilters } = useUrlFilters();
  const strategic = params.get("pack") === "strategic";
  if (strategic)
    return (
      <div className="space-y-5">
        <div className="print-hidden">
          <ViewTabs
            label="Leadership pack"
            value="strategic"
            options={[
              { value: "executive", label: "Executive brief" },
              { value: "management", label: "Management pack" },
              { value: "strategic", label: "Strategic reports" },
            ]}
            onChange={(pack) => setFilters({ pack })}
          />
        </div>
        <ExecutiveAnalysis data={data} reporting />
      </div>
    );

  const pack = params.get("pack") === "management" ? "management" : "executive";
  const year = Number(params.get("year") ?? data.methods.values.planStartYear);
  const safeYear =
    Number.isInteger(year) && year >= 2000 && year <= 2200
      ? year
      : data.methods.values.planStartYear;
  const scenarios =
    data.finance?.rows.filter((r) => r.kind === "scenario") ?? [];
  const scenarioId =
    params.get("scenario") === "none" ? null : (params.get("scenario") ?? null);
  const report = buildReport(data, {
    showCompensation,
    scope: scope?.id ?? null,
    pack,
    year: safeYear,
    scenarioId,
  });
  const model = buildPresentation(data, {
    showCompensation,
    scope: scope?.id ?? null,
    pack: "management",
    year: safeYear,
    scenarioId,
  });
  const comparisonId = params.get("compare");
  const comparison =
    comparisonId &&
    comparisonId !== scenarioId &&
    scenarios.some((s) => s.id === comparisonId)
      ? buildPresentation(data, {
          showCompensation,
          scope: scope?.id ?? null,
          pack: "management",
          year: safeYear,
          scenarioId: comparisonId,
        })
      : null;
  const query = (params.get("search") ?? "").toLowerCase();
  const sections = query
    ? report.sections.map((s) => ({
        ...s,
        rows: s.rows.filter((r) =>
          r.some((c) => cellText(c).toLowerCase().includes(query)),
        ),
      }))
    : report.sections;
  function exportPack() {
    downloadCsv(`program-compass-${pack}-${safeYear}.csv`, [
      [
        "Pack",
        pack,
        "Scope",
        scope?.id ?? "Enterprise",
        "Year",
        safeYear,
        "Captured / generated",
        data.capturedAt,
        "Method",
        data.methods.id,
        "Filter",
        query,
      ],
      ...sections.flatMap((s) => [
        [s.title],
        [s.note],
        s.columns,
        ...s.rows.map((r) => r.map(cellText)),
        [],
      ]),
    ]);
  }
  return (
    <div
      className={`space-y-5 ${pack === "management" ? "management-book" : "executive-book"}`}
    >
      <fieldset
        disabled={!hydrated}
        className="report-toolbar print-hidden min-w-0 space-y-3"
      >
        <CompensationToggle
          visible={showCompensation}
          onChange={setShowCompensation}
        />
        <Toolbar
          actions={
            <>
              <Button variant="outline" size="sm" onClick={exportPack}>
                <Download aria-hidden="true" />
                Export report CSV
              </Button>
              <Button size="sm" onClick={() => window.print()}>
                <Printer aria-hidden="true" />
                Print leadership pack
              </Button>
            </>
          }
        >
          <ViewTabs
            label="Leadership pack"
            value={pack}
            options={[
              { value: "executive", label: "Executive brief" },
              { value: "management", label: "Management pack" },
              { value: "strategic", label: "Strategic reports" },
            ]}
            onChange={(v) => setFilters({ pack: v })}
          />
        </Toolbar>
        <div className="flex flex-wrap items-end gap-3 [&_label]:text-meta [&_label]:text-muted-foreground">
          <label>
            Funding scenario
            <select
              className="form-input mt-1 w-64"
              value={scenarioId ?? "none"}
              onChange={(e) => setFilters({ scenario: e.target.value })}
            >
              <option value="none">Enterprise plan</option>
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {String(s.values.title)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Compare scenario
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
          <label>
            Planning year
            <input
              className="form-input mt-1 w-24 tabular"
              type="number"
              min="2000"
              max="2200"
              value={safeYear}
              onChange={(e) => setFilters({ year: e.target.value })}
            />
          </label>
          <label>
            Filter detail rows
            <input
              className="form-input mt-1 w-56"
              value={query}
              onChange={(e) => setFilters({ search: e.target.value })}
            />
          </label>
        </div>
      </fieldset>
      {pack === "executive" ? (
        <>
          <nav
            aria-label="Executive report sections"
            className="board-section-links print-hidden"
          >
            {[
              "Decision brief",
              "Domain priorities",
              "Delivery plan",
              "Investment",
              "Resources",
              "Conditions",
            ].map((title, i) => (
              <a key={title} href={`#board-${i + 1}`}>
                {title}
              </a>
            ))}
          </nav>
          {query && (
            <p className="report-screen-only text-muted-foreground">
              Detail filtering applies to CSV and the management pack. The
              six-page executive brief retains complete scope summaries.
            </p>
          )}
          <ExecutiveBoard
            model={model}
            comparison={comparison}
            scope={scope?.name ?? "Enterprise"}
            capturedAt={data.capturedAt}
          />
        </>
      ) : (
        <>
          <div className="rounded-lg border bg-card p-5">
            <h2 className="text-section">
              Management leadership planning pack
            </h2>
            <p className="mt-0.5 text-dense text-muted-foreground">
              {scope?.name ?? "Enterprise"} · Year {safeYear} ·{" "}
              {readableDate(data.capturedAt)}
            </p>
            <details className="mt-3 text-meta text-muted-foreground">
              <summary className="cursor-pointer">
                Source and method details
              </summary>
              <p>
                Captured/generated UTC: {data.capturedAt} · Method{" "}
                {data.methods.id}
              </p>
            </details>
            <p className="mt-2 text-meta text-muted-foreground">
              Filter: {query || "All detail rows"}. Summary totals cover the
              selected pillar/Enterprise; text search filters detail rows only.
              Financial sections show the full scenario ledger, including
              personnel inside its planning boundary. Source links lead to the
              same cycle when one is selected. Missing historical modules are
              disclosed.
            </p>
            {Object.entries(report.completeModules)
              .filter(([, present]) => !present)
              .map(([name]) => (
                <p key={name} className="mt-1">
                  Module absent from this capture: {name}. Current-day data was
                  not substituted.
                </p>
              ))}
          </div>
          <nav
            aria-label="Report sections"
            className="print-hidden flex flex-wrap gap-x-4 gap-y-1 text-dense"
          >
            {sections.map((s) => (
              <a
                className="text-primary hover:underline"
                key={s.id}
                href={`#report-${s.id}`}
              >
                {s.title}
              </a>
            ))}
          </nav>
          {sections.map((s) => (
            <ReportTable section={s} key={s.id} />
          ))}
          <p className="text-meta text-muted-foreground">
            Program Compass strategic planning · {data.capturedAt} · {pack} pack
            · {scope?.name ?? "Enterprise"}. Source observations, estimates,
            dates and unknowns retain their distinct meaning.
          </p>
        </>
      )}
    </div>
  );
}
