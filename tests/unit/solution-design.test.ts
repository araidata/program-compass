import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyProposal,
  canvasSchema,
  combinationResult,
  criticalPath,
  effectiveOption,
  emptyCanvas,
  type TechRef,
} from "../../src/lib/domain/solution-design";
import { exampleSocCanvas } from "../../src/lib/domain/solution-design-example";

const none = new Map<string, TechRef>();

test("a combination costs only its selected options and credits displaced incumbents", () => {
  const r = combinationResult(exampleSocCanvas(), "A", none);
  assert.equal(r.oneTimeCost, 40_000);
  assert.equal(r.servicesCost, 300_000);
  assert.equal(r.annualCost, 935_000);
  assert.equal(r.yearOne, 1_275_000);
  // Incumbent SIEM replaced, relays eliminated (current-only component).
  assert.equal(r.displacedAnnual, 945_000);
  assert.equal(r.netAnnual, -10_000);
  assert.equal(r.threeYear, 40_000 + 300_000 + 3 * 935_000 - 2 * 945_000);
  assert.deepEqual(
    r.estate
      .filter((e) => e.status !== "retained")
      .map((e) => [e.name, e.status]),
    [
      ["Syslog relays", "eliminated"],
      ["Incumbent SIEM", "replaced"],
    ],
  );
  assert.equal(r.currentOpsFte, 3.5);
  assert.equal(r.opsFte, 5);
  assert.deepEqual(r.conflicts, []);
});

test("delivery follows the longest primary flow and ignores secondary loops", () => {
  const r = combinationResult(exampleSocCanvas(), "A", none);
  assert.equal(r.weeks, 42);
  assert.deepEqual(r.criticalPath, ["pipe", "siem", "soar"]);
  const cyc = criticalPath(
    [
      { from: "a", to: "b" },
      { from: "b", to: "a" },
    ],
    new Map([
      ["a", 3],
      ["b", 4],
    ]),
  );
  assert.equal(cyc.weeks, 7);
});

test("an option that depends on another component's choice is flagged", () => {
  const doc = exampleSocCanvas();
  doc.combinations[0].picks.siem = "r7";
  const r = combinationResult(doc, "A", none);
  assert.equal(r.conflicts.length, 1);
  assert.match(
    r.conflicts[0].message,
    /Sentinel playbooks requires Microsoft Sentinel/,
  );
});

test("blank estimates inherit from the linked Technology record; in-use products add no new spend", () => {
  const tech: TechRef = {
    id: "t1",
    title: "Cribl Stream",
    vendor: "Cribl",
    lifecycle: "evaluating",
    lifecycleLabel: "Evaluating",
    oneTimeCost: 10_000,
    annualCost: 99_000,
    opsFte: 0.4,
    inUse: false,
  };
  const doc = exampleSocCanvas();
  const pipe = doc.components.find((c) => c.id === "pipe")!;
  Object.assign(pipe.options[0], {
    technologyId: "t1",
    annualCost: null,
    oneTimeCost: null,
  });
  const e = effectiveOption(pipe.options[0], new Map([["t1", tech]]));
  assert.equal(e.annualCost, 99_000);
  assert.deepEqual(e.inherited, ["oneTimeCost", "annualCost"]);
  const base = combinationResult(exampleSocCanvas(), "A", none).annualCost;
  const linked = combinationResult(doc, "A", new Map([["t1", tech]]));
  assert.equal(linked.annualCost, base - 180_000 + 99_000);
  const used = combinationResult(
    doc,
    "A",
    new Map([["t1", { ...tech, inUse: true }]]),
  );
  assert.equal(used.annualCost, base - 180_000);
});

test("a product picked in several components is licensed once per combination", () => {
  const tech: TechRef = {
    id: "t1",
    title: "Prisma AIRS",
    vendor: "Palo Alto Networks",
    lifecycle: "candidate",
    lifecycleLabel: "Candidate",
    oneTimeCost: 30_000,
    annualCost: 150_000,
    opsFte: null,
    inUse: false,
  };
  const techs = new Map([["t1", tech]]);
  const doc = exampleSocCanvas();
  const base = combinationResult(doc, "A", none);
  const picks = doc.combinations.find((c) => c.id === "A")!.picks;
  const chosen = ["pipe", "siem", "lake"].map((id) =>
    doc.components
      .find((c) => c.id === id)!
      .options.find((o) => o.id === picks[id])!,
  );
  const before = chosen.map((o) => effectiveOption(o, none));
  const sum = (k: "annualCost" | "oneTimeCost") =>
    before.reduce((s, o) => s + (o[k] ?? 0), 0);
  for (const o of chosen)
    Object.assign(o, {
      technologyId: "t1",
      annualCost: null,
      oneTimeCost: null,
      keepsCurrent: false,
    });
  const r = combinationResult(doc, "A", techs);
  assert.equal(r.annualCost, base.annualCost - sum("annualCost") + 150_000);
  assert.equal(r.oneTimeCost, base.oneTimeCost - sum("oneTimeCost") + 30_000);
  assert.equal(r.servicesCost, base.servicesCost);
  // Copies with different prices of their own count the highest once.
  chosen[1].annualCost = 200_000;
  assert.equal(
    combinationResult(doc, "A", techs).annualCost,
    base.annualCost - sum("annualCost") + 200_000,
  );
});

