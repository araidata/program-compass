"use client";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BaseEdge,
  ConnectionMode,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  NodeResizer,
  Position,
  ReactFlow,
  getBezierPath,
  useInternalNode,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeChangeset,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/base.css";
import { AlertTriangle, Sparkles } from "lucide-react";
import {
  componentSchema,
  effectiveOption,
  inLayer,
  selectedOption,
  type CanvasContent,
  type CombinationResult,
  type ComponentKind,
  type DesignComponent,
  type DesignZone,
  type EffectiveOption,
  type TechRef,
} from "@/lib/domain/solution-design";
import { kindMeta, newId, vendorHue, zoneColors } from "./model";

export type Selection = {
  type: "component" | "flow" | "zone";
  id: string;
} | null;
export type View = "current" | "target";

type ComponentData = {
  c: DesignComponent;
  view: View;
  pick: EffectiveOption | null;
  pickIndex: number;
  badge: { text: string; tone: string } | null;
  conflict: string | null;
  ghost: boolean;
  critical: boolean;
};
type ZoneData = { z: DesignZone; color: string; editable: boolean };
type FlowData = {
  label: string;
  secondary: boolean;
  ghost: boolean;
  critical: boolean;
};

export function Avatar({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <span
      className="sd-avatar"
      style={{ background: vendorHue(name || "?"), width: size, height: size }}
      aria-hidden="true"
    >
      {(name || "?").trim()[0]?.toUpperCase()}
    </span>
  );
}

const ComponentNode = memo(function ComponentNode({
  data,
  selected,
}: NodeProps<Node<ComponentData, "component">>) {
  const { c, view, pick, badge, conflict, ghost, critical } = data;
  const Icon = kindMeta[c.kind].icon;
  const current = view === "current" ? c.current : null;
  return (
    <div
      className="sd-node"
      data-selected={selected || undefined}
      data-ghost={ghost || undefined}
      data-critical={critical || undefined}
      data-platform={c.options.length > 1 || undefined}
    >
      {badge ? (
        <span className="sd-badge" data-tone={badge.tone}>
          {badge.text}
        </span>
      ) : null}
      {(["Top", "Right", "Bottom", "Left"] as const).map((side) => (
        <Handle
          key={side}
          id={side}
          type="source"
          position={Position[side]}
          className="sd-handle"
        />
      ))}
      <div className="sd-node-head">
        <span className="sd-node-icon">
          <Icon aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="sd-eyebrow">{kindMeta[c.kind].label}</span>
          <span className="sd-node-title">{c.label}</span>
        </span>
      </div>
      {view === "current" ? (
        current ? (
          <div className="sd-pick">
            <Avatar name={current.vendor || current.name} />
            <span className="truncate">{current.name}</span>
          </div>
        ) : null
      ) : pick ? (
        <div className="sd-pick">
          <Avatar name={pick.vendor || pick.name} />
          <span className="truncate">{pick.name}</span>
          {c.options.length > 1 ? (
            <span
              className="sd-dots"
              aria-label={`${c.options.length} options`}
            >
              {c.options.map((o, i) => (
                <i key={o.id} data-on={i === data.pickIndex || undefined} />
              ))}
            </span>
          ) : null}
        </div>
      ) : (
        <div className="sd-pick text-subtle-foreground">No solution yet</div>
      )}
      {conflict && view === "target" ? (
        <div className="sd-warn">
          <AlertTriangle aria-hidden="true" className="size-3" />
          {conflict}
        </div>
      ) : null}
    </div>
  );
});

const ZoneNode = memo(function ZoneNode({
  data,
  selected,
}: NodeProps<Node<ZoneData, "zone">>) {
  return (
    <div
      className="sd-zone"
      style={{ "--zc": data.color } as React.CSSProperties}
    >
      <NodeResizer
        isVisible={selected && data.editable}
        minWidth={120}
        minHeight={80}
        lineClassName="sd-resize-line"
        handleClassName="sd-resize-handle"
      />
      <span className="sd-zone-label">
        <i />
        {data.z.label}
      </span>
    </div>
  );
});

function sideOf(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) {
  const dx = b.x + b.w / 2 - (a.x + a.w / 2);
  const dy = b.y + b.h / 2 - (a.y + a.h / 2);
  if (Math.abs(dx) > Math.abs(dy) * 0.8)
    return dx > 0
      ? { pos: Position.Right, x: a.x + a.w, y: a.y + a.h / 2 }
      : { pos: Position.Left, x: a.x, y: a.y + a.h / 2 };
  return dy > 0
    ? { pos: Position.Bottom, x: a.x + a.w / 2, y: a.y + a.h }
    : { pos: Position.Top, x: a.x + a.w / 2, y: a.y };
}

