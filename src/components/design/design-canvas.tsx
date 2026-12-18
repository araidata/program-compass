"use client";
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Background,
  BaseEdge,
  ConnectionMode,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  NodeResizer,
  Panel,
  Position,
  ReactFlow,
  useInternalNode,
  useReactFlow,
  useViewport,
  ViewportPortal,
  type InternalNode,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeChangeset,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/base.css";
import {
  AlertTriangle,
  AlignHorizontalJustifyCenter,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ArrowLeftRight,
  ArrowRight,
  CornerDownRight,
  Ellipsis,
  Merge,
  Minus,
  RotateCcw,
  Slash,
  Sparkles,
  Spline,
  UnfoldHorizontal,
  X,
} from "lucide-react";
import {
  componentSchema,
  effectiveOption,
  flowSchema,
  flowTones,
  inLayer,
  selectedOption,
  type CanvasContent,
  type CombinationResult,
  type ComponentKind,
  type DesignComponent,
  type DesignFlow,
  type DesignLane,
  type DesignNote,
  type DesignZone,
  type NoteTone,
  type FlowTone,
  type LineShape,
  type Side,
  type EffectiveOption,
  type TechRef,
} from "@/lib/domain/solution-design";
import { kindMeta, newId, vendorHue, zoneColors } from "./model";
import {
  arrange,
  lineEnds,
  lineGeometry,
  nearestAt,
  nearestSide,
  pointAt,
  sidePoint,
  type Arrange,
  type Box,
  type Ends,
  type Pt,
} from "./design-lines";

export type Selection = {
  type: "component" | "flow" | "zone" | "note";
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
  editable: boolean;
};
type ZoneData = { z: DesignZone; color: string; editable: boolean };
type NoteData = { n: DesignNote };

