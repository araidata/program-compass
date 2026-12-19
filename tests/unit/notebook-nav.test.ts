import { test } from "node:test";
import assert from "node:assert/strict";
import { MapPin, Radar, Atom, BookOpen } from "lucide-react";
import {
  notebookIcon,
  pageBadge,
} from "../../src/components/design/notebook-nav";

test("option canvases get a numbered badge and a short name", () => {
  assert.deepEqual(pageBadge("Option 2 — Cortex XSIAM + Unit 42", "canvas"), {
    mark: "2",
    name: "Cortex XSIAM + Unit 42",
    meta: "Option 2",
  });
  assert.equal(pageBadge("Option 1 - Rapid7", "canvas")?.mark, "1");
});

test("current state is marked as the baseline", () => {
  const b = pageBadge("Current State", "canvas");
  assert.equal(b?.mark, MapPin);
  assert.equal(b?.meta, "Baseline");
});

test("documents and other canvases keep their plain titles", () => {
  assert.equal(pageBadge("Option comparison & trade-offs", "doc"), null);
  assert.equal(pageBadge("Target architecture", "canvas"), null);
});

test("notebook icons follow the topic in the title", () => {
  assert.equal(notebookIcon("SOC modernization (example)"), Radar);
  assert.equal(
    notebookIcon("Quantum Readiness & Post-Quantum Cryptography"),
    Atom,
  );
  assert.equal(notebookIcon("Untitled"), BookOpen);
});
