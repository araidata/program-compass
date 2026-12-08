import type { PositionView, WorkforceData } from "./workforce";
import { organizationPositions } from "./workforce-hierarchy";

export type OrgChartNode = {
  id: string;
  kind: "department" | "pillar" | "team" | "position" | "unplaced";
  title: string;
  parent: string | null;
  leader?: PositionView;
  position?: PositionView;
  positions: number;
  teams: number;
  children: string[];
  expanded: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
};
export type ChartEdge = { from: string; to: string; path: string };
type Branch = { node: OrgChartNode; children: Branch[]; width: number };

export function fitOrgChart(
  bounds: { width: number; height: number },
  viewport: { width: number; height: number },
  fitHeight: boolean,
) {
  return Math.max(
    0.2,
    Math.min(
      1,
      (viewport.width - 32) / bounds.width,
      fitHeight ? (viewport.height - 32) / bounds.height : 1,
    ),
  );
}

/** A transient rendering projection of native placement and leadership; never persisted. */
export function orgChart(
  data: WorkforceData,
  options: { focus?: string | null; expanded: ReadonlySet<string> },
) {
  const all = new Map<string, OrgChartNode>();
  const source = new Map(data.positions.map((p) => [p.id, p]));
  const addPosition = (p: PositionView, parent: string) => {
    const id = `position:${p.id}`;
    all.set(id, {
      id,
      title: p.title,
      kind: "position",
      position: p,
      parent,
      positions: 1,
      teams: 0,
      children: [],
      expanded: false,
      x: 0,
      y: 0,
      width: 248,
      height: 108,
    });
    return id;
  };
  const addUnit = (
    kind: "department" | "pillar" | "team",
    unit: { id: string; name: string; leadPositionId?: string | null },
    parent: string | null,
  ) => {
    const id = `${kind}:${unit.id}`;
    const members = organizationPositions(data, kind, unit.id);
    const direct = members.filter(
      (p) =>
        kind === "team" ||
        (kind === "pillar" && !p.teamId) ||
        (kind === "department" && !!p.departmentId),
    );
    const leader = source.get(unit.leadPositionId ?? "");
    const node: OrgChartNode = {
      id,
      kind,
      title: unit.name,
      parent,
      leader,
      positions: members.length,
      teams:
        kind === "team"
          ? 0
          : (data.teams ?? []).filter((t) =>
              kind === "pillar"
                ? t.pillarId === unit.id
                : data.pillars.some(
                    (p) => p.id === t.pillarId && p.departmentId === unit.id,
                  ),
            ).length,
      children: [],
      expanded: options.expanded.has(id),
      x: 0,
      y: 0,
      width: kind === "department" ? 324 : 264,
      height: 164,
    };
    all.set(id, node);
    if (kind === "department")
      for (const pillar of data.pillars.filter(
        (p) => p.departmentId === unit.id,
      ))
        node.children.push(addUnit("pillar", pillar, id));
    if (kind === "pillar")
      for (const team of (data.teams ?? [])
        .filter((t) => t.pillarId === unit.id)
        .sort(
          (a, b) =>
            Number(b.name.endsWith("Leadership")) -
            Number(a.name.endsWith("Leadership")),
        ))
        node.children.push(addUnit("team", team, id));
    for (const p of direct.filter((p) => p.id !== leader?.id))
      node.children.push(addPosition(p, id));
    return id;
  };
  const roots = (data.departments ?? []).map((d) =>
    addUnit("department", d, null),
  );
  for (const pillar of data.pillars.filter(
    (p) =>
      !p.departmentId ||
      !data.departments?.some((d) => d.id === p.departmentId),
  ))
    roots.push(addUnit("pillar", pillar, null));
  const placed = new Set(
    [...all.values()].flatMap((n) =>
      [n.position?.id, n.leader?.id].filter((s): s is string => !!s),
    ),
  );
  const unplaced = data.positions.filter((p) => !placed.has(p.id));
  if (unplaced.length) {
    const id = "unplaced";
    const node: OrgChartNode = {
      id,
      title: "Unplaced positions",
      kind: "unplaced",
      parent: null,
      positions: unplaced.length,
      teams: 0,
      children: [],
      expanded: options.expanded.has(id),
      x: 0,
      y: 0,
      width: 264,
      height: 164,
    };
    all.set(id, node);
    node.children = unplaced.map((p) => addPosition(p, id));
    roots.push(id);
  }
  const selected =
    options.focus && all.has(options.focus) ? all.get(options.focus)! : null;
  const rootIds = selected
    ? [selected.id]
    : roots.sort((a, b) => all.get(b)!.positions - all.get(a)!.positions);
  const breadcrumbs: OrgChartNode[] = [];
  let ancestor = selected;
  const visited = new Set<string>();
  while (ancestor && !visited.has(ancestor.id)) {
    visited.add(ancestor.id);
    breadcrumbs.unshift(ancestor);
    ancestor = ancestor.parent ? (all.get(ancestor.parent) ?? null) : null;
  }
  const branch = (id: string): Branch => {
    const node = { ...all.get(id)! };
    const children = node.expanded ? node.children.map(branch) : [];
    const rack =
      children.length > 0 && children.every((c) => c.node.kind === "position");
    const unitRack =
      children.length > 2 && children.every((c) => c.children.length === 0);
    const width =
      unitRack && !rack
        ? 584
        : rack
          ? children.length === 1
            ? 248
            : 560
          : children.reduce((n, c) => n + c.width, 0) +
            Math.max(0, children.length - 1) * 28;
    return { node, children, width: Math.max(node.width, width) };
  };
  const nodes: OrgChartNode[] = [],
    edges: ChartEdge[] = [];
  let bottom = 0;
  const layout = (b: Branch, left: number, top: number) => {
    const n = b.node;
    n.x = left + (b.width - n.width) / 2;
    n.y = top;
    nodes.push(n);
    bottom = Math.max(bottom, top + n.height);
    if (!b.children.length) return;
    const rack =
      b.children.every((c) => c.node.kind === "position") ||
      (b.children.length > 2 &&
        b.children.every((c) => c.children.length === 0));
    const rowHeight = Math.max(...b.children.map((c) => c.node.height)) + 24;
    let x = left;
    b.children.forEach((child, i) => {
      const childX = rack
        ? left +
          (b.children.length === 1
            ? (b.width - child.node.width) / 2
            : i % 2 === 0
              ? 0
              : b.width - child.node.width)
        : x;
      const childY =
        top + n.height + 64 + (rack ? Math.floor(i / 2) * rowHeight : 0);
      layout(child, childX, childY);
      const cx = n.x + n.width / 2,
        cy = n.y + n.height,
        target = child.node;
      edges.push({
        from: n.id,
        to: target.id,
        path:
          rack && b.children.length > 1
            ? `M ${cx} ${cy} V ${target.y + target.height / 2} H ${i % 2 === 0 ? target.x + target.width : target.x}`
            : `M ${cx} ${cy} V ${cy + 32} H ${target.x + target.width / 2} V ${target.y}`,
      });
      x += child.width + 28;
    });
  };
  let x = 32;
  const groups = rootIds.map(branch);
  for (const b of groups) {
    layout(b, x, 32);
    x += b.width + 64;
  }
  const positionNode = new Map<string, OrgChartNode>();
  for (const n of nodes) if (n.leader) positionNode.set(n.leader.id, n);
  for (const n of nodes) if (n.position) positionNode.set(n.position.id, n);
  const reporting: ChartEdge[] = [];
  for (const p of data.positions) {
    const from = p.managerPositionId
        ? positionNode.get(p.managerPositionId)
        : null,
      to = positionNode.get(p.id);
    if (from && to && from.id !== to.id)
      reporting.push({
        from: from.id,
        to: to.id,
        path: `M ${from.x + from.width / 2} ${from.y + from.height} V ${from.y + from.height + 20} H ${to.x + to.width / 2} V ${to.y}`,
      });
  }
  return {
    nodes,
    edges,
    reporting,
    positionNode,
    breadcrumbs,
    width: Math.max(320, x - 32),
    height: Math.max(250, bottom + 32),
    unplaced: unplaced.length,
    all,
  };
}
