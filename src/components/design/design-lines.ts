import type { LineShape, Side } from "@/lib/domain/solution-design";

export type Pt = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };
export type Ends = {
  fromSide: Side;
  toSide: Side;
  fromAt: number;
  toAt: number;
};
export type Geometry = {
  path: string;
  a: Pt;
  b: Pt;
  /** Drag point that moves the line's path, with the axes it may move along. */
  bend: (Pt & { axis: "x" | "y" | "xy" }) | null;
  samples: Pt[];
};

const NORMAL: Record<Side, [number, number]> = {
  top: [0, -1],
  right: [1, 0],
  bottom: [0, 1],
  left: [-1, 0],
};
const SIDES: Side[] = ["top", "right", "bottom", "left"];
export const horizontal = (s: Side) => s === "left" || s === "right";
const centre = (b: Box): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const step = (p: Pt, s: Side, k: number): Pt => ({
  x: p.x + NORMAL[s][0] * k,
  y: p.y + NORMAL[s][1] * k,
});

/** The side of `a` that faces `b`. */
export function facingSide(a: Box, b: Box): Side {
  const A = centre(a);
  const B = centre(b);
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  return Math.abs(dx) / (a.w + b.w) > Math.abs(dy) / (a.h + b.h)
    ? dx > 0
      ? "right"
      : "left"
    : dy > 0
      ? "bottom"
      : "top";
}

export function sidePoint(b: Box, s: Side, at = 0.5): Pt {
  if (s === "left") return { x: b.x, y: b.y + b.h * at };
  if (s === "right") return { x: b.x + b.w, y: b.y + b.h * at };
  if (s === "top") return { x: b.x + b.w * at, y: b.y };
  return { x: b.x + b.w * at, y: b.y + b.h };
}

type FlowLike = {
  id: string;
  from: string;
  to: string;
  fromSide: Side | null;
  toSide: Side | null;
  joinEnds?: boolean;
};

/**
 * Picks each line's sides and spreads lines that share a side along it,
 * ordered by where the other end sits so neighbours do not cross.
 */
export function lineEnds(
  flows: FlowLike[],
  boxes: ReadonlyMap<string, Box>,
  spread = true,
): Map<string, Ends> {
  const out = new Map<string, Ends>();
  const groups = new Map<
    string,
    { id: string; end: "from" | "to"; side: Side; other: Pt }[]
  >();
  for (const f of flows) {
    const a = boxes.get(f.from);
    const b = boxes.get(f.to);
    if (!a || !b) continue;
    const fromSide = f.fromSide ?? facingSide(a, b);
    const toSide = f.toSide ?? facingSide(b, a);
    out.set(f.id, { fromSide, toSide, fromAt: 0.5, toAt: 0.5 });
    if (!spread || f.joinEnds) continue;
    for (const [node, side, end, other] of [
      [f.from, fromSide, "from", b],
      [f.to, toSide, "to", a],
    ] as const) {
      const key = `${node}|${side}`;
      const list = groups.get(key) ?? [];
      list.push({ id: f.id, end, side, other: centre(other) });
      groups.set(key, list);
    }
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    list.sort((p, q) =>
      horizontal(p.side) ? p.other.y - q.other.y : p.other.x - q.other.x,
    );
    list.forEach((p, i) => {
      const e = out.get(p.id)!;
      const at = 0.2 + (0.6 * i) / (list.length - 1);
      if (p.end === "from") e.fromAt = at;
      else e.toAt = at;
    });
  }
  return out;
}

function rounded(points: Pt[], r = 10): string {
  const P = points.filter(
    (p, i) =>
      !i || Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) > 0.5,
  );
  let d = `M${P[0].x},${P[0].y}`;
  for (let i = 1; i < P.length - 1; i++) {
    const [a, b, c] = [P[i - 1], P[i], P[i + 1]];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y);
    const l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const p1 = {
      x: b.x + ((a.x - b.x) * rr) / l1,
      y: b.y + ((a.y - b.y) * rr) / l1,
    };
    const p2 = {
      x: b.x + ((c.x - b.x) * rr) / l2,
      y: b.y + ((c.y - b.y) * rr) / l2,
    };
    d += ` L${p1.x},${p1.y} Q${b.x},${b.y} ${p2.x},${p2.y}`;
  }
  const z = P[P.length - 1];
  return `${d} L${z.x},${z.y}`;
}

