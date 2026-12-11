"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Maximize, Minus, Plus, Search } from "lucide-react";
import { statusLabel } from "@/lib/domain/position-status";
import type {
  PositionView,
  TeamView,
  WorkforceData,
} from "@/lib/domain/workforce";
import { pillarColor } from "./pillar-color";

type Lens = "all" | "open" | "nolead" | "empty";
type Group = {
  key: string;
  name: string;
  lead: string | null;
  team: TeamView | null;
  positions: PositionView[];
};

const dotClass = (p: PositionView) =>
  p.status === "filled"
    ? "f"
    : p.status === "vacant" || p.status === "approved_future"
      ? "v"
      : "p";
const money = (n: number) =>
  n >= 1e6
    ? `$${(n / 1e6).toFixed(1)}M`
    : `$${Math.round(n / 1e3).toLocaleString("en-US")}K`;
const cost = (ps: PositionView[]) =>
  ps.reduce((s, p) => s + (p.annualCost ?? 0), 0);

function Ring({
  value,
  color,
  size = 40,
}: {
  value: number;
  color: string;
  size?: number;
}) {
  const r = size / 2 - 4,
    c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} aria-hidden="true" className="shrink-0">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--hl)"
        strokeWidth="4"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={`${c * value} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x="50%"
        y="52%"
        textAnchor="middle"
        dominantBaseline="middle"
        fill="var(--fg)"
        fontSize={size / 4}
        fontWeight="700"
      >
        {Math.round(value * 100)}
      </text>
    </svg>
  );
}

/**
 * The whole organization at once: departments, pillars and every team with one dot per
 * position. Lenses and search highlight what needs attention; drag to pan, scroll to zoom.
 */
export function OrgChartView({
  data,
  scopeKey,
  canEdit,
  showCompensation,
  onEditTeam,
  onConfigure,
}: {
  data: WorkforceData;
  scopeKey: string | null;
  canEdit: boolean;
  showCompensation: boolean;
  onEditTeam: (team: TeamView) => void;
  onConfigure: () => void;
}) {
  const [lens, setLens] = useState<Lens>("all");
  const [query, setQuery] = useState("");
  const [view, setView] = useState({ x: 0, y: 0, z: 1 });
  const [tip, setTip] = useState<{ group: Group; x: number; y: number } | null>(
    null,
  );
  const viewport = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const title = (id: string | null | undefined) =>
    data.positions.find((p) => p.id === id)?.title ?? null;
  const active = data.positions.filter((p) => p.status !== "eliminated");
  const pillars = data.pillars.filter((p) => !scopeKey || p.key === scopeKey);
  const departments = [
    ...(data.departments ?? []).map((d) => ({
      id: d.id as string | null,
      name: d.name,
      lead: title(d.leadPositionId),
    })),
    { id: null, name: "No department", lead: null },
  ]
    .map((d) => ({
      ...d,
      pillars: pillars.filter((p) => (p.departmentId ?? null) === d.id),
      direct: scopeKey
        ? []
        : active.filter(
            (p) => d.id && p.departmentId === d.id && !p.pillarId && !p.teamId,
          ),
    }))
    .filter((d) => d.pillars.length || d.direct.length || (d.id && !scopeKey));
  const groupsFor = (pillarId: string): Group[] => {
    const teams: Group[] = (data.teams ?? [])
      .filter((t) => t.pillarId === pillarId)
      .map((t) => ({
        key: t.id,
        name: t.name,
        lead: title(t.leadPositionId),
        team: t,
        positions: active.filter((p) => p.teamId === t.id),
      }))
      .sort(
        (a, b) =>
          b.positions.length - a.positions.length ||
          a.name.localeCompare(b.name),
      );
    const direct = active.filter((p) => p.pillarId === pillarId && !p.teamId);
    return direct.length
      ? [
          ...teams,
          {
            key: `direct:${pillarId}`,
            name: "Pillar staff (no team)",
            lead: null,
            team: null,
            positions: direct,
          },
        ]
      : teams;
  };
  const q = query.trim().toLowerCase();
  const matches = (g: Group) =>
    (!q ||
      g.name.toLowerCase().includes(q) ||
      (g.lead ?? "").toLowerCase().includes(q) ||
      g.positions.some((p) => p.title.toLowerCase().includes(q))) &&
    (lens === "all" ||
      (lens === "open" && g.positions.some((p) => p.status !== "filled")) ||
      (lens === "nolead" && !!g.team && !g.lead && g.positions.length > 0) ||
      (lens === "empty" && !!g.team && g.positions.length === 0));
  const allGroups = pillars.flatMap((p) => groupsFor(p.id));
  const count = (l: Lens) =>
    allGroups.filter((g) =>
      l === "open"
        ? g.positions.some((p) => p.status !== "filled")
        : l === "nolead"
          ? !!g.team && !g.lead && g.positions.length > 0
          : !!g.team && g.positions.length === 0,
    ).length;
  const filtering = lens !== "all" || !!q;
  const scoped = active.filter(
    (p) => !scopeKey || pillars.some((x) => x.id === p.pillarId),
  );

  const fit = useCallback(() => {
    const el = viewport.current,
      st = stage.current;
    if (!el || !st) return;
    const z = Math.min(1, (el.clientWidth - 24) / st.scrollWidth, 1);
    setView({ z, x: (el.clientWidth - st.scrollWidth * z) / 2, y: 8 });
  }, []);
  useLayoutEffect(() => {
    fit();
  }, [fit, scopeKey, data.departments?.length, data.pillars.length]);
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect(),
        mx = e.clientX - r.left,
        my = e.clientY - r.top,
        k = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      setView((v) => {
        const z = Math.max(0.25, Math.min(2, v.z * k)),
          f = z / v.z;
        return { z, x: mx - (mx - v.x) * f, y: my - (my - v.y) * f };
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("resize", fit);
    return () => {
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("resize", fit);
    };
  }, [fit]);
  const zoomBy = (k: number) =>
    setView((v) => {
      const el = viewport.current!;
      const cx = el.clientWidth / 2,
        cy = el.clientHeight / 2,
        z = Math.max(0.25, Math.min(2, v.z * k)),
        f = z / v.z;
      return { z, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
    });

  const card = (g: Group, color: string) => {
    const filled = g.positions.filter((p) => p.status === "filled").length;
    const open = g.positions.length - filled;
    const label = `${g.name}: ${filled} filled${open ? `, ${open} open or planned` : ""}${g.lead ? `, led by ${g.lead}` : g.team ? ", no lead" : ""}`;
    return (
      <button
        key={g.key}
        type="button"
        className={`wf-tc${g.positions.length ? "" : " is-empty"}${filtering && matches(g) ? " is-hit" : ""}`}
        style={{ "--c": color } as React.CSSProperties}
        aria-label={label}
        disabled={!g.team}
        onClick={() => g.team && onEditTeam(g.team)}
        onMouseMove={(e) => setTip({ group: g, x: e.clientX, y: e.clientY })}
        onMouseLeave={() => setTip(null)}
        onFocus={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setTip({ group: g, x: r.right, y: r.top });
        }}
        onBlur={() => setTip(null)}
      >
        <span className="wf-tc-name">{g.name}</span>
        <span className={`wf-tc-lead${g.lead || !g.team ? "" : " is-none"}`}>
          {g.lead
            ? `Lead: ${g.lead}`
            : g.team
              ? "No lead"
              : "Reports to the pillar"}
        </span>
        <span className="wf-dots" aria-hidden="true">
          {g.positions.length ? (
            g.positions
              .slice()
              .sort((a, b) => dotClass(a).localeCompare(dotClass(b)))
              .map((p) => <i key={p.id} className={dotClass(p)} />)
          ) : (
            <span className="wf-tc-none">No positions</span>
          )}
        </span>
        {showCompensation && cost(g.positions) > 0 && (
          <span className="wf-cost">{money(cost(g.positions))} / yr</span>
        )}
      </button>
    );
  };

  return (
    <section className="space-y-3" aria-label="Organization chart">
      <div className="wf-bar">
        <label className="wf-search">
          <Search className="size-4" aria-hidden="true" />
          <span className="sr-only">Find a team, lead or position</span>
          <input
            type="search"
            className="field"
            placeholder="Find a team, lead or position…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <span className="grow" />
        <div className="wf-lens" role="group" aria-label="Highlight">
          {(
            [
              ["all", "Everyone"],
              ["open", "Open roles"],
              ["nolead", "No lead"],
              ["empty", "Empty teams"],
            ] as const
          ).map(([key, name]) => (
            <button
              key={key}
              type="button"
              aria-pressed={lens === key}
              onClick={() => setLens(key)}
            >
              {name}
              {key !== "all" && <b className="tabular">{count(key)}</b>}
            </button>
          ))}
        </div>
      </div>
      <div
        ref={viewport}
        className="wf-chart"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button,input")) return;
          drag.current = { x: e.clientX - view.x, y: e.clientY - view.y };
          e.currentTarget.setPointerCapture(e.pointerId);
          setTip(null);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d)
            setView((v) => ({ ...v, x: e.clientX - d.x, y: e.clientY - d.y }));
        }}
        onPointerUp={() => (drag.current = null)}
      >
        <div className="wf-chart-tools">
          {canEdit && (
            <button type="button" className="btn" onClick={onConfigure}>
              Configure hierarchy
            </button>
          )}
          <span className="grow" />
          <button
            type="button"
            className="btn"
            aria-label="Zoom out"
            onClick={() => zoomBy(1 / 1.2)}
          >
            <Minus className="size-3.5" aria-hidden="true" />
          </button>
          <button type="button" className="btn" onClick={fit}>
            <Maximize className="size-3.5" aria-hidden="true" /> Fit
          </button>
          <button
            type="button"
            className="btn"
            aria-label="Zoom in"
            onClick={() => zoomBy(1.2)}
          >
            <Plus className="size-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="wf-legend wf-chart-legend">
          <i className="f" /> Filled
          <i className="v" /> Vacant
          <i className="p" /> Proposed or conditional
          <span>
            Hover a team for its roles{canEdit ? " · click to edit" : ""} · drag
            to pan · scroll to zoom
          </span>
        </div>
        <div
          ref={stage}
          className={`wf-stage${filtering ? " is-filtering" : ""}`}
          style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`,
          }}
        >
          <ul className="wf-tree">
            <li>
              <div className="wf-node is-root">
                <h4>
                  {scopeKey
                    ? (pillars[0]?.name ?? "Organization")
                    : "Organization"}
                </h4>
                <span className="wf-meta">
                  {departments.filter((d) => d.id).length} departments ·{" "}
                  {pillars.length} pillars ·{" "}
                  {
                    (data.teams ?? []).filter((t) =>
                      pillars.some((p) => p.id === t.pillarId),
                    ).length
                  }{" "}
                  teams · {scoped.length} positions
                  {showCompensation && ` · ${money(cost(scoped))} / yr`}
                </span>
              </div>
              <ul>
                {departments.map((d) => {
                  const dp = active.filter(
                    (p) =>
                      d.pillars.some((x) => x.id === p.pillarId) ||
                      d.direct.includes(p),
                  );
                  return (
                    <li key={d.id ?? "none"}>
                      <div className="wf-node">
                        <h4>{d.name}</h4>
                        <span className="wf-meta">
                          {d.lead ? (
                            `Lead: ${d.lead}`
                          ) : d.id ? (
                            <em>No lead</em>
                          ) : (
                            "Pillars without a department"
                          )}
                          {" · "}
                          {dp.length} positions
                          {d.direct.length
                            ? ` (${d.direct.length} direct)`
                            : ""}
                          {showCompensation && dp.length
                            ? ` · ${money(cost(dp))}`
                            : ""}
                        </span>
                      </div>
                      {d.pillars.length > 0 && (
                        <ul>
                          {d.pillars.map((p) => {
                            const color = pillarColor(data.pillars, p.id);
                            const groups = groupsFor(p.id);
                            const ps = groups.flatMap((g) => g.positions);
                            const filled = ps.filter(
                              (x) => x.status === "filled",
                            ).length;
                            return (
                              <li key={p.id}>
                                <div
                                  className="wf-node is-pillar"
                                  style={
                                    { "--c": color } as React.CSSProperties
                                  }
                                >
                                  <h4>{p.name}</h4>
                                  <span className="wf-meta">
                                    {p.leadPositionId ? (
                                      `Lead: ${title(p.leadPositionId)}`
                                    ) : (
                                      <em>No lead</em>
                                    )}
                                  </span>
                                  <span className="wf-pillar-stats">
                                    <Ring
                                      value={ps.length ? filled / ps.length : 0}
                                      color={color}
                                    />
                                    <span>
                                      <b className="tabular">{ps.length}</b>{" "}
                                      positions
                                      <br />
                                      <span className="wf-meta">
                                        {groups.filter((g) => g.team).length}{" "}
                                        teams · {filled} filled
                                      </span>
                                    </span>
                                  </span>
                                  {showCompensation && cost(ps) > 0 && (
                                    <span className="wf-cost">
                                      {money(cost(ps))} / yr
                                    </span>
                                  )}
                                </div>
                                {groups.length > 0 && (
                                  <div className="wf-teamcol">
                                    {groups.map((g) => card(g, color))}
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          </ul>
        </div>
      </div>
      {tip && (
        <div
          className="wf-tip"
          role="tooltip"
          style={{
            left: Math.min(tip.x + 14, window.innerWidth - 300),
            top: tip.y + 14,
          }}
        >
          <b>{tip.group.name}</b>
          <span className="wf-meta">
            {tip.group.positions.filter((p) => p.status === "filled").length}{" "}
            filled of {tip.group.positions.length}
            {tip.group.lead ? ` · Lead: ${tip.group.lead}` : ""}
          </span>
          {tip.group.positions.length > 0 && (
            <ul>
              {tip.group.positions.slice(0, 14).map((p) => (
                <li key={p.id}>
                  <i className={dotClass(p)} /> {p.title}
                  {p.status !== "filled" && (
                    <span className="wf-meta"> · {statusLabel(p.status)}</span>
                  )}
                </li>
              ))}
              {tip.group.positions.length > 14 && (
                <li className="wf-meta">
                  +{tip.group.positions.length - 14} more
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
