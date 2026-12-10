import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  EffortGrid,
  EffortLines,
} from "../../src/components/planning/effort-grid";
import { workColumns } from "../../src/lib/domain/strategy-work";
import { effortGridFixture } from "../fixtures/effort-grid";

const lines = (canEdit: boolean) => {
  const { rows, options } = effortGridFixture();
  return renderToStaticMarkup(
    createElement(EffortLines, {
      row: rows[0],
      options,
      teams: workColumns(options),
      pending: {},
      canEdit,
      save: () => {},
    }),
  );
};

test("Effort Estimates uses detailed labor and recurring totals instead of stale summaries", () => {
  const initial = effortGridFixture(),
    before = structuredClone(initial);
  const html = renderToStaticMarkup(
    createElement(EffortGrid, { initial, canEdit: true }),
  );
  assert.match(html, /240 h/);
  assert.doesNotMatch(html, /999/);
  assert.match(html, />Initiative</);
  assert.doesNotMatch(html, /[Ii]mprovement/);
  assert.match(html, /Objective A/);
  assert.match(html, /Alpha detailed/);
  assert.match(html, /aria-sort="ascending"/);
  // The first objective is selected; its 4 + 6 monthly hours are totalled.
  assert.match(html, /<td class="tot">200<\/td><td class="tot">10<\/td>/);
  assert.deepEqual(initial, before);
});

test("an objective can be preselected from a link", () => {
  const html = renderToStaticMarkup(
    createElement(EffortGrid, {
      initial: effortGridFixture(),
      canEdit: true,
      initialObjective: "objective-b",
    }),
  );
  assert.match(html, /Beta summary/);
  assert.doesNotMatch(html, /Alpha detailed/);
});

test("an open initiative edits every team's implementation and ongoing hours", () => {
  const html = lines(true);
  assert.match(
    html,
    /Implementation hours for Team A Responsible on Alpha detailed/,
  );
  assert.match(
    html,
    /Ongoing hours per month for Team B Supporting on Alpha detailed/,
  );
});

test("historical or read-only Effort Estimates exposes no editable hours", () => {
  assert.doesNotMatch(lines(false), /<input/);
});
