import assert from "node:assert/strict";
import test from "node:test";
import {
  compactNumber,
  packLanes,
  pillarOf,
  roadmapFill,
  shortTitle,
} from "../../src/lib/domain/roadmap-layout";

test("short title keeps the leading clause", () => {
  assert.equal(
    shortTitle(
      "Assess AD/Entra, service accounts and access lifecycle; design governance",
    ),
    "Assess AD/Entra, service accounts and access lifecycle",
  );
  assert.equal(shortTitle("Deploy EDR."), "Deploy EDR");
  assert.equal(shortTitle(";x"), ";x");
});

test("pillar is the majority of linked capabilities, ties to the first", () => {
  const caps = [
    { id: "a", pillars: ["grc"] },
    { id: "b", pillars: ["sae"] },
    { id: "c", pillars: ["sae", "secops"] },
    { id: "d", pillars: [] },
  ];
  assert.equal(pillarOf(["a", "b", "c"], caps), "sae");
  assert.equal(pillarOf(["a", "b"], caps), "grc");
  assert.equal(pillarOf(["b", "a"], caps), "sae");
  assert.equal(pillarOf(["d"], caps), null);
  assert.equal(pillarOf(["missing"], caps), null);
});

test("packing reuses tracks once an item has ended", () => {
  const packed = packLanes(
    [
      { item: "a", start: 0, end: 10 },
      { item: "b", start: 5, end: 15 },
      { item: "c", start: 10, end: 20 },
      { item: "d", start: 16, end: 18 },
    ],
    0,
  );
  const track = Object.fromEntries(packed.map((p) => [p.item, p.track]));
  assert.deepEqual(track, { a: 0, b: 1, c: 0, d: 1 });
  const gapped = packLanes(
    [
      { item: "a", start: 0, end: 10 },
      { item: "c", start: 10, end: 20 },
    ],
    1,
  );
  assert.deepEqual(
    gapped.map((p) => p.track),
    [0, 1],
  );
});

test("fill expresses commitment without status words", () => {
  assert.equal(roadmapFill("completed", "approved", "Committed"), "complete");
  assert.equal(roadmapFill("blocked", "approved", "Committed"), "paused");
  assert.equal(roadmapFill("proposed", "proposed", "Forecast"), "tentative");
  assert.equal(roadmapFill("proposed", "approved", "Committed"), "funded");
  assert.equal(roadmapFill("in-progress", "proposed", "Committed"), "funded");
  assert.equal(roadmapFill("proposed", "proposed", "Committed"), "proposed");
});

test("compact numbers for headline tiles", () => {
  assert.equal(compactNumber(840), "840");
  assert.equal(compactNumber(5400), "5.4k");
  assert.equal(compactNumber(58200), "58k");
  assert.equal(compactNumber(2_000_000), "2M");
});