export function lineGeometry(
  from: Box,
  to: Box,
  ends: Ends,
  shape: LineShape,
  bendX: number,
  bendY: number,
): Geometry {
  const a = sidePoint(from, ends.fromSide, ends.fromAt);
  const b = sidePoint(to, ends.toSide, ends.toAt);
  if (shape === "straight")
    return {
      path: `M${a.x},${a.y} L${b.x},${b.y}`,
      a,
      b,
      bend: null,
      samples: [a, b],
    };
  if (shape === "curved") {
    const k = Math.min(
      160,
      Math.max(30, Math.hypot(b.x - a.x, b.y - a.y) * 0.35),
    );
    const c1 = step(a, ends.fromSide, k);
    const c2 = step(b, ends.toSide, k);
    c1.x += bendX;
    c1.y += bendY;
    c2.x += bendX;
    c2.y += bendY;
    const at = (t: number): Pt => {
      const u = 1 - t;
      return {
        x:
          u * u * u * a.x +
          3 * u * u * t * c1.x +
          3 * u * t * t * c2.x +
          t * t * t * b.x,
        y:
          u * u * u * a.y +
          3 * u * u * t * c1.y +
          3 * u * t * t * c2.y +
          t * t * t * b.y,
      };
    };
    return {
      path: `M${a.x},${a.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${b.x},${b.y}`,
      a,
      b,
      bend: { ...at(0.5), axis: "xy" },
      samples: Array.from({ length: 41 }, (_, i) => at(i / 40)),
    };
  }
  const p1 = step(a, ends.fromSide, 20);
  const p2 = step(b, ends.toSide, 20);
  let points: Pt[];
  let bend: Geometry["bend"] = null;
  if (horizontal(ends.fromSide) === horizontal(ends.toSide)) {
    if (horizontal(ends.fromSide)) {
      const cx = (p1.x + p2.x) / 2 + bendX;
      points = [a, p1, { x: cx, y: p1.y }, { x: cx, y: p2.y }, p2, b];
      bend = { x: cx, y: (p1.y + p2.y) / 2, axis: "x" };
    } else {
      const cy = (p1.y + p2.y) / 2 + bendY;
      points = [a, p1, { x: p1.x, y: cy }, { x: p2.x, y: cy }, p2, b];
      bend = { x: (p1.x + p2.x) / 2, y: cy, axis: "y" };
    }
  } else {
    const corner = horizontal(ends.fromSide)
      ? { x: p2.x, y: p1.y }
      : { x: p1.x, y: p2.y };
    points = [a, p1, corner, p2, b];
  }
  return { path: rounded(points), a, b, bend, samples: points };
}

function lengths(samples: Pt[]) {
  const acc = [0];
  for (let i = 1; i < samples.length; i++)
    acc.push(
      acc[i - 1] +
        Math.hypot(
          samples[i].x - samples[i - 1].x,
          samples[i].y - samples[i - 1].y,
        ),
    );
  return acc;
}

/** Point a fraction of the way along the line. */
export function pointAt(samples: Pt[], t: number): Pt {
  const acc = lengths(samples);
  const want = acc[acc.length - 1] * t;
  const i = Math.max(
    1,
    acc.findIndex((l) => l >= want),
  );
  const seg = acc[i] - acc[i - 1] || 1;
  const k = (want - acc[i - 1]) / seg;
  const p = samples[i - 1];
  const q = samples[i] ?? p;
  return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
}

/** Fraction along the line closest to `p`. */
export function nearestAt(samples: Pt[], p: Pt): number {
  let best = 0.5;
  let dist = Infinity;
  for (let i = 0; i <= 100; i++) {
    const q = pointAt(samples, i / 100);
    const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
    if (d < dist) {
      dist = d;
      best = i / 100;
    }
  }
  return Math.min(0.95, Math.max(0.05, best));
}

/** Box side nearest `p`, within `reach` flow pixels of its midpoint. */
export function nearestSide(
  boxes: ReadonlyMap<string, Box>,
  p: Pt,
  reach = 48,
): { id: string; side: Side } | null {
  let hit: { id: string; side: Side } | null = null;
  let dist = reach * reach;
  for (const [id, b] of boxes)
    for (const side of SIDES) {
      const q = sidePoint(b, side);
      const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
      if (d < dist) {
        dist = d;
        hit = { id, side };
      }
    }
  return hit;
}

export type Arrange = "left" | "middle" | "top" | "across" | "down";

/** New top-left positions for boxes aligned or evenly spaced. */
export function arrange(
  items: { id: string; box: Box }[],
  how: Arrange,
): Map<string, Pt> {
  const out = new Map(items.map((i) => [i.id, { x: i.box.x, y: i.box.y }]));
  if (how === "left") {
    const x = Math.min(...items.map((i) => i.box.x));
    for (const i of items) out.get(i.id)!.x = x;
  } else if (how === "top") {
    const y = Math.min(...items.map((i) => i.box.y));
    for (const i of items) out.get(i.id)!.y = y;
  } else if (how === "middle") {
    const y =
      items.reduce((s, i) => s + i.box.y + i.box.h / 2, 0) / items.length;
    for (const i of items) out.get(i.id)!.y = Math.round(y - i.box.h / 2);
  } else {
    const [pos, size] =
      how === "across" ? (["x", "w"] as const) : (["y", "h"] as const);
    const sorted = [...items].sort((p, q) => p.box[pos] - q.box[pos]);
    const last = sorted[sorted.length - 1].box;
    const total = sorted.reduce((s, i) => s + i.box[size], 0);
    const gap =
      (last[pos] + last[size] - sorted[0].box[pos] - total) /
      (sorted.length - 1);
    let at = sorted[0].box[pos];
    for (const i of sorted) {
      out.get(i.id)![pos] = Math.round(at);
      at += i.box[size] + gap;
    }
  }
  return out;
}
