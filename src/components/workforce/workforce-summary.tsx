"use client";
import { useHistorical } from "@/components/planning/historical-provider";
import { statusLabel } from "@/lib/domain/position-status";
import { teamCapacity, type TeamCapacity } from "@/lib/domain/team-capacity";
import type { PositionView, WorkforceData } from "@/lib/domain/workforce";
import { pillarColor } from "./pillar-color";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/** Four tiles: staffing, capacity split, headcount by pillar and what needs attention. */
export function WorkforceSummary({
  data,
  positions,
  scopeKey,
  year,
  onReview,
}: {
  data: WorkforceData;
  /** Non-eliminated positions in scope. */
  positions: PositionView[];
  scopeKey: string | null;
  year: number;
  onReview: (lens: "review") => void;
}) {
  const historical = useHistorical();
  const pillars = data.pillars.filter((p) => !scopeKey || p.key === scopeKey);
  const teams = (data.teams ?? []).filter((t) =>
    pillars.some((p) => p.id === t.pillarId),
  );
  const filled = positions.filter((p) => p.status === "filled").length;
  const open = positions.length - filled;
  const byStatus = Object.entries(
    positions
      .filter((p) => p.status !== "filled")
      .reduce<Record<string, number>>((m, p) => {
        m[p.status] = (m[p.status] ?? 0) + 1;
        return m;
      }, {}),
  )
    .map(
      ([s, n]) =>
        `${n} ${statusLabel(s as PositionView["status"]).toLowerCase()}`,
    )
    .join(" · ");
  const caps = teams.map((t) =>
    historical
      ? historical.dataset?.workforceResults?.teams[year]?.[t.id]
      : teamCapacity(
          t,
          {
            positions: data.positions,
            bauWork: data.bauWork ?? [],
            efforts: data.teamEfforts ?? [],
            defaultProductiveHours: data.defaultProductiveHours ?? null,
          },
          year,
        ),
  );
  const known = caps.every(Boolean) ? (caps as TeamCapacity[]) : null;
  const capacity = known?.reduce((s, c) => s + c.capacityHours, 0) ?? 0;
  const bau = known?.reduce((s, c) => s + c.bauHours, 0) ?? 0;
  const bauShare = capacity ? Math.min(bau / capacity, 1) : 0;
  const perPillar = pillars
    .map((p) => ({
      ...p,
      color: pillarColor(data.pillars, p.id),
      n: positions.filter((x) => x.pillarId === p.id).length,
    }))
    .filter((p) => p.n > 0);
  const largest = [...perPillar].sort((a, b) => b.n - a.n).slice(0, 2);
  const live = data.positions.filter((p) => p.status !== "eliminated");
  const empty = teams.filter(
    (t) => !live.some((p) => p.teamId === t.id),
  ).length;
  const noLead = teams.filter(
    (t) => !t.leadPositionId && live.some((p) => p.teamId === t.id),
  ).length;
  const review = positions.filter((p) => p.statusReview).length;
  const r = 19,
    c = 2 * Math.PI * r,
    ratio = positions.length ? filled / positions.length : 0;
  return (
    <section className="wf-tiles" aria-label="Workforce summary">
      <div className="wf-tile">
        <svg width="48" height="48" aria-hidden="true" className="shrink-0">
          <circle
            cx="24"
            cy="24"
            r={r}
            fill="none"
            stroke="var(--hl)"
            strokeWidth="5"
          />
          <circle
            cx="24"
            cy="24"
            r={r}
            fill="none"
            stroke="var(--pri)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={`${c * ratio} ${c}`}
            transform="rotate(-90 24 24)"
          />
          <text
            x="50%"
            y="53%"
            textAnchor="middle"
            dominantBaseline="middle"
            fill="var(--fg)"
            fontSize="12"
            fontWeight="700"
          >
            {Math.round(ratio * 100)}%
          </text>
        </svg>
        <div className="min-w-0">
          <div className="wf-big tabular">
            {filled}
            <span className="wf-of"> / {positions.length}</span>
          </div>
          <div className="wf-tile-label">Positions filled</div>
          <div className="wf-meta">
            {open ? `${open} open: ${byStatus}` : "Every position is filled"}
          </div>
        </div>
      </div>
      <div className="wf-tile is-stack">
        <div className="wf-big tabular">
          {known ? `${fmt(capacity)} h` : "Not captured"}
        </div>
        <div className="wf-tile-label">Team capacity, {year}</div>
        {known && (
          <>
            <span
              className="wf-split"
              role="img"
              aria-label={`${Math.round(bauShare * 100)}% BAU`}
            >
              <i
                style={{
                  width: `${bauShare * 100}%`,
                  background: "var(--wf-bau)",
                }}
              />
              <i style={{ flex: 1, background: "var(--pri)" }} />
            </span>
            <div className="wf-meta">
              <span style={{ color: "var(--wf-bau)" }}>■</span> BAU{" "}
              {Math.round(bauShare * 100)}% ·{" "}
              <span style={{ color: "var(--pri)" }}>■</span> free{" "}
              {fmt(capacity - bau)} h
            </div>
          </>
        )}
      </div>
      <div className="wf-tile is-stack">
        <div className="wf-tile-label">Headcount by pillar</div>
        <span
          className="wf-split is-tall"
          role="img"
          aria-label={perPillar.map((p) => `${p.name} ${p.n}`).join(", ")}
        >
          {perPillar.map((p) => (
            <i
              key={p.id}
              title={`${p.name}: ${p.n}`}
              style={{ flex: p.n, background: p.color }}
            />
          ))}
        </span>
        <div className="wf-meta">
          {largest.length
            ? `Largest: ${largest.map((p) => `${p.name} (${p.n})`).join(" · ")}`
            : "No positions yet"}
        </div>
      </div>
      <div
        className={`wf-tile is-stack${empty || noLead || review ? " is-warn" : ""}`}
      >
        <div className="wf-tile-label">
          {empty || noLead || review ? "Needs attention" : "All in order"}
        </div>
        <ul className="wf-attention">
          <li>
            <b className="tabular">{empty}</b> team{empty === 1 ? "" : "s"} with
            no positions
          </li>
          <li>
            <b className="tabular">{noLead}</b> staffed team
            {noLead === 1 ? "" : "s"} with no lead
          </li>
          {review > 0 && (
            <li>
              <button type="button" onClick={() => onReview("review")}>
                <b className="tabular">{review}</b> position
                {review === 1 ? "" : "s"} need a status review
              </button>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}
