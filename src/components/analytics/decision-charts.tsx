"use client";
import { fiscalCalendarYear } from "@/lib/domain/improvements";
import { MAX_LEVEL, maturityTicks } from "@/lib/domain/maturity";

import { useId } from "react";
import { ScopedLink } from "@/components/scoped-link";
import type {
  InvestmentYear,
  ReportPresentation,
} from "@/lib/domain/report-presentation";
import { formatMoney, readableDate } from "@/lib/domain/report-presentation";

const series = [
  "var(--chart-investment-1)",
  "var(--chart-investment-2)",
  "var(--chart-investment-3)",
  "var(--chart-investment-4)",
  "var(--chart-investment-5)",
  "var(--chart-investment-6)",
  "var(--chart-investment-7)",
];
const costCategories = [
  "salary",
  "licensing",
  "implementation",
  "operating",
  "training",
  "managed-service",
  "savings",
];
function investmentColor(category: string) {
  if (category === "reported-baseline") return "var(--muted-foreground)";
  return series[Math.max(0, costCategories.indexOf(category))];
}
export function ChartEmpty({ children }: { children: React.ReactNode }) {
  return (
    <div className="chart-empty">
      <span className="empty-mark" aria-hidden="true">
        —
      </span>
      <p>{children}</p>
    </div>
  );
}
export function CapacityChart({ model }: { model: ReportPresentation }) {
  const id = useId();
  const capacity = model.capacity;
  if (
    !capacity ||
    (!capacity.activities.length &&
      !capacity.capacity.some((c) => c.fraction > 0))
  )
    return (
      <ChartEmpty>
        No sourced workload or capacity has been entered. This does not
        establish a zero staffing need.
      </ChartEmpty>
    );
  const rows = [
    {
      label: "Known demand",
      value: capacity.knownHours,
      color: "var(--primary)",
    },
    {
      label: "Known productive capacity",
      value: capacity.knownCapacity,
      color: "var(--chart-investment-3)",
    },
  ];
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="decision-chart">
      <svg viewBox="0 0 560 170" role="img" aria-labelledby={id}>
        <title
          id={id}
        >{`Sourced annual workforce demand ${capacity.knownHours} hours and productive capacity ${capacity.knownCapacity} hours. Missing inputs are disclosed below.`}</title>
        {rows.map((r, i) => (
          <g key={r.label}>
            <text x="0" y={25 + i * 75} className="chart-label">
              {r.label}
            </text>
            <rect
              x="0"
              y={36 + i * 75}
              width="445"
              height="16"
              rx="3"
              fill="var(--track)"
            />
            <rect
              x="0"
              y={36 + i * 75}
              width={(r.value / max) * 445}
              height="16"
              rx="3"
              fill={r.color}
            />
            <text x="460" y={49 + i * 75} className="chart-value">
              {Math.round(r.value).toLocaleString("en-US")} h
            </text>
          </g>
        ))}
      </svg>
      <p className="chart-note">
        {capacity.missingDemand.length} incomplete activities ·{" "}
        {capacity.missingCapacity.length} incomplete capacity assignments. Known
        subtotals exclude missing inputs; coverage constraints remain separate.
      </p>
      <details className="chart-values">
        <summary>Exact workforce values</summary>
        <p>
          Demand: {capacity.knownHours} h · Productive capacity:{" "}
          {capacity.knownCapacity} h · Shortfall:{" "}
          {capacity.shortfall ?? "Incomplete"} h
        </p>
      </details>
    </div>
  );
}
export function InvestmentChart({
  years,
  currency,
}: {
  years: InvestmentYear[];
  currency: string;
}) {
  const id = useId();
  if (!years.length)
    return (
      <ChartEmpty>
        Select a funding scenario to see annual investment and budget.
      </ChartEmpty>
    );
  const categories = [
    ...new Set(years.flatMap((a) => a.categories.map((c) => c.name))),
  ];
  const max = Math.max(
    1,
    ...years.flatMap((a) => [
      Number(a.total),
      Number(a.budget ?? 0),
      a.categories.reduce((sum, c) => sum + Math.max(0, Number(c.amount)), 0),
    ]),
  );
  const plot = 150;
  return (
    <div className="decision-chart">
      <svg viewBox="0 0 560 238" role="img" aria-labelledby={id}>
        <title
          id={id}
        >{`Annual investment and entered budgets in ${currency}. Exact values are in the annual investment table.`}</title>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line
              x1="55"
              x2="545"
              y1={30 + plot * f}
              y2={30 + plot * f}
              stroke="var(--border)"
            />
            <text
              x="46"
              y={34 + plot * f}
              textAnchor="end"
              className="chart-label"
            >
              {new Intl.NumberFormat("en-US", {
                notation: "compact",
                maximumFractionDigits: 1,
              }).format(max * (1 - f))}
            </text>
          </g>
        ))}
        {years.map((a, i) => {
          const x = 75 + i * (455 / years.length),
            width = Math.min(72, 290 / years.length);
          let y = 180;
          return (
            <g key={a.year}>
              {a.categories.map((c) => {
                const height = (Math.max(0, Number(c.amount)) / max) * plot;
                y -= height;
                return (
                  <rect
                    key={c.name}
                    x={x}
                    y={y}
                    width={width}
                    height={height}
                    rx="2"
                    fill={investmentColor(c.name)}
                  >
                    <title>{`${c.name}: ${formatMoney(c.amount, currency)}`}</title>
                  </rect>
                );
              })}
              {a.budget !== null && (
                <line
                  x1={x - 6}
                  x2={x + width + 6}
                  y1={180 - (Number(a.budget) / max) * plot}
                  y2={180 - (Number(a.budget) / max) * plot}
                  stroke="var(--foreground)"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                >
                  <title>{`Entered budget: ${formatMoney(a.budget, currency)}`}</title>
                </line>
              )}
              <text
                x={x + width / 2}
                y={Math.max(16, y - 10)}
                textAnchor="middle"
                className="chart-value"
              >
                {new Intl.NumberFormat("en-US", {
                  notation: "compact",
                  maximumFractionDigits: 2,
                }).format(Number(a.total))}
                {a.incomplete ? "*" : ""}
              </text>
              <text
                x={x + width / 2}
                y="203"
                textAnchor="middle"
                className="chart-label"
              >
                {a.year}
              </text>
            </g>
          );
        })}
        <text x="55" y="228" className="chart-label">
          {currency} · dashed marker = entered budget · * incomplete subtotal
        </text>
      </svg>
      <div className="chart-legend">
        {categories.map((c) => (
          <span key={c}>
            <i style={{ background: investmentColor(c) }} />
            {c.replaceAll("-", " ")}
          </span>
        ))}
      </div>
      {years.some((a) => a.categories.some((c) => Number(c.amount) < 0)) && (
        <p className="chart-note">
          Savings are included in net totals; bars show positive investment. See
          exact values below.
        </p>
      )}
      <details className="chart-values">
        <summary>Annual investment values</summary>
        <table>
          <thead>
            <tr>
              <th>Year</th>
              <th>Baseline</th>
              <th>Net investment</th>
              <th>Budget</th>
            </tr>
          </thead>
          <tbody>
            {years.map((a) => (
              <tr key={a.year}>
                <th>{a.year}</th>
                <td>{formatMoney(a.baseline, currency)}</td>
                <td>
                  {formatMoney(a.total, currency)}
                  {a.incomplete ? " · incomplete" : ""}
                </td>
                <td>
                  {a.budget === null
                    ? "Not supplied"
                    : formatMoney(a.budget, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
export function MaturityChart({ model }: { model: ReportPresentation }) {
  const id = useId();
  return (
    <div className="decision-chart maturity-chart">
      <svg
        viewBox={`0 0 560 ${model.groups.length * 43 + 50}`}
        role="img"
        aria-labelledby={id}
      >
        <title id={id}>
          Current and target maturity by capability group. Circles are assessed
          means, diamonds are target means; denominators are disclosed in the
          table.
        </title>
        {maturityTicks.map((v) => (
          <g key={v}>
            <line
              x1={210 + v * (312 / MAX_LEVEL)}
              x2={210 + v * (312 / MAX_LEVEL)}
              y1="12"
              y2={model.groups.length * 43 + 5}
              stroke="var(--border)"
            />
            <text
              x={210 + v * (312 / MAX_LEVEL)}
              y={model.groups.length * 43 + 29}
              textAnchor="middle"
              className="chart-label"
            >
              {v}
            </text>
          </g>
        ))}
        {model.groups.map((g, i) => {
          const y = 27 + i * 43;
          const x = (n: number) => 210 + n * (312 / MAX_LEVEL);
          return (
            <g key={g.key}>
              <text x="0" y={y + 4} className="chart-value">
                {g.name}
              </text>
              {g.averageCurrent !== null && g.averageTarget !== null && (
                <line
                  x1={x(g.averageCurrent)}
                  x2={x(g.averageTarget)}
                  y1={y}
                  y2={y}
                  stroke="var(--chart-investment-2)"
                  strokeWidth="5"
                />
              )}
              {g.averageTarget !== null && (
                <path
                  d={`M ${x(g.averageTarget)} ${y - 6} l 6 6 -6 6 -6 -6 Z`}
                  fill="var(--foreground)"
                />
              )}
              {g.averageCurrent !== null && (
                <circle
                  cx={x(g.averageCurrent)}
                  cy={y}
                  r="6"
                  fill="var(--primary)"
                />
              )}
            </g>
          );
        })}
      </svg>
      <div className="chart-legend">
        <span>
          <i style={{ background: "var(--primary)" }} />
          Assessed current
        </span>
        <span>◆ Target · scale 0–6</span>
      </div>
      <details className="chart-values">
        <summary>Maturity values and denominators</summary>
        <table>
          <thead>
            <tr>
              <th>Group</th>
              <th>Current</th>
              <th>Target</th>
              <th>Assessed / applicable</th>
            </tr>
          </thead>
          <tbody>
            {model.groups.map((g) => (
              <tr key={g.key}>
                <th>{g.name}</th>
                <td>{g.averageCurrent?.toFixed(2) ?? "Unknown"}</td>
                <td>{g.averageTarget?.toFixed(2) ?? "Unknown"}</td>
                <td>
                  {g.assessed} / {g.count}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Current and target averages use their respective known observations;
          missing values are not zero.
        </p>
      </details>
    </div>
  );
}
export function TrajectoryChart({ model }: { model: ReportPresentation }) {
  const id = useId();
  const current = model.summary.averageCurrent;
  if (!model.trajectory.length || !model.cohortCount || current === null)
    return (
      <ChartEmpty>
        Select a scenario with assessed capabilities to see the projected
        trajectory.
      </ChartEmpty>
    );
  const points = [
    { year: model.startYear - 1, projected: current },
    ...model.trajectory,
  ];
  const x = (i: number) => 55 + i * 86;
  const y = (n: number) => 180 - n * (144 / MAX_LEVEL);
  return (
    <div className="decision-chart">
      <svg viewBox="0 0 560 235" role="img" aria-labelledby={id}>
        <title
          id={id}
        >{`Current assessed maturity and year-end scenario projections for ${model.cohortCount} assessed capabilities. Projections do not change observations.`}</title>
        {maturityTicks.map((v) => (
          <g key={v}>
            <line x1="45" x2="510" y1={y(v)} y2={y(v)} stroke="var(--border)" />
            <text x="28" y={y(v) + 4} className="chart-label">
              {v}
            </text>
          </g>
        ))}
        {points.map((p, i) => (
          <g key={p.year}>
            {i > 0 &&
              p.projected !== null &&
              points[i - 1].projected !== null && (
                <line
                  x1={x(i - 1)}
                  x2={x(i)}
                  y1={y(points[i - 1].projected!)}
                  y2={y(p.projected)}
                  stroke="var(--primary)"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
              )}
            {p.projected !== null && (
              <>
                <circle
                  cx={x(i)}
                  cy={y(p.projected)}
                  r="5"
                  fill={i ? "var(--card)" : "var(--primary)"}
                  stroke="var(--primary)"
                  strokeWidth="2"
                />
                <text
                  x={x(i)}
                  y={y(p.projected) - 13}
                  textAnchor="middle"
                  className="chart-value"
                >
                  {p.projected.toFixed(1)}
                </text>
              </>
            )}
            <text x={x(i)} y="206" textAnchor="middle" className="chart-label">
              {i ? p.year : "Current"}
            </text>
          </g>
        ))}
      </svg>
      <p className="chart-note">
        Observed current; dashed year-end projections · {model.cohortCount}{" "}
        assessed capabilities · no interpolation of missing observations.
      </p>
      <details className="chart-values">
        <summary>Trajectory values</summary>
        <table>
          <tbody>
            <tr>
              <th>Current</th>
              <td>{current.toFixed(2)}</td>
            </tr>
            {model.trajectory.map((a) => (
              <tr key={a.year}>
                <th>{a.year} projected</th>
                <td>{a.projected?.toFixed(2) ?? "Unknown"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
export function InitiativeTimeline({
  model,
  horizon = 3,
}: {
  model: ReportPresentation;
  horizon?: 1 | 3 | 5;
}) {
  const month =
    model.report.financial?.scenario.fiscalStartMonth ??
    model.method.values.fiscalStartMonth;
  // Fiscal years are labelled by the year they end.
  const first = fiscalCalendarYear(model.startYear, month);
  const start = Date.UTC(first, month - 1, 1),
    end = Date.UTC(first + horizon, month - 1, 1);
  const position = (date: string) =>
    Math.max(
      0,
      Math.min(100, ((new Date(date).getTime() - start) / (end - start)) * 100),
    );
  return (
    <div className="initiative-timeline">
      <div className="timeline-years">
        <span>Improvement / owner</span>
        <div style={{ gridTemplateColumns: `repeat(${horizon}, 1fr)` }}>
          {Array.from({ length: horizon }, (_, i) => i).map((i) => (
            <span key={i}>{model.startYear + i}</span>
          ))}
        </div>
      </div>
      {model.priorities.slice(0, 5).map((p) => (
        <div className="timeline-row" key={p.id}>
          <div>
            <ScopedLink href={p.href}>{p.title}</ScopedLink>
            <small>{p.owner}</small>
          </div>
          <div className="timeline-track">
            {p.start && p.end ? (
              <span
                className="timeline-bar"
                style={{
                  left: `${position(p.start)}%`,
                  width: `${Math.max(1, position(p.end) - position(p.start))}%`,
                }}
                aria-label={`${p.title}: ${readableDate(p.start)} to ${readableDate(p.end)}`}
              >
                {p.state.replaceAll("-", " ")}
              </span>
            ) : (
              <small>Dates needed</small>
            )}
          </div>
        </div>
      ))}
      {!model.priorities.length && (
        <ChartEmpty>
          No initiatives selected. Add or include shared initiatives to build
          the delivery plan.
        </ChartEmpty>
      )}
      <p className="chart-note">
        First {horizon} years shown · {model.priorities.length} initiatives in
        scope · full dates and dependencies in the management pack.
      </p>
    </div>
  );
}