/** Floating edge: attaches to whichever sides face each other. */
function FlowEdge({
  id,
  source,
  target,
  data,
  selected,
}: EdgeProps<Edge<FlowData>>) {
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  if (!s || !t) return null;
  const box = (n: typeof s) => ({
    x: n.internals.positionAbsolute.x,
    y: n.internals.positionAbsolute.y,
    w: n.measured.width ?? 180,
    h: n.measured.height ?? 80,
  });
  const a = sideOf(box(s), box(t));
  const b = sideOf(box(t), box(s));
  const [path, lx, ly] = getBezierPath({
    sourceX: a.x,
    sourceY: a.y,
    sourcePosition: a.pos,
    targetX: b.x,
    targetY: b.y,
    targetPosition: b.pos,
  });
  const cls = [
    "sd-edge",
    data?.secondary ? "is-secondary" : "",
    data?.ghost ? "is-ghost" : "",
    data?.critical ? "is-critical" : "",
    selected ? "is-selected" : "",
  ].join(" ");
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        className={cls}
        markerEnd="url(#sd-arrow)"
        interactionWidth={16}
      />
      {data?.label ? (
        <EdgeLabelRenderer>
          <span
            className="sd-edge-label nodrag nopan"
            data-ghost={data.ghost || undefined}
            style={{
              transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)`,
            }}
          >
            {data.label}
          </span>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

const nodeTypes = { component: ComponentNode, zone: ZoneNode };
const edgeTypes = { flow: FlowEdge };

const NODE_W = 184;
const FIT = {
  padding: { top: "128px", bottom: "92px", left: "72px", right: "28px" },
} as const;

export function DesignCanvas({
  doc,
  onChange,
  view,
  combinationId,
  result,
  selection,
  onSelect,
  techs,
  preview,
  canEdit,
  fitSignal,
}: {
  doc: CanvasContent;
  onChange: (next: CanvasContent) => void;
  view: View;
  combinationId: string | null;
  result: CombinationResult;
  selection: Selection;
  onSelect: (s: Selection) => void;
  techs: ReadonlyMap<string, TechRef>;
  preview: CanvasContent | null;
  canEdit: boolean;
  fitSignal: number;
}) {
  const shown = preview ?? doc;
  const ghostIds = useMemo(() => {
    if (!preview) return new Set<string>();
    const known = new Set([
      ...doc.components.map((c) => c.id),
      ...doc.flows.map((f) => f.id),
    ]);
    return new Set(
      [
        ...preview.components.map((c) => c.id),
        ...preview.flows.map((f) => f.id),
      ].filter((x) => !known.has(x)),
    );
  }, [doc, preview]);
  const combo =
    shown.combinations.find((c) => c.id === combinationId) ??
    shown.combinations[0];
  const conflicts = useMemo(
    () => new Map(result.conflicts.map((c) => [c.componentId, c.message])),
    [result],
  );
  const critical = useMemo(() => new Set(result.criticalPath), [result]);

  const built = useMemo((): Node[] => {
    const zones: Node[] = shown.zones
      .filter((z) => inLayer(z.layer, view))
      .map((z) => ({
        id: `zone:${z.id}`,
        type: "zone",
        position: { x: z.x, y: z.y },
        style: { width: z.width, height: z.height },
        zIndex: -1,
        draggable: canEdit,
        selected: selection?.type === "zone" && selection.id === z.id,
        data: {
          z,
          color: zoneColors[z.color] ?? zoneColors.slate,
          editable: canEdit,
        },
      }));
    const comps: Node[] = shown.components
      .filter((c) => inLayer(c.layer, view))
      .map((c) => {
        const raw = selectedOption(c, combo);
        const pick = raw ? effectiveOption(raw, techs) : null;
        const badge = ghostIds.has(c.id)
          ? { text: "Proposed", tone: "ai" }
          : c.badge
            ? c.badge.text
              ? c.badge
              : null
            : view === "current"
              ? !inLayer(c.layer, "target") && c.current
                ? { text: "Eliminated", tone: "critical" }
                : c.current &&
                    c.options.length &&
                    !c.options.every((o) => o.keepsCurrent)
                  ? { text: "Under review", tone: "neutral" }
                  : null
              : c.layer === "target"
                ? { text: "New", tone: "positive" }
                : c.current && pick && !pick.keepsCurrent
                  ? { text: `Replaces ${c.current.name}`, tone: "caution" }
                  : null;
        return {
          id: c.id,
          type: "component",
          position: { x: c.x, y: c.y },
          draggable: canEdit && !ghostIds.has(c.id),
          selected: selection?.type === "component" && selection.id === c.id,
          data: {
            c,
            view,
            pick,
            pickIndex: raw ? c.options.indexOf(raw) : -1,
            badge,
            conflict: conflicts.get(c.id) ?? null,
            ghost: ghostIds.has(c.id),
            critical: view === "target" && critical.has(c.id),
          },
        };
      });
    return [...zones, ...comps];
  }, [
    shown,
    view,
    combo,
    techs,
    ghostIds,
    conflicts,
    critical,
    selection,
    canEdit,
  ]);

  // Live node state keeps React Flow's measurements while the doc stays canonical.
  const [nodes, setNodes] = useState<Node[]>(built);
  const [lastBuilt, setLastBuilt] = useState(built);
  if (lastBuilt !== built) {
    setLastBuilt(built);
    const measured = new Map(nodes.map((n) => [n.id, n.measured]));
    setNodes(built.map((n) => ({ ...n, measured: measured.get(n.id) })));
  }

  const edges = useMemo(
    (): Edge<FlowData>[] =>
      shown.flows
        .filter((f) => inLayer(f.layer, view))
        .map((f) => ({
          id: f.id,
          source: f.from,
          target: f.to,
          type: "flow",
          selected: selection?.type === "flow" && selection.id === f.id,
          data: {
            label: f.label,
            secondary: f.secondary,
            ghost: ghostIds.has(f.id),
            critical:
              view === "target" && critical.has(f.from) && critical.has(f.to),
          },
        })),
    [shown, view, selection, ghostIds, critical],
  );

  const dragOrigin = useRef<{
    zone: string;
    x: number;
    y: number;
    kids: Map<string, { x: number; y: number }>;
  } | null>(null);

  const onNodesChange = useCallback((changes: NodeChangeset<Node>) => {
    setNodes((ns) => changes.applyTo(ns));
  }, []);

  const commitPositions = useCallback(
    (moved: Node[]) => {
      const byId = new Map(nodes.map((n) => [n.id, n]));
      for (const m of moved) byId.set(m.id, m);
      const zoneBoxes = doc.zones.map((z) => {
        const n = byId.get(`zone:${z.id}`);
        return { z, x: n?.position.x ?? z.x, y: n?.position.y ?? z.y };
      });
      const next: CanvasContent = {
        ...doc,
        zones: zoneBoxes.map(({ z, x, y }) => ({
          ...z,
          x: Math.round(x),
          y: Math.round(y),
        })),
        components: doc.components.map((c) => {
          const n = byId.get(c.id);
          if (!n) return c;
          const x = Math.round(n.position.x);
          const y = Math.round(n.position.y);
          if (
            !moved.some((m) => m.id === c.id) &&
            !dragOrigin.current?.kids.has(c.id)
          )
            return c;
          // Re-home a component into whichever boundary its centre lands in.
          const cx = x + (n.measured?.width ?? NODE_W) / 2;
          const cy = y + (n.measured?.height ?? 80) / 2;
          const home = [...zoneBoxes]
            .reverse()
            .find(
              ({ z, x: zx, y: zy }) =>
                inLayer(z.layer, view) &&
                cx >= zx &&
                cx <= zx + z.width &&
                cy >= zy &&
                cy <= zy + z.height,
            );
          return { ...c, x, y, zoneId: home?.z.id ?? null };
        }),
      };
      onChange(next);
    },
    [doc, nodes, onChange, view],
  );

  const { fitView, screenToFlowPosition } = useReactFlow();
  useEffect(() => {
    if (fitSignal) void fitView({ ...FIT, duration: 300 });
  }, [fitSignal, fitView]);

  const addAt = useCallback(
    (kind: ComponentKind, x: number, y: number) => {
      const c = componentSchema.parse({
        id: newId(),
        label: `New ${kindMeta[kind].label.toLowerCase()}`,
        kind,
        x: Math.round(x - NODE_W / 2),
        y: Math.round(y - 30),
        layer: view === "current" ? "current" : "target",
      });
      onChange({ ...doc, components: [...doc.components, c] });
      onSelect({ type: "component", id: c.id });
    },
    [doc, onChange, onSelect, view],
  );

  return (
    <div
      className="sd-flow"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("application/x-design-kind"))
          e.preventDefault();
      }}
      onDrop={(e) => {
        const kind = e.dataTransfer.getData(
          "application/x-design-kind",
        ) as ComponentKind;
        if (!kind || !canEdit) return;
        e.preventDefault();
        const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
        addAt(kind, p.x, p.y);
      }}
    >
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        style={{ position: "absolute" }}
      >
        <defs>
          <marker
            id="sd-arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0 1L9 5 0 9z" fill="var(--subtle-foreground)" />
          </marker>
        </defs>
      </svg>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        connectionMode={ConnectionMode.Loose}
        nodesConnectable={canEdit && !preview}
        nodesDraggable={canEdit && !preview}
        elementsSelectable
        deleteKeyCode={null}
        minZoom={0.2}
        maxZoom={2}
        snapToGrid
        snapGrid={[4, 4]}
        fitView
        fitViewOptions={FIT}
        elevateNodesOnSelect={false}
        proOptions={{ hideAttribution: true }}
        defaultEdgeOptions={{ markerEnd: { type: MarkerType.ArrowClosed } }}
        onNodeClick={(_, n) =>
          onSelect(
            n.type === "zone"
              ? { type: "zone", id: n.id.slice(5) }
              : { type: "component", id: n.id },
          )
        }
        onEdgeClick={(_, e) => onSelect({ type: "flow", id: e.id })}
        onPaneClick={() => onSelect(null)}
        onConnect={({ source, target }) => {
          if (
            !source ||
            !target ||
            source === target ||
            source.startsWith("zone:") ||
            target.startsWith("zone:")
          )
            return;
          const id = newId();
          onChange({
            ...doc,
            flows: [
              ...doc.flows,
              {
                id,
                from: source,
                to: target,
                label: "",
                layer: view === "current" ? "current" : "target",
                secondary: false,
              },
            ],
          });
          onSelect({ type: "flow", id });
        }}
        onNodeDragStart={(_, n) => {
          if (n.type !== "zone") return;
          const zid = n.id.slice(5);
          dragOrigin.current = {
            zone: n.id,
            x: n.position.x,
            y: n.position.y,
            kids: new Map(
              doc.components
                .filter((c) => c.zoneId === zid && inLayer(c.layer, view))
                .map((c) => [c.id, { x: c.x, y: c.y }]),
            ),
          };
        }}
        onNodeDrag={(_, n) => {
          const o = dragOrigin.current;
          if (!o || o.zone !== n.id) return;
          const dx = n.position.x - o.x;
          const dy = n.position.y - o.y;
          setNodes((ns) =>
            ns.map((x) => {
              const k = o.kids.get(x.id);
              return k ? { ...x, position: { x: k.x + dx, y: k.y + dy } } : x;
            }),
          );
        }}
        onNodeDragStop={(_, n, dragged) => {
          const o = dragOrigin.current;
          const moved = [...dragged];
          if (o && o.zone === n.id)
            for (const id of o.kids.keys()) {
              const live = nodes.find((x) => x.id === id);
              if (live) moved.push(live);
            }
          commitPositions(moved);
          dragOrigin.current = null;
        }}
      >
        <Background gap={22} size={1.2} color="var(--sd-dot)" />
      </ReactFlow>
      <ZoneResizeSync doc={doc} nodes={nodes} onChange={onChange} />
      {preview ? (
        <div className="sd-preview-banner" role="status">
          <Sparkles aria-hidden="true" className="size-3.5" />
          Previewing copilot changes. Apply or discard them in the copilot
          panel.
        </div>
      ) : null}
    </div>
  );
}

/** Commits boundary resizes once the resize gesture settles. */
function ZoneResizeSync({
  doc,
  nodes,
  onChange,
}: {
  doc: CanvasContent;
  nodes: Node[];
  onChange: (next: CanvasContent) => void;
}) {
  useEffect(() => {
    const t = setTimeout(() => {
      let changed = false;
      const zones = doc.zones.map((z) => {
        const n = nodes.find((x) => x.id === `zone:${z.id}`);
        if (n?.resizing || !n?.measured?.width || !n.measured.height) return z;
        const width = Math.round(n.measured.width);
        const height = Math.round(n.measured.height);
        if (Math.abs(width - z.width) < 2 && Math.abs(height - z.height) < 2)
          return z;
        changed = true;
        return {
          ...z,
          width,
          height,
          x: Math.round(n.position.x),
          y: Math.round(n.position.y),
        };
      });
      if (changed) onChange({ ...doc, zones });
    }, 250);
    return () => clearTimeout(t);
  }, [doc, nodes, onChange]);
  return null;
}