export const NOTE_TONE_LABEL: Record<NoteTone, string> = {
  info: "Note",
  risk: "Limitation",
  validate: "To validate",
  decision: "Decision",
};
type FlowData = {
  flow: DesignFlow;
  ends: Ends;
  shape: LineShape;
  ghost: boolean;
  critical: boolean;
  dim: boolean;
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
  const sizer = useContext(NodeSizeContext);
  const [liveWidth, setLiveWidth] = useState<number | null>(null);
  const width = liveWidth ?? c.width ?? NODE_W;
  const startResize = (e: React.PointerEvent<HTMLElement>) => {
    if (!sizer || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const x0 = sizer.toFlow(e.clientX, e.clientY).x;
    const w0 = width;
    const at = (ev: PointerEvent) =>
      Math.min(
        800,
        Math.max(
          120,
          Math.round((w0 + sizer.toFlow(ev.clientX, ev.clientY).x - x0) / 4) *
            4,
        ),
      );
    const move = (ev: PointerEvent) => setLiveWidth(at(ev));
    const up = (ev: PointerEvent) => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      setLiveWidth(null);
      sizer.commit(c.id, at(ev));
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  };
  return (
    <div
      className="sd-node"
      style={
        {
          width,
          "--nc": c.color ? (zoneColors[c.color] ?? undefined) : undefined,
        } as React.CSSProperties
      }
      data-color={c.color || undefined}
      data-selected={selected || undefined}
      data-ghost={ghost || undefined}
      data-critical={critical || undefined}
      data-platform={c.options.length > 1 || undefined}
    >
      {selected && data.editable && sizer ? (
        <span
          className="sd-node-width nodrag nopan"
          title="Drag to change the width"
          aria-hidden="true"
          onPointerDown={startResize}
        />
      ) : null}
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
      ) : c.current ? (
        // Nothing proposed: what runs today simply carries into the target.
        <div className="sd-pick" title="In place today; no change planned">
          <Avatar name={c.current.vendor || c.current.name} />
          <span className="truncate">{c.current.name}</span>
        </div>
      ) : null}
      {view === "target" &&
      pick &&
      !pick.keepsCurrent &&
      (pick.deployHours || pick.hoursPerMonth) ? (
        <div className="sd-hours">
          {pick.deployHours ? (
            <span data-tone="deploy">
              {pick.deployHours.toLocaleString()} h to deploy
            </span>
          ) : null}
          {pick.hoursPerMonth ? (
            <span data-tone={pick.hoursPerMonth < 0 ? "save" : "add"}>
              {pick.hoursPerMonth < 0 ? "Saves" : "Adds"}{" "}
              {Math.abs(pick.hoursPerMonth).toLocaleString()} h/mo
            </span>
          ) : null}
        </div>
      ) : null}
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

/** A callout pinned to the canvas: limitation, assumption or open question. */
const NoteNode = memo(function NoteNode({
  data,
  selected,
}: NodeProps<Node<NoteData, "note">>) {
  const { n } = data;
  return (
    <div
      className="sd-note"
      data-tone={n.tone}
      data-selected={selected || undefined}
      style={{ width: n.width }}
    >
      <div className="sd-note-head">
        {n.number != null ? (
          <span className="sd-note-num">{n.number}</span>
        ) : null}
        <span className="sd-note-kind">{NOTE_TONE_LABEL[n.tone]}</span>
      </div>
      {n.title ? <p className="sd-note-title">{n.title}</p> : null}
      {n.text ? <p className="sd-note-text">{n.text}</p> : null}
    </div>
  );
});

/** Column headings and guides drawn in canvas space, behind the boxes. */
function Lanes({
  lanes,
  top,
  bottom,
}: {
  lanes: DesignLane[];
  top: number;
  bottom: number;
}) {
  if (!lanes.length) return null;
  return (
    <ViewportPortal>
      {lanes.map((l, i) => (
        <div
          key={l.id}
          className="sd-lane"
          aria-hidden="true"
          style={{
            transform: `translate(${l.x}px, ${top}px)`,
            width: l.width,
            height: bottom - top,
          }}
        >
          <span className="sd-lane-label">
            <b>{String(i + 1).padStart(2, "0")}</b>
            {l.label}
          </span>
        </div>
      ))}
    </ViewportPortal>
  );
}

const NOTE_TONES: NoteTone[] = ["risk", "validate", "decision", "info"];

/** What the line colours, dashes and numbers mean on this diagram. */
function Legend({
  flows,
  notes,
}: {
  flows: DesignFlow[];
  notes: DesignNote[];
}) {
  const tones = flowTones.filter((t) => flows.some((f) => f.tone === t));
  const dashed = flows.some((f) => f.secondary);
  const steps = flows.some((f) => f.step != null);
  const noteTones = NOTE_TONES.filter((t) => notes.some((n) => n.tone === t));
  if (!tones.length && !noteTones.length) return null;
  return (
    <Panel position="bottom-right" className="sd-legend" aria-label="Legend">
      <p>Legend</p>
      <ul>
        {tones.map((t) => (
          <li key={t}>
            <i className="sd-legend-line" data-line={t} />
            {t === "default" ? "Other / workflow" : TONE_LABEL[t]}
          </li>
        ))}
        {dashed ? (
          <li>
            <i className="sd-legend-line" data-dashed />
            Unconfirmed or to validate
          </li>
        ) : null}
        {steps ? (
          <li>
            <b className="sd-step">1</b>
            Incident path, in order
          </li>
        ) : null}
        {noteTones.map((t) => (
          <li key={t}>
            <i className="sd-legend-note" data-tone={t} />
            {NOTE_TONE_LABEL[t]}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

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

type LineCtx = {
  editable: boolean;
  boxes: ReadonlyMap<string, Box>;
  toFlow: (x: number, y: number) => Pt;
  preview: (id: string, patch: Partial<DesignFlow> | null) => void;
  commit: (id: string, patch: Partial<DesignFlow>) => void;
  select: (id: string) => void;
};
const LineContext = createContext<LineCtx | null>(null);
const NodeSizeContext = createContext<{
  toFlow: (x: number, y: number) => Pt;
  commit: (id: string, width: number) => void;
} | null>(null);

const TONE_LABEL: Record<FlowTone, string> = {
  default: "Default",
  data: "Logs / data",
  control: "Response / control",
  identity: "Identity",
  alert: "Alerts / incidents",
};

const boxOf = (n: InternalNode): Box => ({
  x: n.internals.positionAbsolute.x,
  y: n.internals.positionAbsolute.y,
  w: n.measured.width ?? NODE_W,
  h: n.measured.height ?? 80,
});

/** Keeps handles and toolbars the same on-screen size at any zoom. */
const pinned = (p: Pt, zoom: number, extra = "") => ({
  transform: `translate(${p.x}px, ${p.y}px) scale(${1 / zoom}) ${extra}`,
});

/** A connection: sides, path, label position and style are all adjustable. */
function FlowEdge({
  id,
  source,
  target,
  data,
  selected,
}: EdgeProps<Edge<FlowData>>) {
  const ctx = useContext(LineContext)!;
  const { zoom } = useViewport();
  const [endDrag, setEndDrag] = useState<{
    p: Pt;
    hit: { id: string; side: Side } | null;
  } | null>(null);
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  if (!s || !t || !data) return null;
  const f = data.flow;
  const g = lineGeometry(
    boxOf(s),
    boxOf(t),
    data.ends,
    data.shape,
    f.bendX,
    f.bendY,
  );
  const labelPt = pointAt(g.samples, f.labelAt);
  const edit = ctx.editable && !data.ghost;

  const drag =
    (onMove: (p: Pt) => void, onUp: (p: Pt) => void) =>
    (e: React.PointerEvent<HTMLElement>) => {
      if (!edit || e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      ctx.select(id);
      const el = e.currentTarget;
      el.setPointerCapture(e.pointerId);
      const move = (ev: PointerEvent) =>
        onMove(ctx.toFlow(ev.clientX, ev.clientY));
      const up = (ev: PointerEvent) => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", up);
        onUp(ctx.toFlow(ev.clientX, ev.clientY));
      };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
    };

  const labelDrag = drag(
    (p) => ctx.preview(id, { labelAt: nearestAt(g.samples, p) }),
    (p) => ctx.commit(id, { labelAt: nearestAt(g.samples, p) }),
  );
  const bendDrag = (() => {
    const bend = g.bend;
    if (!bend) return undefined;
    let start: Pt | null = null;
    const patch = (p: Pt) => {
      start ??= p;
      return {
        bendX: Math.round(f.bendX + (bend.axis !== "y" ? p.x - start.x : 0)),
        bendY: Math.round(f.bendY + (bend.axis !== "x" ? p.y - start.y : 0)),
      };
    };
    return (e: React.PointerEvent<HTMLElement>) => {
      start = ctx.toFlow(e.clientX, e.clientY);
      drag(
        (p) => ctx.preview(id, patch(p)),
        (p) => ctx.commit(id, patch(p)),
      )(e);
    };
  })();
  const endHandle = (end: "from" | "to") =>
    drag(
      (p) =>
        setEndDrag({
          p,
          hit: ctx.boxes.size ? nearestSide(ctx.boxes, p) : null,
        }),
      (p) => {
        setEndDrag(null);
        const hit = nearestSide(ctx.boxes, p);
        const other = end === "from" ? f.to : f.from;
        if (!hit || hit.id === other) return;
        ctx.commit(
          id,
          end === "from"
            ? { from: hit.id, fromSide: hit.side }
            : { to: hit.id, toSide: hit.side },
        );
      },
    );

  const marker = `url(#sd-arrow-${data.ghost ? "default" : f.tone})`;
  const cls = [
    "sd-edge",
    `tone-${f.tone}`,
    f.secondary && "is-secondary",
    data.ghost && "is-ghost",
    data.critical && "is-critical",
    // Numbered lines are the story path: they carry the moving dash.
    f.step != null && !f.secondary && !data.ghost && "is-path",
    selected && "is-selected",
    data.dim && "is-dim",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <>
      <BaseEdge
        id={id}
        path={g.path}
        className={cls}
        markerEnd={f.arrow !== "none" ? marker : undefined}
        markerStart={f.arrow === "both" ? marker : undefined}
        interactionWidth={18}
      />
      <EdgeLabelRenderer>
        {f.label || f.step != null ? (
          <span
            className="sd-edge-label nodrag nopan"
            data-step={f.step != null || undefined}
            data-ghost={data.ghost || undefined}
            data-edit={edit || undefined}
            data-dim={data.dim || undefined}
            data-selected={selected || undefined}
            title={edit ? "Drag along the line to move the label" : undefined}
            style={{
              transform: `translate(-50%, -50%) translate(${labelPt.x}px, ${labelPt.y}px)`,
            }}
            onPointerDown={labelDrag}
          >
            {f.step != null ? (
              <b className="sd-step" data-tone={f.tone}>
                {f.step}
              </b>
            ) : null}
            {f.label}
          </span>
        ) : null}
        {selected && edit ? (
          <>
            {(["from", "to"] as const).map((end) => (
              <span
                key={end}
                className="sd-line-end nodrag nopan"
                title="Drag onto any side of a box"
                style={pinned(
                  end === "from" ? g.a : g.b,
                  zoom,
                  "translate(-50%, -50%)",
                )}
                onPointerDown={endHandle(end)}
              />
            ))}
            {g.bend && bendDrag ? (
              <span
                className="sd-line-bend nodrag nopan"
                data-axis={g.bend.axis}
                title="Drag to move the line"
                style={pinned(g.bend, zoom, "translate(-50%, -50%)")}
                onPointerDown={bendDrag}
              />
            ) : null}
            {!endDrag ? (
              <LineToolbar
                flow={f}
                shape={data.shape}
                style={pinned(
                  pointAt(g.samples, 0.5),
                  zoom,
                  "translate(-50%, calc(-100% - 22px))",
                )}
                onPatch={(patch) => ctx.commit(id, patch)}
              />
            ) : null}
          </>
        ) : null}
        {endDrag
          ? [...ctx.boxes].flatMap(([bid, b]) =>
              (["top", "right", "bottom", "left"] as const).map((side) => (
                <span
                  key={bid + side}
                  className="sd-line-target"
                  data-hot={
                    (endDrag.hit?.id === bid && endDrag.hit.side === side) ||
                    undefined
                  }
                  style={pinned(
                    sidePoint(b, side),
                    zoom,
                    "translate(-50%, -50%)",
                  )}
                />
              )),
            )
          : null}
      </EdgeLabelRenderer>
    </>
  );
}

function LineToolbar({
  flow: f,
  shape,
  style,
  onPatch,
}: {
  flow: DesignFlow;
  shape: LineShape;
  style: React.CSSProperties;
  onPatch: (patch: Partial<DesignFlow>) => void;
}) {
  const seg = <T extends string | null>(
    value: T,
    current: T,
    label: string,
    icon: React.ReactNode,
    patch: Partial<DesignFlow>,
  ) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={value === current}
      onClick={() => onPatch(patch)}
    >
      {icon}
    </button>
  );
  return (
    <div
      className="sd-line-bar nodrag nopan"
      role="toolbar"
      aria-label="Line style"
      style={style}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span className="sd-line-seg">
        {seg(null, f.shape, `Diagram default (${shape})`, "Auto", {
          shape: null,
          bendX: 0,
          bendY: 0,
        })}
        {seg("curved", f.shape, "Curved", <Spline />, {
          shape: "curved",
          bendX: 0,
          bendY: 0,
        })}
        {seg("elbow", f.shape, "Elbow", <CornerDownRight />, {
          shape: "elbow",
          bendX: 0,
          bendY: 0,
        })}
        {seg("straight", f.shape, "Straight", <Slash />, {
          shape: "straight",
          bendX: 0,
          bendY: 0,
        })}
      </span>
      <span className="sd-line-seg">
        {seg("end", f.arrow, "Arrow at the end", <ArrowRight />, {
          arrow: "end",
        })}
        {seg("both", f.arrow, "Arrows both ways", <ArrowLeftRight />, {
          arrow: "both",
        })}
        {seg("none", f.arrow, "No arrow", <Minus />, { arrow: "none" })}
      </span>
      <span className="sd-line-seg">
        {seg(
          "on",
          f.joinEnds ? "on" : "off",
          "Join at centre: both ends sit at the middle of their side",
          <Merge />,
          { joinEnds: !f.joinEnds },
        )}
        {seg(
          "on",
          f.secondary ? "on" : "off",
          "Dashed (secondary flow, not a delivery dependency)",
          <Ellipsis />,
          { secondary: !f.secondary },
        )}
      </span>
      <span className="sd-line-tones">
        {flowTones.map((t) => (
          <button
            key={t}
            type="button"
            data-tone={t}
            title={TONE_LABEL[t]}
            aria-label={`Colour: ${TONE_LABEL[t]}`}
            aria-pressed={f.tone === t}
            onClick={() => onPatch({ tone: t })}
          />
        ))}
      </span>
      <button
        type="button"
        className="sd-line-reset"
        title="Back to automatic sides, path and label position"
        onClick={() =>
          onPatch({
            fromSide: null,
            toSide: null,
            bendX: 0,
            bendY: 0,
            labelAt: 0.5,
          })
        }
      >
        <RotateCcw /> Auto
      </button>
    </div>
  );
}

const nodeTypes = { component: ComponentNode, zone: ZoneNode, note: NoteNode };
const edgeTypes = { flow: FlowEdge };

const NODE_W = 184;
/** Zoom limits in percent, shared with the typed zoom field. */
export const ZOOM_MIN = 10;
export const ZOOM_MAX = 400;
const FIT = {
  padding: { top: "128px", bottom: "92px", left: "72px", right: "28px" },
} as const;
/** Lane headings sit above the boxes, so leave room for them under the top bars. */
const FIT_LANES = {
  padding: { ...FIT.padding, top: "188px" },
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
  // A line being dragged shows live before it is saved.
  const [draft, setDraft] = useState<{
    id: string;
    patch: Partial<DesignFlow>;
  } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  // Shift/Ctrl-click selection for Arrange; empty means single selection.
  const [multi, setMulti] = useState<ReadonlySet<string>>(new Set());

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
          selected: multi.size
            ? multi.has(c.id)
            : selection?.type === "component" && selection.id === c.id,
          data: {
            c,
            view,
            pick,
            pickIndex: raw ? c.options.indexOf(raw) : -1,
            badge,
            conflict: conflicts.get(c.id) ?? null,
            ghost: ghostIds.has(c.id),
            critical: view === "target" && critical.has(c.id),
            editable: canEdit && !preview && !ghostIds.has(c.id),
          },
        };
      });
    const notes: Node[] = shown.notes
      .filter((n) => inLayer(n.layer, view))
      .map((n) => ({
        id: `note:${n.id}`,
        type: "note",
        position: { x: n.x, y: n.y },
        zIndex: 2,
        draggable: canEdit && !preview,
        selected: selection?.type === "note" && selection.id === n.id,
        data: { n },
      }));
    return [...zones, ...comps, ...notes];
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
    multi,
    preview,
  ]);

  // Live node state keeps React Flow's measurements while the doc stays canonical.
  const [nodes, setNodes] = useState<Node[]>(built);
  const [lastBuilt, setLastBuilt] = useState(built);
  if (lastBuilt !== built) {
    setLastBuilt(built);
    const measured = new Map(nodes.map((n) => [n.id, n.measured]));
    setNodes(built.map((n) => ({ ...n, measured: measured.get(n.id) })));
  }

  const flows = useMemo(
    () =>
      shown.flows
        .filter((f) => inLayer(f.layer, view))
        .map((f) => (draft?.id === f.id ? { ...f, ...draft.patch } : f)),
    [shown, view, draft],
  );
  const boxes = useMemo(() => {
    const m = new Map<string, Box>();
    for (const n of nodes)
      if (n.type === "component")
        m.set(n.id, {
          x: n.position.x,
          y: n.position.y,
          w: n.measured?.width ?? NODE_W,
          h: n.measured?.height ?? 80,
        });
    return m;
  }, [nodes]);
  const edges = useMemo((): Edge<FlowData>[] => {
    const ends = lineEnds(flows, boxes, shown.spreadEnds);
    return flows.flatMap((f) => {
      const e = ends.get(f.id);
      if (!e) return [];
      return [
        {
          id: f.id,
          source: f.from,
          target: f.to,
          type: "flow",
          selected: selection?.type === "flow" && selection.id === f.id,
          data: {
            flow: f,
            ends: e,
            shape: f.shape ?? shown.lineShape,
            ghost: ghostIds.has(f.id),
            critical:
              view === "target" && critical.has(f.from) && critical.has(f.to),
            dim: !!hover && f.from !== hover && f.to !== hover,
          },
        },
      ];
    });
  }, [
    flows,
    boxes,
    shown.lineShape,
    shown.spreadEnds,
    selection,
    ghostIds,
    critical,
    view,
    hover,
  ]);
  // Vertical reach of the lane guides: everything drawn on this view.
  const extent = useMemo(() => {
    let top = Infinity;
    let bottom = -Infinity;
    for (const z of shown.zones)
      if (inLayer(z.layer, view)) {
        top = Math.min(top, z.y);
        bottom = Math.max(bottom, z.y + z.height);
      }
    for (const b of boxes.values()) {
      top = Math.min(top, b.y);
      bottom = Math.max(bottom, b.y + b.h);
    }
    if (!Number.isFinite(top)) return { top: 0, bottom: 400 };
    return { top: top - 64, bottom: bottom + 24 };
  }, [shown.zones, boxes, view]);
  const focusIds = useMemo(() => {
    if (!hover) return null;
    const on = new Set([hover]);
    for (const f of flows)
      if (f.from === hover || f.to === hover) {
        on.add(f.from);
        on.add(f.to);
      }
    return on;
  }, [hover, flows]);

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
        notes: doc.notes.map((n) => {
          const m = moved.find((x) => x.id === `note:${n.id}`);
          return m
            ? { ...n, x: Math.round(m.position.x), y: Math.round(m.position.y) }
            : n;
        }),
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
  const fit = shown.lanes.length ? FIT_LANES : FIT;
  const lineCtx = useMemo(
    (): LineCtx => ({
      editable: canEdit && !preview,
      boxes,
      toFlow: (x, y) => screenToFlowPosition({ x, y }),
      preview: (id, patch) => setDraft(patch ? { id, patch } : null),
      commit: (id, patch) => {
        setDraft(null);
        onChange({
          ...doc,
          flows: doc.flows.map((f) => (f.id === id ? { ...f, ...patch } : f)),
        });
      },
      select: (id) => {
        setMulti(new Set());
        onSelect({ type: "flow", id });
      },
    }),
    [canEdit, preview, boxes, screenToFlowPosition, doc, onChange, onSelect],
  );
  const sizer = useMemo(
    () => ({
      toFlow: (x: number, y: number) => screenToFlowPosition({ x, y }),
      commit: (id: string, width: number) =>
        onChange({
          ...doc,
          components: doc.components.map((c) =>
            c.id === id ? { ...c, width } : c,
          ),
        }),
    }),
    [screenToFlowPosition, doc, onChange],
  );
  const styleAll = (patch: Partial<DesignComponent>) =>
    onChange({
      ...doc,
      components: doc.components.map((c) =>
        multi.has(c.id) ? { ...c, ...patch } : c,
      ),
    });
  const arrangeBy = (how: Arrange) => {
    const pos = arrange(
      [...multi].flatMap((id) => {
        const box = boxes.get(id);
        return box ? [{ id, box }] : [];
      }),
      how,
    );
    onChange({
      ...doc,
      components: doc.components.map((c) => {
        const p = pos.get(c.id);
        return p ? { ...c, x: Math.round(p.x), y: Math.round(p.y) } : c;
      }),
    });
  };
  useEffect(() => {
    if (fitSignal) void fitView({ ...fit, duration: 300 });
  }, [fitSignal, fitView, fit]);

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
          {flowTones.map((t) => (
            <marker
              key={t}
              id={`sd-arrow-${t}`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="8"
              markerHeight="8"
              orient="auto-start-reverse"
            >
              <path d="M0 1L9 5 0 9z" fill={`var(--sd-line-${t})`} />
            </marker>
          ))}
        </defs>
      </svg>
      {focusIds ? (
        <style>{`.sd-flow .react-flow__node-component:not(${[...focusIds]
          .map((i) => `[data-id="${i}"]`)
          .join(",")}){opacity:.4}`}</style>
      ) : null}
      <NodeSizeContext.Provider value={sizer}>
        <LineContext.Provider value={lineCtx}>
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
            minZoom={ZOOM_MIN / 100}
            maxZoom={ZOOM_MAX / 100}
            snapToGrid
            snapGrid={[4, 4]}
            fitView
            fitViewOptions={fit}
            elevateNodesOnSelect={false}
            proOptions={{ hideAttribution: true }}
            defaultEdgeOptions={{ markerEnd: { type: MarkerType.ArrowClosed } }}
            multiSelectionKeyCode={null}
            onNodeClick={(e, n) => {
              if (n.type === "note") {
                setMulti(new Set());
                onSelect({ type: "note", id: n.id.slice(5) });
                return;
              }
              if (
                n.type !== "zone" &&
                canEdit &&
                (e.shiftKey || e.ctrlKey || e.metaKey)
              ) {
                setMulti((m) => {
                  const next = new Set(m);
                  if (!next.size && selection?.type === "component")
                    next.add(selection.id);
                  if (next.has(n.id)) next.delete(n.id);
                  else next.add(n.id);
                  return next;
                });
                return;
              }
              setMulti(new Set());
              onSelect(
                n.type === "zone"
                  ? { type: "zone", id: n.id.slice(5) }
                  : { type: "component", id: n.id },
              );
            }}
            onNodeMouseEnter={(_, n) =>
              n.type === "component" && setHover(n.id)
            }
            onNodeMouseLeave={() => setHover(null)}
            onEdgeClick={(_, e) => {
              setMulti(new Set());
              onSelect({ type: "flow", id: e.id });
            }}
            onPaneClick={() => {
              setMulti(new Set());
              onSelect(null);
            }}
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
                  flowSchema.parse({
                    id,
                    from: source,
                    to: target,
                    layer: view === "current" ? "current" : "target",
                  }),
                ],
              });
              onSelect({ type: "flow", id });
            }}
            onNodeDragStart={(_, n) => {
              setHover(null);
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
                  return k
                    ? { ...x, position: { x: k.x + dx, y: k.y + dy } }
                    : x;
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
            <Lanes
              lanes={shown.lanes}
              top={extent.top}
              bottom={extent.bottom}
            />
            {shown.legend ? (
              <Legend
                flows={flows}
                notes={shown.notes.filter((n) => inLayer(n.layer, view))}
              />
            ) : null}
          </ReactFlow>
        </LineContext.Provider>
      </NodeSizeContext.Provider>
      {multi.size > 1 ? (
        <div
          className="sd-float sd-arrange"
          role="toolbar"
          aria-label="Arrange"
        >
          <span>{multi.size} selected</span>
          {(
            [
              ["left", "Align left edges", AlignStartVertical],
              ["top", "Align tops", AlignStartHorizontal],
              ["middle", "Align middles", AlignHorizontalJustifyCenter],
              ["across", "Space evenly across", AlignHorizontalSpaceAround],
              ["down", "Space evenly down", AlignVerticalSpaceAround],
            ] as const
          ).map(([how, label, Icon]) => (
            <button
              key={how}
              type="button"
              title={label}
              aria-label={label}
              disabled={(how === "across" || how === "down") && multi.size < 3}
              onClick={() => arrangeBy(how)}
            >
              <Icon />
            </button>
          ))}
          <button
            type="button"
            title="Match widths (widest)"
            aria-label="Match widths"
            onClick={() =>
              styleAll({
                width: Math.max(
                  ...[...multi].map((id) =>
                    Math.round(boxes.get(id)?.w ?? NODE_W),
                  ),
                ),
              })
            }
          >
            <UnfoldHorizontal />
          </button>
          <span className="sd-arrange-colours">
            {[["", "var(--border)"], ...Object.entries(zoneColors)].map(
              ([k, v]) => (
                <button
                  key={k || "none"}
                  type="button"
                  title={k ? `Colour: ${k}` : "No colour"}
                  aria-label={k ? `Colour ${k}` : "No colour"}
                  style={{ background: v }}
                  onClick={() => styleAll({ color: k || null })}
                />
              ),
            )}
          </span>
          <button
            type="button"
            title="Clear selection"
            aria-label="Clear selection"
            onClick={() => setMulti(new Set())}
          >
            <X />
          </button>
        </div>
      ) : null}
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
