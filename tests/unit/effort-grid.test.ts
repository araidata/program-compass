import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EffortGrid } from "../../src/components/planning/effort-grid";
import { effortGridFixture } from "../fixtures/effort-grid";
import { targetsFor } from "../../src/components/planning/effort-grid";
import { workColumns } from "../../src/lib/domain/strategy-work";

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

const securityTeams = () => {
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
  return {
    initial,
    teams: workColumns(initial.options, initial.rows),
    summary: initial.rows[1],
  };
};

test("a team without hours on a whole-initiative estimate can be added without losing hours", () => {
  const { initial, teams, summary } = securityTeams();
  const [target] = targetsFor(summary, "arch", "impl", teams, initial.options);
  assert.equal(target.value, null);
  const saved = target.change(25)(summary);
  assert.deepEqual(
    saved.teamEfforts?.map((l) => [l.teamId, l.hours, l.contributionRole]),
    [
      ["team-b", 40, "Responsible"],
      ["team-a", 25, "Supporting"],
    ],
  );
  // The owning team's column still offers the whole estimate until it is split.
  assert.equal(
    targetsFor(summary, "eng", "impl", teams, initial.options)[0].key,
    "effortHours",
  );
});

test("ongoing hours can be added for a team with no implementation hours", () => {
  const { initial, teams, summary } = securityTeams();
  const [target] = targetsFor(
    summary,
    "ops",
    "ongoing",
    teams,
    initial.options,
  );
  const saved = target.change(3)(summary);
  assert.deepEqual(
    saved.teamEfforts?.map((l) => [
      l.teamId,
      l.hours,
      l.recurringHoursPerMonth,
    ]),
    [
      ["team-b", 40, 2],
      ["team-c", 0, 3],
    ],
  );
});

test("clearing an added team's only hours drops its line", () => {
  const { initial, teams, summary } = securityTeams();
  const added = targetsFor(
    summary,
    "ops",
    "ongoing",
    teams,
    initial.options,
  )[0].change(3)(summary);
  const row = { ...summary, teamEfforts: added.teamEfforts };
  const [target] = targetsFor(row, "ops", "ongoing", teams, initial.options);
  assert.deepEqual(
    target
      .change(null)(row)
      .teamEfforts?.map((l) => l.teamId),
    ["team-b"],
  );
});

test("objectives can be listed by deadline or A–Z, and a scenario narrows the list", () => {
  const html = renderToStaticMarkup(
    createElement(EffortGrid, {
      initial: effortGridFixture(),
      canEdit: true,
      scenarios: [{ id: "s", title: "Plan B", initiativeIds: ["summary"] }],
    }),
  );
  assert.match(html, />By deadline</);
  assert.match(html, />A–Z</);
  assert.match(html, /Baseline, all initiatives/);
  assert.match(html, /Plan B \(1\)/);
});
