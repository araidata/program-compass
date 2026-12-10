import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EffortGrid } from "../../src/components/planning/effort-grid";
import { effortGridFixture } from "../fixtures/effort-grid";

test("Effort Estimates retains source records and uses detailed labor/recurring totals instead of stale summaries", () => {
  const initial = effortGridFixture(),
    before = structuredClone(initial);
  const html = renderToStaticMarkup(
    createElement(EffortGrid, { initial, canEdit: true }),
  );
  assert.match(html, /240 h/);
  assert.match(html, /12 h/);
  assert.match(html, /Objective A/);
  assert.match(html, /Team B/);
  assert.match(
    html,
    /Implementation hours for Team A Responsible on Alpha detailed/,
  );
  assert.match(
    html,
    /Ongoing hours per month for Team B Supporting on Alpha detailed/,
  );
  assert.match(html, /aria-sort="ascending"/);
  assert.deepEqual(initial, before);
});

test("historical or read-only Effort Estimates exposes no editable inputs", () => {
  const html = renderToStaticMarkup(
    createElement(EffortGrid, { initial: effortGridFixture(), canEdit: false }),
  );
  assert.doesNotMatch(html, /<input/);
  assert.match(html, /240 h/);
});
