import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EffortGrid } from "../../src/components/planning/effort-grid";
import { effortGridFixture } from "../fixtures/effort-grid";

const grid = (canEdit: boolean) => {
  const initial = effortGridFixture();
  initial.options.pillars = [{ id: "is", label: "Information Security" }];
  initial.options.teams = [
    ["team-a", "Architecture"],
    ["team-b", "Engineering"],
    ["team-c", "Security Operations"],
  ].map(([id, name]) => ({
    id,
    name,
    label: `Information Security · ${name}`,
    active: true,
    pillarId: "is",
  }));
  return renderToStaticMarkup(createElement(EffortGrid, { initial, canEdit }));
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

test("every team's hours are typed straight into the table", () => {
  const html = grid(true);
  assert.match(
    html,
    /<input[^>]*aria-label="Implementation hours for Information Security · Architecture Responsible on Alpha detailed"[^>]*value="120"/,
  );
  // A team without hours yet has an empty cell ready to type in.
  assert.match(
    html,
    /<input[^>]*aria-label="Implementation hours for Information Security · Security Operations on Alpha detailed"/,
  );
  assert.doesNotMatch(html, /aria-expanded/);
});

test("a shared column lists its teams even when only one has hours", () => {
  const initial = effortGridFixture();
  initial.options.pillars = [{ id: "inf", label: "Infrastructure" }];
  initial.options.teams = ["team-a", "team-c"].map((id) => ({
    id,
    label: `Infrastructure · ${id}`,
    active: true,
    pillarId: "inf",
  }));
  initial.rows[0].teamEfforts = [initial.rows[0].teamEfforts![0]];
  const html = renderToStaticMarkup(
    createElement(EffortGrid, { initial, canEdit: true }),
  );
  assert.match(html, /120 hours on Alpha detailed\. Edit by team/);
});

test("teams sharing a column open one pop-up instead of guessing a split", () => {
  const html = renderToStaticMarkup(
    createElement(EffortGrid, { initial: effortGridFixture(), canEdit: true }),
  );
  assert.match(html, /200 hours on Alpha detailed\. Edit by team/);
});

test("historical or read-only Effort Estimates exposes no editable hours", () => {
  assert.doesNotMatch(grid(false), /hours for/);
});