test("copilot proposals apply as a validated whole and skip unknown references", () => {
  const doc = exampleSocCanvas();
  let i = 0;
  const next = applyProposal(
    doc,
    {
      summary: "",
      addComponents: [
        {
          id: "dac",
          label: "Detection engineering",
          kind: "code",
          purpose: "",
          zoneId: "secops",
          nearComponentId: "soar",
          options: [
            { name: "GitHub", vendor: "GitHub", annualCost: null, notes: "" },
          ],
        },
      ],
      addFlows: [
        { from: "dac", to: "siem", label: "Rules", secondary: false },
        { from: "ghost", to: "siem", label: "", secondary: false },
      ],
      addOptions: [
        {
          componentId: "siem",
          name: "Google SecOps",
          vendor: "Google",
          annualCost: null,
          notes: "",
        },
      ],
      addRequirements: [],
      newCombination: {
        name: "Lean",
        picks: [{ componentId: "siem", optionName: "google secops" }],
      },
    },
    () => `x${i++}`,
  );
  assert.ok(
    next.components.some((c) => c.id === "dac" && c.layer === "target"),
  );
  assert.equal(next.flows.length, doc.flows.length + 1);
  const combo = next.combinations.at(-1)!;
  assert.equal(next.activeCombination, combo.id);
  assert.equal(
    next.components
      .find((c) => c.id === "siem")!
      .options.find((o) => o.id === combo.picks.siem)!.name,
    "Google SecOps",
  );
  assert.doesNotThrow(() => canvasSchema.parse(next));
});

test("canvas validation rejects dangling flows", () => {
  const doc = emptyCanvas();
  assert.throws(() =>
    canvasSchema.parse({ ...doc, flows: [{ id: "f", from: "a", to: "b" }] }),
  );
});

test("team hours add deploy cost, ongoing hours and payback", () => {
  const doc = exampleSocCanvas();
  doc.hourlyRate = 100;
  const c = doc.components.find(
    (x) => x.options.length && x.layer !== "current",
  )!;
  c.options = c.options.map((o) => ({
    ...o,
    deployHours: 200,
    hoursPerMonth: -50,
  }));
  const base = combinationResult(exampleSocCanvas(), "A", none);
  const r = combinationResult(doc, "A", none);
  assert.equal(r.deployHours, 200);
  assert.equal(r.deployCost, 20_000);
  assert.equal(r.hoursPerMonth, -50);
  assert.equal(r.threeYear, base.threeYear + 20_000 - 36 * 50 * 100);
  const gain = 50 * 100 + (r.displacedAnnual - r.annualCost) / 12;
  assert.equal(
    r.paybackMonths,
    Math.ceil((r.oneTimeCost + r.servicesCost + 20_000) / gain),
  );
  assert.equal(base.paybackMonths === null || base.paybackMonths > 0, true);
});

const pair = [
  { id: "a", label: "A", x: 0, y: 0 },
  { id: "b", label: "B", x: 300, y: 0 },
];

test("older canvases stay valid with empty notes, lanes and steps", () => {
  const doc = canvasSchema.parse({
    components: pair,
    flows: [{ id: "f", from: "a", to: "b" }],
  });
  assert.deepEqual(doc.notes, []);
  assert.deepEqual(doc.lanes, []);
  assert.equal(doc.legend, true);
  assert.equal(doc.flows[0].step, null);
});

test("notes, lanes and step numbers round-trip", () => {
  const doc = canvasSchema.parse({
    components: pair,
    flows: [{ id: "f", from: "a", to: "b", step: 3 }],
    notes: [
      {
        id: "n",
        x: 10,
        y: 20,
        title: "Gap",
        text: "Why",
        tone: "risk",
        number: 1,
        layer: "current",
      },
    ],
    lanes: [{ id: "l", label: "Sources", x: -20, width: 280 }],
  });
  assert.deepEqual(canvasSchema.parse(JSON.parse(JSON.stringify(doc))), doc);
  assert.equal(doc.notes[0].width, 240);
  assert.equal(doc.notes[0].tone, "risk");
  assert.equal(doc.flows[0].step, 3);
});

test("unknown note tones and out-of-range steps are rejected", () => {
  assert.throws(() =>
    canvasSchema.parse({
      components: pair,
      notes: [{ id: "n", x: 0, y: 0, tone: "loud" }],
    }),
  );
  assert.throws(() =>
    canvasSchema.parse({
      components: pair,
      flows: [{ id: "f", from: "a", to: "b", step: 0 }],
    }),
  );
});
