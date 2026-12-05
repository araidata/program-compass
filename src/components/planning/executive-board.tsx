"use client";

import type { ReactNode } from "react";
import type { ReportPresentation } from "@/lib/domain/report-presentation";
import { formatMoney, readableDate } from "@/lib/domain/report-presentation";
import { ScopedLink } from "@/components/scoped-link";
import {
  InvestmentChart,
  MaturityChart,
  InitiativeTimeline,
  TrajectoryChart,
  ChartEmpty,
  CapacityChart,
} from "@/components/analytics/decision-charts";
import { cellText } from "@/lib/domain/reports";

export function DecisionMetric({
  label,
  value,
  detail,
}: {
  label: string;
  value: ReactNode;
  detail: string;
}) {
  return (
    <div className="decision-metric">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}
function excerpt(value: string, limit = 180) {
  return value.length > limit ? value.slice(0, limit - 1) + "…" : value;
}
function BoardPage({
  model,
  index,
  title,
  scope,
  date,
  children,
}: {
  model: ReportPresentation;
  index: number;
  title: string;
  scope: string;
  date: string;
  children: ReactNode;
}) {
  return (
    <section
      className="board-page"
      id={`board-${index}`}
      aria-labelledby={`board-title-${index}`}
    >
      <header>
        <div>
          <p className="executive-kicker">Program Compass / Leadership brief</p>
          <h2 className="board-title" id={`board-title-${index}`}>
            {title}
          </h2>
        </div>
        <span>
          {scope}
          <br />
          {model.startYear}–{model.startYear + 2} strategic plan
          <br />
          {date}
        </span>
      </header>
      <div className="space-y-5">{children}</div>
      <footer>
        <span>{excerpt(model.title, 120)}</span>
        <span>
          {index} / 6 · {scope}
        </span>
      </footer>
    </section>
  );
}
function SectionExcerpt({
  model,
  id,
  limit = 5,
}: {
  model: ReportPresentation;
  id: string;
  limit?: number;
}) {
  const section = model.report.sections.find((s) => s.id === id);
  if (!section?.rows.length)
    return (
      <ChartEmpty>
        No records available for this section. Add the relevant planning inputs
        to include this analysis.
      </ChartEmpty>
    );
  if (id === "technology")
    return (
      <>
        <ul className="board-technology">
          {section.rows.slice(0, limit).map((row, index) => {
            const name = row[0];
            return (
              <li key={index}>
                <strong>
                  {typeof name === "object" && name !== null ? (
                    <ScopedLink href={name.href}>
                      {excerpt(name.label, 90)}
                    </ScopedLink>
                  ) : (
                    excerpt(cellText(name), 90)
                  )}
                </strong>
                <p>
                  {cellText(row[1])} · Coverage / utilization:{" "}
                  {cellText(row[2])}
                </p>
                <p className="text-muted-foreground">
                  Alternatives: {excerpt(cellText(row[3]), 100)}
                </p>
              </li>
            );
          })}
        </ul>
        <p className="chart-note">
          {Math.min(limit, section.rows.length)} of {section.rows.length}{" "}
          technologies · full source details in the management pack.
        </p>
      </>
    );
  return (
    <>
      <table className="board-table">
        <thead>
          <tr>
            {section.columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {section.rows.slice(0, limit).map((r, i) => (
            <tr key={i}>
              {r.map((c, k) => (
                <td key={k}>
                  {typeof c === "object" && c !== null ? (
                    <ScopedLink className="text-link" href={c.href}>
                      {excerpt(c.label, 110)}
                    </ScopedLink>
                  ) : (
                    excerpt(cellText(c), 110)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="chart-note">
        {Math.min(limit, section.rows.length)} of {section.rows.length} records
        shown · complete detail and provenance in the management pack.
      </p>
    </>
  );
}
export function ExecutiveBoard({
  model,
  comparison,
  scope,
  capturedAt,
}: {
  model: ReportPresentation;
  comparison?: ReportPresentation | null;
  scope: string;
  capturedAt: string;
}) {
  const date = readableDate(capturedAt);
  const conditions = [...new Set(model.constraints.map((c) => c.type))].map(
    (type) => ({
      type,
      count: model.constraints.filter((c) => c.type === type).length,
    }),
  );
  return (
    <div className="board-book" aria-label="Six-page executive board brief">
      <BoardPage
        model={model}
        index={1}
        title="The investment decision"
        scope={scope}
        date={date}
      >
        <div>
          <p className="text-lg font-medium">{excerpt(model.title, 120)}</p>
          <p className="mt-1 text-muted-foreground">
            A sourced view of capability improvement, delivery commitments and
            funding choices.
          </p>
        </div>
        <div className="decision-metrics">
          <DecisionMetric
            label="Current maturity"
            value={model.summary.averageCurrent?.toFixed(1) ?? "Unknown"}
            detail={`${model.summary.assessed} of ${model.summary.applicable} applicable capabilities assessed`}
          />
          <DecisionMetric
            label="Target maturity"
            value={model.summary.averageTarget?.toFixed(1) ?? "Unknown"}
            detail="Mean of recorded capability targets · scale 0–6"
          />
          <DecisionMetric
            label="Three-year investment"
            value={
              model.total === null
                ? "Not available"
                : formatMoney(model.total, model.currency)
            }
            detail={
              model.complete
                ? "Entered costs · Enterprise financial scope"
                : "Known subtotal only when sourced; inputs incomplete"
            }
          />
          <DecisionMetric
            label="Delivery conditions"
            value={model.constraints.length}
            detail={
              model.report.financial
                ? "Recorded scenario constraints to resolve"
                : "Select a scenario to evaluate funding conditions"
            }
          />
        </div>
        <div className="board-note">
          {model.report.financial
            ? `${model.priorities.length} selected improvements support this scenario. ${model.complete ? "Entered three-year cost inputs are complete." : "Funding conclusions remain provisional until missing cost inputs are resolved."}`
            : "No funding scenario is selected. Create or choose a scenario to turn assessed gaps into an investment decision."}
        </div>
        <h3 className="text-lg font-semibold">Priority decisions</h3>
        {model.priorities.length ? (
          <table className="board-table">
            <colgroup>
              <col style={{ width: "35%" }} />
              <col style={{ width: "15%" }} />
              <col style={{ width: "38%" }} />
              <col style={{ width: "12%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>Improvement</th>
                <th>Accountable owner</th>
                <th>Recorded planning rationale</th>
                <th>Approval</th>
              </tr>
            </thead>
            <tbody>
              {model.priorities.slice(0, 5).map((p) => (
                <tr key={p.id}>
                  <td>
                    <ScopedLink href={p.href}>
                      {excerpt(p.title, 95)}
                    </ScopedLink>
                  </td>
                  <td>{excerpt(p.owner, 50)}</td>
                  <td>
                    {excerpt(
                      p.justification || p.outcome || "Rationale not supplied",
                      100,
                    )}
                  </td>
                  <td>{p.approval}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <ChartEmpty>
            No investment priorities recorded. Start with capability gaps, then
            add an improvement and include it in the plan.
          </ChartEmpty>
        )}
        <p className="chart-note">
          Priorities follow entered priority, start date and title. This brief
          does not infer investment approval or verified regulatory compliance.
        </p>
      </BoardPage>
      <BoardPage
        model={model}
        index={2}
        title="Capability priorities"
        scope={scope}
        date={date}
      >
        <div className="decision-grid">
          <div>
            <h3 className="text-lg font-semibold">
              Current position against target
            </h3>
            <MaturityChart model={model} />
          </div>
          <div>
            <h3 className="text-lg font-semibold">
              Scenario improvement trajectory
            </h3>
            <TrajectoryChart model={model} />
          </div>
        </div>
        <div className="board-note">
          {model.summary.belowTarget} assessed capabilities are below target;{" "}
          {model.summary.unassessed} remain unassessed. Targets and scenario
          projections are planning intentions, not new assessment observations.
        </div>
        <h3 className="text-lg font-semibold">
          Remaining gaps at the three-year horizon
        </h3>
        {model.report.financial ? (
          <>
            <table className="board-table">
              <thead>
                <tr>
                  <th>Capability</th>
                  <th>Assessed</th>
                  <th>{model.startYear + 2} projected</th>
                  <th>Target</th>
                </tr>
              </thead>
              <tbody>
                {model.threeYearGaps.slice(0, 4).map((g) => (
                  <tr key={g.id}>
                    <td>
                      <ScopedLink href={`/capabilities?topic=${g.id}`}>
                        {g.name}
                      </ScopedLink>
                    </td>
                    <td>{g.actual ?? "Unknown"}</td>
                    <td>{g.projected ?? "Unknown"}</td>
                    <td>{g.target ?? "Unknown"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="chart-note">
              {model.threeYearGaps.length} capability gaps or unknown
              projections remain against recorded targets. First four shown;
              full capability detail remains available.
            </p>
          </>
        ) : (
          <p className="chart-note">
            Select a funding scenario to evaluate three-year residual gaps.
          </p>
        )}
      </BoardPage>
      <BoardPage
        model={model}
        index={3}
        title="The three-year delivery plan"
        scope={scope}
        date={date}
      >
        <InitiativeTimeline model={model} />
        {model.excludedImprovements.length > 0 && (
          <p className="board-note">
            Outside this funding scenario: {model.excludedImprovements.length}{" "}
            improvements;{" "}
            {model.excludedImprovements
              .reduce((sum, i) => sum + (i.hours ?? 0), 0)
              .toLocaleString()}{" "}
            known labor hours
            {model.excludedImprovements.some((i) => i.hours == null)
              ? " plus undetermined effort"
              : ""}
            . See the management pack for the full improvement register.
          </p>
        )}
        <table className="board-table report-screen-only">
          <thead>
            <tr>
              <th>Improvement</th>
              <th>Start / finish</th>
              <th>Expected outcome</th>
            </tr>
          </thead>
          <tbody>
            {model.priorities.slice(0, 5).map((p) => (
              <tr key={p.id}>
                <td>{p.title}</td>
                <td>
                  {p.timingBasis}: {readableDate(p.start)} /{" "}
                  {readableDate(p.end)}
                </td>
                <td>{excerpt(p.outcome || "Outcome not supplied", 130)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="board-note">
          Years {model.startYear}–{model.startYear + 2} are the detailed
          delivery horizon. Years {model.startYear + 3}–{model.startYear + 4}{" "}
          remain directional and share the same scenario. Approval, execution
          and assessed improvement remain separate.
        </p>
      </BoardPage>
      <BoardPage
        model={model}
        index={4}
        title="Investment and funding"
        scope={scope}
        date={date}
      >
        <div className="decision-grid">
          <div>
            <h3 className="text-lg font-semibold">
              Annual investment composition
            </h3>
            {model.hasCosts ? (
              <InvestmentChart years={model.annual} currency={model.currency} />
            ) : (
              <ChartEmpty>
                No sourced cost lines available. Enter position, technology or
                improvement estimates.
              </ChartEmpty>
            )}
          </div>
          <div>
            <h3 className="text-lg font-semibold">Funding outlook</h3>
            <p className="chart-note">
              Enterprise costs · {model.currency} · first three years detailed;
              final two directional.
            </p>
            <table className="board-table">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Known total</th>
                  <th>Budget</th>
                  {comparison && (
                    <th>
                      {comparison.title} ({comparison.currency})
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {model.annual.map((a, i) => (
                  <tr key={a.year}>
                    <th>{a.year}</th>
                    <td>
                      {formatMoney(a.total, model.currency)}
                      {a.incomplete ? " *" : ""}
                    </td>
                    <td>
                      {a.budget === null
                        ? "Not supplied"
                        : formatMoney(a.budget, model.currency)}
                    </td>
                    {comparison && (
                      <td>
                        {comparison.annual[i]?.year}:{" "}
                        {formatMoney(
                          comparison.annual[i]?.total ?? null,
                          comparison.currency,
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {!model.annual.length && (
              <ChartEmpty>
                Choose a funding scenario to include annual finances.
              </ChartEmpty>
            )}
          </div>
        </div>
        <p className="board-note">
          {model.complete
            ? "Three-year source cost inputs are complete."
            : "* Known subtotals are incomplete when required costs or dates are missing."}{" "}
          Shared cost identities are counted once. Savings reduce net
          investment; no currency conversion or unsupported ROI is inferred.
        </p>
      </BoardPage>
      <BoardPage
        model={model}
        index={5}
        title="Resources behind the plan"
        scope={scope}
        date={date}
      >
        <div className="decision-grid">
          <div>
            <h3 className="text-lg font-semibold">
              Workforce demand and capacity
            </h3>
            <CapacityChart model={model} />
          </div>
          <div>
            <h3 className="text-lg font-semibold">Technology decisions</h3>
            <SectionExcerpt model={model} id="technology" limit={2} />
          </div>
        </div>
        <div className="board-note">
          Position and technology proposals must explain the capability gap,
          requirement driver and consequence of deferral. Shared-service
          capacity and proposals cannot be added together without checking
          overlap.
        </div>
        <SectionExcerpt model={model} id="positions" limit={2} />
      </BoardPage>
      <BoardPage
        model={model}
        index={6}
        title="Conditions for delivery"
        scope={scope}
        date={date}
      >
        <div className="decision-grid">
          <div>
            <h3 className="text-lg font-semibold">
              Constraints and unresolved inputs
            </h3>
            {conditions.length ? (
              <table className="board-table">
                <thead>
                  <tr>
                    <th>Condition</th>
                    <th>Records</th>
                  </tr>
                </thead>
                <tbody>
                  {conditions.map((c) => (
                    <tr key={c.type}>
                      <th>{c.type}</th>
                      <td>{c.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="board-note">
                {model.report.financial
                  ? "No scenario constraints returned. Completeness and assessment coverage must still be reviewed."
                  : "No scenario evaluated. Funding and dependency conditions are not yet available."}
              </p>
            )}
            {model.constraints.slice(0, 3).map((c, i) => (
              <p key={i} className="chart-note">
                <strong>{c.type}:</strong> {excerpt(c.message, 160)}
              </p>
            ))}
          </div>
          <div>
            <h3 className="text-lg font-semibold">Planning assumptions</h3>
            <table className="board-table">
              <colgroup>
                <col style={{ width: "30%" }} />
                <col style={{ width: "70%" }} />
              </colgroup>
              <tbody>
                <tr>
                  <th>Basis</th>
                  <td>{excerpt(model.method.basis, 300)}</td>
                </tr>
                <tr>
                  <th>Effective date</th>
                  <td>{readableDate(model.method.effectiveDate)}</td>
                </tr>
                <tr>
                  <th>Standing</th>
                  <td>
                    {model.method.provisional
                      ? "Provisional organizational assumptions"
                      : "Organization-reviewed assumptions"}
                  </td>
                </tr>
                <tr>
                  <th>Unavailable historical modules</th>
                  <td>{model.missingModules.join(", ") || "None"}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p className="board-note">
          Review the full management pack for every constraint, source cost
          identity, workload assumption and record history. Projections never
          replace observed capability maturity.
        </p>
        <details className="report-screen-only">
          <summary>Technical provenance</summary>
          <p>
            Captured/generated: {capturedAt} · Method: {model.method.id}
          </p>
        </details>
      </BoardPage>
    </div>
  );
}
