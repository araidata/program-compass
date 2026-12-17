import test from "node:test";
import assert from "node:assert/strict";
import {
  compactMoney,
  deficiencyCloses,
  fiscalLabel,
  gapCover,
  initiativeState,
  objectiveState,
  storyNeeds,
  storyTotals,
  teamLoad,
  type StoryInitiative,
  type StoryScenario,
} from "../../src/lib/domain/report-story";

const END = "2029-09-30";

test("initiative state follows the saved schedule and horizon", () => {
  const s = (end: string | null, feasible = true, state = "scheduled") =>
    initiativeState(
      { end, feasible, state: state as "scheduled" | "completed" },
      END,
    );
  assert.equal(s("2028-03-31"), "done");
  assert.equal(s("2029-09-30"), "done");
  assert.equal(s("2029-12-31"), "after");
  assert.equal(s(null), "blocked");
  assert.equal(s("2028-01-01", false), "blocked");
  assert.equal(s(null, false, "completed"), "done");
});

test("gap work counts only finished initiatives and never projects maturity", () => {
  assert.equal(gapCover([]), "no-work");
  assert.equal(gapCover(["done", "done"]), "full");
  assert.equal(gapCover(["done", "after"]), "part");
  assert.equal(gapCover(["excluded", "blocked"]), "none");
});

test("a deficiency closes only when every addressing initiative finishes by the date", () => {
  const items = new Map<string, Pick<StoryInitiative, "state" | "end">>([
    ["a", { state: "done", end: "2027-06-30" }],
    ["b", { state: "done", end: "2028-12-31" }],
    ["c", { state: "excluded", end: null }],
  ]);
  const get = (id: string) => items.get(id) as StoryInitiative | undefined;
  assert.equal(deficiencyCloses([], get, END), false);
  assert.equal(deficiencyCloses(["a", "b"], get, END), true);
  assert.equal(deficiencyCloses(["a", "b"], get, "2028-09-30"), false);
  assert.equal(deficiencyCloses(["a", "c"], get, END), false);
  assert.equal(deficiencyCloses(["missing"], get, END), false);
});

test("team load is planned hours over productive hours per fiscal year", () => {
  const month = (
    productive: number,
    operational: number,
    allocated: number,
  ) => ({
    productive,
    operational,
    allocated,
    remaining: 0,
    fte: 1,
  });
  const load = teamLoad(
    [
      {
        months: [
          ...Array(12).fill(month(100, 50, 60)),
          ...Array(12).fill(month(0, 0, 0)),
        ],
      },
      { months: Array(24).fill(month(100, 40, 0)) },
    ],
    2,
  );
  assert.deepEqual(load, [75, 40]);
  assert.deepEqual(teamLoad([], 1), [null]);
});

test("objective state separates late, beyond-plan, unscheduled and achieved", () => {
  const o = (date: string | null, target: string | null, achieved = false) =>
    objectiveState({ achieved, date, target, horizonEnd: END });
  assert.equal(o("2027-06-30", "2027-09-30"), "on");
  assert.equal(o("2028-06-30", "2027-09-30"), "late");
  assert.equal(o("2030-03-31", null), "after");
  assert.equal(o(null, "2027-09-30"), "open");
  assert.equal(o(null, null, true), "achieved");
});

test("needs come from the scenario's own funding, staffing, capacity and trade-offs", () => {
  const scenario: StoryScenario = {
    id: "s",
    title: "Balanced",
    rationale: "",
    currency: "USD",
    start: "2026-10-01",
    end: "2028-09-30",
    years: [
      {
        label: "FY27",
        start: "2026-10-01",
        end: "2027-09-30",
        total: 5e6,
        oneTime: 4e6,
        recurring: 1e6,
        additional: 250000,
        missing: 1,
      },
      {
        label: "FY28",
        start: "2027-10-01",
        end: "2028-09-30",
        total: 6e6,
        oneTime: 4.5e6,
        recurring: 1.5e6,
        additional: null,
        missing: 0,
      },
    ],
    cost: 11e6,
    additionalFunding: 250000,
    initiatives: [
      {
        id: "1",
        title: "Done",
        domainIds: [],
        team: "eng",
        start: null,
        end: "2027-01-01",
        state: "done",
        reason: null,
      },
      {
        id: "2",
        title: "Late",
        domainIds: [],
        team: "eng",
        start: null,
        end: "2029-01-01",
        state: "after",
        reason: null,
      },
      {
        id: "3",
        title: "Left out",
        domainIds: [],
        team: "sw",
        start: null,
        end: null,
        state: "excluded",
        reason: "Not in this scenario",
      },
    ],
    completedByYear: [1, 1],
    deficiencies: { total: 2, linked: 2, closed: 1, closedByYear: [1, 1] },
    domains: [],
    objectives: [
      {
        id: "o",
        title: "Objective",
        target: "2027-09-30",
        date: "2028-03-31",
        state: "late",
        note: "",
      },
    ],
    staffing: { authorized: 10, filled: 8, vacant: 2, proposed: 3 },
    teams: [{ key: "eng", name: "Engineering", load: [112, 90] }],
  };
  const totals = storyTotals(scenario);
  assert.equal(totals.done, 1);
  assert.equal(totals.excluded, 1);
  assert.deepEqual(
    totals.overloaded.map((t) => [t.name, t.peak, t.year]),
    [["Engineering", 112, 0]],
  );
  const kinds = storyNeeds(scenario, (n) => compactMoney(n, "USD")).map(
    (n) => n.kind,
  );
  assert.deepEqual(kinds, [
    "funding",
    "additional",
    "people",
    "capacity",
    "excluded",
    "carry",
    "dates",
  ]);
});

test("labels and compact money", () => {
  assert.equal(fiscalLabel(2027), "FY27");
  assert.equal(compactMoney(20_700_000, "USD"), "$20.7M");
  assert.equal(compactMoney(null, "USD"), "Unknown");
});
