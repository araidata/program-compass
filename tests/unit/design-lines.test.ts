import { test } from "node:test";
import assert from "node:assert/strict";
import {
  arrange,
  facingSide,
  lineEnds,
  lineGeometry,
  nearestAt,
  nearestSide,
  pointAt,
} from "../../src/components/design/design-lines";
import { canvasSchema, flowSchema } from "../../src/lib/domain/solution-design";

const box = (x: number, y: number) => ({ x, y, w: 100, h: 60 });

test("lines attach to the sides that face each other", () => {
  assert.equal(facingSide(box(0, 0), box(300, 10)), "right");
  assert.equal(facingSide(box(0, 0), box(10, 300)), "bottom");
});

test("lines sharing a side spread out in the order of their other ends", () => {
  const boxes = new Map([
    ["hub", box(400, 200)],
    ["a", box(0, 0)],
    ["b", box(0, 200)],
    ["c", box(0, 400)],
  ]);
  const flow = (id: string, from: string) => ({
    id,
    from,
    to: "hub",
    fromSide: null,
    toSide: null,
  });
  const ends = lineEnds(
    [flow("1", "c"), flow("2", "a"), flow("3", "b")],
    boxes,
  );
  assert.equal(ends.get("2")!.toAt, 0.2);
  assert.equal(ends.get("3")!.toAt, 0.5);
  assert.equal(ends.get("1")!.toAt, 0.8);
});

test("a pinned side wins over the facing side", () => {
  const boxes = new Map([
    ["a", box(0, 0)],
    ["b", box(300, 0)],
  ]);
  const ends = lineEnds(
    [{ id: "1", from: "a", to: "b", fromSide: "bottom", toSide: null }],
    boxes,
  );
  assert.equal(ends.get("1")!.fromSide, "bottom");
});

test("elbow lines move their middle stretch with the bend", () => {
  const ends = {
    fromSide: "right",
    toSide: "left",
    fromAt: 0.5,
    toAt: 0.5,
  } as const;
  const g = lineGeometry(box(0, 0), box(300, 200), ends, "elbow", 40, 0);
  assert.equal(g.bend?.axis, "x");
  assert.equal(g.bend?.x, 240);
});

test("labels sit at their fraction along the line", () => {
  const samples = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ];
  assert.deepEqual(pointAt(samples, 0.25), { x: 25, y: 0 });
  assert.equal(nearestAt(samples, { x: 70, y: 9 }), 0.7);
});

test("a dropped line end snaps to the nearest side", () => {
  const boxes = new Map([["a", box(0, 0)]]);
  assert.deepEqual(nearestSide(boxes, { x: 102, y: 28 }), {
    id: "a",
    side: "right",
  });
  assert.equal(nearestSide(boxes, { x: 500, y: 500 }), null);
});

test("arrange aligns and spaces boxes evenly", () => {
  const items = [
    { id: "a", box: box(10, 0) },
    { id: "b", box: box(500, 40) },
    { id: "c", box: box(200, 90) },
  ];
  assert.deepEqual(
    [...arrange(items, "left").values()].map((p) => p.x),
    [10, 10, 10],
  );
  const across = arrange(items, "across");
  assert.equal(across.get("c")!.x, 255);
});

test("older canvases load with automatic lines", () => {
  const doc = canvasSchema.parse({});
  assert.equal(doc.lineShape, "curved");
  const f = flowSchema.parse({
    id: "00000000-0000-4000-8000-000000000001",
    from: "00000000-0000-4000-8000-000000000002",
    to: "00000000-0000-4000-8000-000000000003",
  });
  assert.equal(f.shape, null);
  assert.equal(f.arrow, "end");
  assert.equal(f.labelAt, 0.5);
});

test("lines can join at the middle of a side", () => {
  const boxes = new Map([
    ["hub", box(400, 200)],
    ["a", box(0, 0)],
    ["b", box(0, 400)],
  ]);
  const flows = [
    { id: "1", from: "a", to: "hub", fromSide: null, toSide: null },
    { id: "2", from: "b", to: "hub", fromSide: null, toSide: null },
  ];
  const off = lineEnds(flows, boxes, false);
  assert.equal(off.get("1")!.toAt, 0.5);
  assert.equal(off.get("2")!.toAt, 0.5);
  const joined = lineEnds(
    [{ ...flows[0], joinEnds: true }, flows[1], { ...flows[1], id: "3" }],
    boxes,
  );
  assert.equal(joined.get("1")!.toAt, 0.5);
  assert.notEqual(joined.get("2")!.toAt, 0.5);
});
