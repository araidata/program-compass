import { test } from "node:test";
import assert from "node:assert/strict";
import {
  exportFileName,
  imageScale,
  paperSize,
} from "../../src/components/design/design-export";

test("paper turns to whichever side draws the diagram larger", () => {
  assert.deepEqual(paperSize({ w: 3000, h: 900 }, "tabloid"), {
    w: 1632,
    h: 1056,
  });
  assert.deepEqual(paperSize({ w: 600, h: 2000 }, "letter"), {
    w: 816,
    h: 1056,
  });
});

test("images are three times size until a browser limit applies", () => {
  assert.equal(imageScale({ w: 1600, h: 1000 }), 3);
  for (const size of [
    { w: 18000, h: 900 },
    { w: 9000, h: 9000 },
  ]) {
    const s = imageScale(size);
    assert.ok(Math.max(size.w, size.h) * s <= 12001);
    assert.ok(size.w * size.h * s * s <= 8.01e7);
  }
});

test("file names drop characters Windows rejects", () => {
  assert.equal(
    exportFileName("CJI: access/path?", "Target state"),
    "CJI access path - Target state",
  );
  assert.equal(exportFileName("Plan", "v1."), "Plan - v1");
});
