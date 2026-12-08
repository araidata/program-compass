"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Focus,
  Minus,
  Plus,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { statusLabel } from "@/lib/domain/position-status";
import {
  fitOrgChart,
  orgChart,
  type OrgChartNode,
} from "@/lib/domain/org-chart";
import type { PositionView, WorkforceData } from "@/lib/domain/workforce";

export function OrgChartView({
  data,
  scopeKey,
  canEdit,
  onOpenPosition,
}: {
  data: WorkforceData;
  scopeKey: string | null;
  canEdit: boolean;
  onOpenPosition: (p: PositionView) => void;
}) {
  const initialFocus = data.pillars.find((p) => p.key === scopeKey);
  const [focus, setFocus] = useState<string | null>(
    initialFocus ? `pillar:${initialFocus.id}` : null,
  );
  const [expanded, setExpanded] = useState<Set<string>>(
    () =>
      new Set(
        initialFocus
          ? [`pillar:${initialFocus.id}`]
          : (data.departments ?? []).map((d) => `department:${d.id}`),
      ),
  );
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  const [size, setSize] = useState({ width: 1100, height: 600 });
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<PositionView | null>(null);
  const [panning, setPanning] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const pendingFit = useRef(true);
  const chart = useMemo(
    () => orgChart(data, { focus, expanded }),
    [data, focus, expanded],
  );
  const changeZoom = useCallback(
    (value: number, point?: { x: number; y: number }) => {
      const el = viewport.current;
      if (!el) return;
      const next = Math.max(0.2, Math.min(1.5, value));
      const x = point?.x ?? el.clientWidth / 2,
        y = point?.y ?? el.clientHeight / 2;
      const worldX = (el.scrollLeft + x) / zoomRef.current,
        worldY = (el.scrollTop + y) / zoomRef.current;
      zoomRef.current = next;
      setZoom(next);
      requestAnimationFrame(() => {
        el.scrollLeft = worldX * next - x;
        el.scrollTop = worldY * next - y;
      });
    },
    [],
  );
  const fit = useCallback(
    (fitHeight = true) => {
      const el = viewport.current;
      if (!el) return;
      const z = fitOrgChart(
        chart,
        { width: el.clientWidth, height: el.clientHeight },
        fitHeight,
      );
      zoomRef.current = z;
      setZoom(z);
      el.scrollLeft = 0;
      el.scrollTop = 0;
    },
    [chart],
  );
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const observer = new ResizeObserver(() =>
      setSize({ width: el.clientWidth, height: el.clientHeight }),
    );
    observer.observe(el);
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const box = el.getBoundingClientRect();
      changeZoom(zoomRef.current * (event.deltaY < 0 ? 1.1 : 1 / 1.1), {
        x: event.clientX - box.left,
        y: event.clientY - box.top,
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      observer.disconnect();
      el.removeEventListener("wheel", wheel);
    };
  }, [changeZoom]);
  useEffect(() => {
    if (pendingFit.current) {
      const id = requestAnimationFrame(() => {
        pendingFit.current = false;
        fit(!focus);
      });
      return () => cancelAnimationFrame(id);
    }
  }, [fit, size.width, focus]);
  function navigate(id: string | null) {
    pendingFit.current = true;
    setFocus(id);
    setSelected(null);
    setQuery("");
    setExpanded(
      new Set(
        id ? [id] : (data.departments ?? []).map((d) => `department:${d.id}`),
      ),
    );
  }
  function toggle(id: string) {
    setExpanded((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const results = query.trim()
    ? Array.from(chart.all.values())
        .filter(
          (n) =>
            n.title.toLowerCase().includes(query.trim().toLowerCase()) ||
            n.leader?.title.toLowerCase().includes(query.trim().toLowerCase()),
        )
        .slice(0, 8)
    : [];
  function choose(id: string) {
    const n = chart.all.get(id);
    if (!n) return;
    if (n.position) {
      navigate(n.parent);
      setSelected(n.position);
    } else if (
      n.leader &&
      n.leader.title.toLowerCase().includes(query.trim().toLowerCase())
    ) {
      navigate(n.id);
      setSelected(n.leader);
    } else navigate(n.id);
  }
  const selectedNode = selected ? chart.positionNode.get(selected.id) : null;
  const highlighted = selectedNode
    ? chart.reporting.filter(
        (e) => e.from === selectedNode.id || e.to === selectedNode.id,
      )
    : [];
  const reportingManager = selected?.managerPositionId
    ? data.positions.find((p) => p.id === selected.managerPositionId)
    : null;
  const current = focus ? chart.all.get(focus) : null;
  const contextPillar = chart.breadcrumbs.find((n) => n.kind === "pillar");
  const selectPosition = (p: PositionView) =>
    setSelected((old) => (old?.id === p.id ? null : p));
  const card = (n: OrgChartNode) => {
    if (n.position) {
      const p = n.position;
      return (
        <button
          type="button"
          className={`org-chart-position ${selected?.id === p.id ? "org-chart-selected" : ""}`}
          style={{ left: n.x, top: n.y, width: n.width, height: n.height }}
          key={n.id}
          onClick={() => selectPosition(p)}
          aria-pressed={selected?.id === p.id}
        >
          <span className="org-chart-roleTitle">{p.title}</span>
          <span className="org-chart-roleMeta">
            {p.jobGradeCode ?? "Grade not recorded"}
            <span className={p.status === "vacant" ? "org-chart-vacant" : ""}>
              {statusLabel(p.status)}
            </span>
          </span>
        </button>
      );
    }
    return (
      <article
        key={n.id}
        className={`org-chart-unit ${n.kind === "department" ? "org-chart-department" : ""}`}
        style={{ left: n.x, top: n.y, width: n.width, height: n.height }}
        aria-label={`${n.kind}: ${n.title}`}
      >
        <button
          type="button"
          className="org-chart-unitTitle"
          onClick={() => navigate(n.id)}
          title={`Focus on ${n.title}`}
        >
          {n.kind === "team" && n.title.endsWith(" Leadership")
            ? "Leadership"
            : n.title}
          <ArrowUpRight aria-hidden="true" />
        </button>
        {n.leader ? (
          <button
            type="button"
            className="org-chart-leader"
            onClick={() => selectPosition(n.leader!)}
          >
            <span className="org-chart-leaderLine" />
            {n.leader.title}
          </button>
        ) : (
          <span className="org-chart-unitContext">
            {n.kind === "department"
              ? "Department"
              : n.kind === "pillar"
                ? "Pillar"
                : n.kind === "unplaced"
                  ? "Placement not recorded"
                  : "Team"}
          </span>
        )}
        <div className="org-chart-unitFooter">
          <span>
            {n.positions} {n.positions === 1 ? "position" : "positions"}
            {n.teams > 0 ? ` · ${n.teams} teams` : ""}
          </span>
          {n.children.length > 0 && (
            <button
              type="button"
              className="org-chart-expand"
              onClick={() =>
                !n.expanded &&
                (n.kind === "pillar" || n.kind === "team") &&
                focus !== n.id
                  ? navigate(n.id)
                  : toggle(n.id)
              }
              aria-expanded={n.expanded}
              aria-label={`${n.expanded ? "Collapse" : "Expand"} ${n.title}`}
            >
              {n.expanded ? (
                <ChevronDown aria-hidden="true" />
              ) : (
                <ChevronRight aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </article>
    );
  };
  return (
    <section className="org-chart-chart" aria-label="Workforce org chart">
      <div className="org-chart-explore">
        <nav className="org-chart-breadcrumbs" aria-label="Org chart location">
          <button type="button" onClick={() => navigate(null)}>
            Organization
          </button>
          {chart.breadcrumbs.map((n) => (
            <span key={n.id}>
              <ChevronRight aria-hidden="true" />
              <button
                type="button"
                onClick={() => navigate(n.id)}
                aria-current={n.id === focus ? "location" : undefined}
              >
                {n.title}
              </button>
            </span>
          ))}
        </nav>
        <div className="org-chart-search">
          <Search aria-hidden="true" />
          <input
            aria-label="Find a team or position"
            placeholder="Find a team or position"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
            }}
          />
          {query && (
            <div
              className="org-chart-results"
              aria-label="Chart search results"
            >
              {results.length ? (
                results.map((n) => (
                  <button
                    type="button"
                    key={n.id}
                    data-chart-id={n.id}
                    onClick={(event) =>
                      choose(event.currentTarget.dataset.chartId!)
                    }
                  >
                    <span>{n.title}</span>
                    <small>
                      {n.kind}
                      {n.parent
                        ? ` · ${chart.all.get(n.parent)?.title ?? ""}`
                        : ""}
                    </small>
                  </button>
                ))
              ) : (
                <p>No matching teams or positions.</p>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="org-chart-heading">
        <div>
          {current && (
            <button
              type="button"
              className="org-chart-back"
              onClick={() => navigate(current.parent)}
            >
              <ArrowLeft aria-hidden="true" />
              Back
            </button>
          )}
          <h2>{current?.title ?? "The organization, at a glance"}</h2>
          <p>
            {current
              ? `${current.positions} positions${current.teams ? ` across ${current.teams} teams` : ""}. Expand a branch to review its positions.`
              : `${data.departments?.length ?? 0} departments · ${data.pillars.length} pillars · ${data.positions.length} positions. Choose a pillar to explore.`}
          </p>
        </div>
        <label className="org-chart-focusSelect">
          Explore
          <select
            aria-label="Explore organization"
            value={focus ?? ""}
            onChange={(e) => navigate(e.target.value || null)}
          >
            <option value="">Entire organization</option>
            <optgroup label="Departments">
              {data.departments?.map((d) => (
                <option key={d.id} value={`department:${d.id}`}>
                  {d.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Pillars">
              {data.pillars.map((p) => (
                <option key={p.id} value={`pillar:${p.id}`}>
                  {p.name}
                </option>
              ))}
            </optgroup>
            {contextPillar && (
              <optgroup label="Teams">
                {data.teams
                  ?.filter((t) => `pillar:${t.pillarId}` === contextPillar.id)
                  .map((t) => (
                    <option key={t.id} value={`team:${t.id}`}>
                      {t.name}
                    </option>
                  ))}
              </optgroup>
            )}
          </select>
        </label>
      </div>
      <div className="org-chart-canvasFrame">
        <div
          ref={viewport}
          className={`org-chart-viewport ${panning ? "org-chart-panning" : ""}`}
          tabIndex={0}
          role="region"
          aria-label="Organization chart canvas"
          aria-describedby="org-chart-navigation"
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            const el = e.currentTarget;
            const delta = 100;
            if (
              [
                "ArrowDown",
                "ArrowUp",
                "ArrowLeft",
                "ArrowRight",
                "+",
                "-",
                "=",
                "Home",
              ].includes(e.key)
            )
              e.preventDefault();
            if (e.key === "ArrowDown") el.scrollTop += delta;
            if (e.key === "ArrowUp") el.scrollTop -= delta;
            if (e.key === "ArrowLeft") el.scrollLeft -= delta;
            if (e.key === "ArrowRight") el.scrollLeft += delta;
            if (e.key === "+" || e.key === "=")
              changeZoom(zoomRef.current + 0.1);
            if (e.key === "-") changeZoom(zoomRef.current - 0.1);
            if (e.key === "Home") fit();
          }}
          onPointerDown={(e) => {
            if (
              e.button !== 0 ||
              (e.target as HTMLElement).closest("button,input,select,a")
            )
              return;
            gesture.current = {
              x: e.clientX,
              y: e.clientY,
              left: e.currentTarget.scrollLeft,
              top: e.currentTarget.scrollTop,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
            setPanning(true);
          }}
          onPointerMove={(e) => {
            if (!gesture.current) return;
            e.currentTarget.scrollLeft =
              gesture.current.left - (e.clientX - gesture.current.x);
            e.currentTarget.scrollTop =
              gesture.current.top - (e.clientY - gesture.current.y);
          }}
          onPointerUp={() => {
            gesture.current = null;
            setPanning(false);
          }}
          onPointerCancel={() => {
            gesture.current = null;
            setPanning(false);
          }}
        >
          {!chart.nodes.length ? (
            <div className="org-chart-empty">
              Add departments, pillars and positions in Workforce to build your
              organization chart.
            </div>
          ) : (
            <div
              style={{
                width: Math.max(size.width, chart.width * zoom),
                height: Math.max(size.height, chart.height * zoom),
                position: "relative",
              }}
            >
              <div
                className="org-chart-board"
                style={{
                  width: chart.width,
                  height: chart.height,
                  transform: `scale(${zoom})`,
                  left: Math.max(0, (size.width - chart.width * zoom) / 2),
                }}
              >
                <svg
                  className="org-chart-lines"
                  width={chart.width}
                  height={chart.height}
                  aria-hidden="true"
                >
                  {chart.edges.map((e) => (
                    <path key={`${e.from}-${e.to}`} d={e.path} />
                  ))}
                  {highlighted.map((e) => (
                    <path
                      key={`reporting:${e.from}-${e.to}`}
                      className="org-chart-reporting"
                      d={e.path}
                    />
                  ))}
                </svg>
                {chart.nodes.map(card)}
              </div>
            </div>
          )}
        </div>
        <div className="org-chart-zoom" role="group" aria-label="Chart zoom">
          <button
            type="button"
            onClick={() => changeZoom(zoom - 0.1)}
            disabled={zoom <= 0.2}
            aria-label="Zoom out"
          >
            <Minus aria-hidden="true" />
          </button>
          <output aria-label="Zoom level">{Math.round(zoom * 100)}%</output>
          <button
            type="button"
            onClick={() => changeZoom(zoom + 0.1)}
            disabled={zoom >= 1.5}
            aria-label="Zoom in"
          >
            <Plus aria-hidden="true" />
          </button>
          <span />
          <button type="button" onClick={() => fit()} aria-label="Fit chart">
            <Focus aria-hidden="true" />
          </button>
        </div>
        {selected && (
          <aside className="org-chart-inspector" aria-label="Position details">
            <div className="org-chart-inspectorTop">
              <h3>{selected.title}</h3>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close position details"
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <p>
              {statusLabel(selected.status)} ·{" "}
              {selected.jobGradeCode ?? "Grade not recorded"} ·{" "}
              {selected.fte.toFixed(2)} FTE
            </p>
            <dl>
              <dt>Reports to</dt>
              <dd>
                {reportingManager?.title ?? "No reporting position recorded"}
              </dd>
              <dt>Team</dt>
              <dd>
                {data.teams?.find((t) => t.id === selected.teamId)?.name ??
                  "Direct organizational position"}
              </dd>
            </dl>
            {canEdit && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onOpenPosition(selected)}
              >
                Open position
                <ArrowUpRight aria-hidden="true" />
              </Button>
            )}
          </aside>
        )}
      </div>
      <div className="org-chart-legend">
        <div>
          <span>
            <i />
            Organizational placement
          </span>
          <span>
            <i className="org-chart-dashed" />
            Saved reporting line · select a position
          </span>
        </div>
        <p id="org-chart-navigation">
          Drag background to pan · Ctrl + scroll to zoom · Arrow keys to pan
        </p>
      </div>
    </section>
  );
}
