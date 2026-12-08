import assert from "node:assert/strict";
import test from "node:test";
import {
  compactNumber,
  dependencyConflicts,
  improvementPillar,
  packLanes,
  packWithDependencies,
  pillarOf,
  roadmapFill,
  shortTitle,
  teamPillar,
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

test("team pillar prefers a team named after a pillar, else its pillar key", () => {
  assert.equal(teamPillar({ label: "x", pillar: "grc" }), "grc");
  assert.equal(
    teamPillar({
      label: "Information Security · Security Operations",
      name: "Security Operations",
      pillar: "information-security",
    }),
    "secops",
  );
  assert.equal(
    teamPillar({ label: "Governance Risk & Compliance", pillar: "infosec" }),
    "grc",
  );
  assert.equal(
    teamPillar({ label: "IT Security Leadership", pillar: "infosec" }),
    null,
  );
  assert.equal(
    teamPillar({
      label: "Security Architecture & Engineering",
      pillar: "secops",
    }),
    "sae",
  );
});

test("improvement lane follows the lead team before capabilities", () => {
  const teams = [
    { id: "t1", label: "IT Security Leadership", pillar: "infosec" },
    { id: "t2", label: "Security Architecture & Engineering", pillar: "x" },
  ];
  const caps = [{ id: "email", pillars: ["secops", "sae"] }];
  assert.equal(improvementPillar(["t2"], teams, ["email"], caps), "sae");
  assert.equal(improvementPillar(["t1", "t2"], teams, ["email"], caps), "sae");
  assert.equal(improvementPillar(["t1"], teams, ["email"], caps), "secops");
  assert.equal(improvementPillar([], teams, ["email"], caps), "secops");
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

test("timeline prominence follows lifecycle and ignores funding and commitment", () => {
  for (const investment of ["approved", "proposed", "unfunded"]) {
    for (const basis of ["Committed", "Intended", "Forecast"]) {
      assert.equal(roadmapFill("proposed", investment, basis), "proposed");
      assert.equal(roadmapFill("planned", investment, basis), "proposed");
      assert.equal(roadmapFill("blocked", investment, basis), "proposed");
      assert.equal(roadmapFill("in-progress", investment, basis), "funded");
      assert.equal(roadmapFill("completed", investment, basis), "complete");
    }
  }
});

test("compact numbers for headline tiles", () => {
  assert.equal(compactNumber(840), "840");
  assert.equal(compactNumber(5400), "5.4k");
  assert.equal(compactNumber(58200), "58k");
  assert.equal(compactNumber(2_000_000), "2M");
});

test("dependency conflicts propose dates after the latest prerequisite", () => {
  const items = [
    {
      id: "strategy",
      start: "2027-07-01",
      end: "2027-12-31",
      committed: true,
      dependencyIds: [],
    },
    {
      id: "pilot",
      start: "2027-01-01",
      end: "2028-03-31",
      committed: false,
      dependencyIds: [],
    },
    {
      id: "evaluate",
      start: "2027-01-01",
      end: "2027-06-30",
      committed: true,
      dependencyIds: ["strategy", "pilot"],
    },
    {
      id: "ok",
      start: "2029-01-01",
      end: "2029-03-31",
      committed: true,
      dependencyIds: ["strategy"],
    },
    {
      id: "forecast",
      start: "2027-01-01",
      end: "2027-03-31",
      committed: false,
      dependencyIds: ["strategy"],
    },
  ];
  assert.deepEqual(dependencyConflicts(items), [
    {
      id: "evaluate",
      prerequisiteId: "pilot",
      start: "2028-04-01",
      end: "2028-09-30",
    },
  ]);
  assert.deepEqual(dependencyConflicts(items.filter((i) => i.id !== "pilot")), [
    {
      id: "evaluate",
      prerequisiteId: "strategy",
      start: "2028-01-01",
      end: "2028-06-30",
    },
  ]);
});

test("prerequisite chains sit on consecutive tracks, prerequisite first", () => {
  const e = (id: string, start: number, end: number, deps: string[] = []) => ({
    item: id,
    id,
    start,
    end,
    dependencyIds: deps,
  });
  const packed = packWithDependencies([
    e("a", 0, 30),
    e("b", 0, 30),
    e("strategy", 5, 20),
    e("c", 10, 40),
    e("deploy", 40, 90, ["evaluate"]),
    e("evaluate", 20, 40, ["strategy"]),
  ]);
  const track = (id: string) => packed.find((p) => p.item === id)!.track;
  assert.equal(track("evaluate"), track("strategy") + 1);
  assert.equal(track("deploy"), track("evaluate") + 1);
  // Unlinked items never overlap on a track.
  for (const x of packed)
    for (const y of packed)
      if (x !== y && x.track === y.track)
        assert.ok(x.end <= y.start || y.end <= x.start);
});

test("intended timing on proposed or planned work is never shown as committed or funded", async () => {
  const { roadmapFill } = await import("../../src/lib/domain/roadmap-layout");
  const { improvementTiming } =
    await import("../../src/lib/domain/improvement-plan");
  const { fiscalYearStartIso, fiscalYearFirstMonth } =
    await import("../../src/lib/domain/improvements");
  const dated = {
    startDate: "2027-01-01",
    endDate: "2027-09-30",
    targetPeriod: null,
  };
  assert.equal(
    improvementTiming(dated, undefined, 10, { status: "proposed" }).basis,
    "Intended",
  );
  assert.equal(
    improvementTiming(dated, undefined, 10, { status: "planned" }).basis,
    "Intended",
  );
  assert.equal(
    improvementTiming(dated, undefined, 10, {
      status: "planned",
      investmentState: "approved",
    }).basis,
    "Committed",
  );
  assert.equal(roadmapFill("planned", "proposed", "Intended"), "proposed");
  assert.equal(roadmapFill("planned", "proposed", "Committed"), "proposed");
  assert.equal(roadmapFill("planned", "approved", "Committed"), "proposed");
  assert.equal(roadmapFill("proposed", "proposed", "Forecast"), "proposed");
  // Fiscal years are labelled by the year they end.
  assert.equal(fiscalYearStartIso(2027, 10), "2026-10-01");
  assert.equal(fiscalYearStartIso(2027, 1), "2027-01-01");
  assert.equal(fiscalYearFirstMonth(2027, 10), 2026 * 12 + 9);
});
