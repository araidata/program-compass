/**
 * Solution Design sandbox: page content schemas and the combination cost model.
 * Pure and isomorphic. Nothing here feeds budget, roadmap, capacity or scenarios.
 */
import { z } from "zod";

const id = z.string().trim().min(1).max(64);
const text = (max: number) => z.string().max(max).default("");
const amount = z.number().finite().min(0).max(1e10).nullable().default(null);
const coord = z.number().finite().min(-1e5).max(1e5);

export const layers = ["both", "current", "target"] as const;
export type Layer = (typeof layers)[number];
export const priorities = ["must", "should", "could"] as const;
export const componentKinds = [
  "source",
  "control",
  "server",
  "cloud",
  "pipeline",
  "analytics",
  "datastore",
  "automation",
  "intel",
  "identity",
  "network",
  "team",
  "business",
  "code",
  "other",
] as const;
export type ComponentKind = (typeof componentKinds)[number];

export const optionSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(150),
    vendor: text(120),
    /** Live link to a Technology record; its costs fill any blank estimate. */
    technologyId: id.nullable().default(null),
    /** Retains the component's incumbent: no new spend, nothing displaced. */
    keepsCurrent: z.boolean().default(false),
    oneTimeCost: amount,
    annualCost: amount,
    servicesCost: amount,
    effortWeeks: z.number().finite().min(0).max(520).nullable().default(null),
    /** Your own team's hours to deploy, separate from paid implementation. */
    deployHours: z
      .number()
      .finite()
      .min(0)
      .max(100000)
      .nullable()
      .default(null),
    /** Ongoing hours a month compared with today: negative saves, positive adds. */
    hoursPerMonth: z
      .number()
      .finite()
      .min(-10000)
      .max(10000)
      .nullable()
      .default(null),
    opsFte: z.number().finite().min(0).max(500).nullable().default(null),
    integrations: z.number().int().min(0).max(500).nullable().default(null),
    notes: text(2000),
    /** Only valid when another component uses this option. */
    requires: z
      .object({ componentId: id, optionId: id })
      .nullable()
      .default(null),
  })
  .strict();
export type DesignOption = z.infer<typeof optionSchema>;

export const incumbentSchema = z
  .object({
    name: z.string().trim().min(1).max(150),
    vendor: text(120),
    technologyId: id.nullable().default(null),
    annualCost: amount,
    opsFte: z.number().finite().min(0).max(500).nullable().default(null),
  })
  .strict();

export const badgeTones = [
  "positive",
  "caution",
  "critical",
  "neutral",
  "ai",
] as const;
export type BadgeTone = (typeof badgeTones)[number];

export const componentSchema = z
  .object({
    id,
    label: z.string().trim().min(1).max(120),
    kind: z.enum(componentKinds).default("other"),
    x: coord,
    y: coord,
    zoneId: id.nullable().default(null),
    layer: z.enum(layers).default("both"),
    purpose: text(4000),
    considerations: text(8000),
    requirements: z
      .array(
        z
          .object({
            id,
            priority: z.enum(priorities),
            text: z.string().trim().min(1).max(400),
          })
          .strict(),
      )
      .max(60)
      .default([]),
    /** What runs here today (current state). */
    current: incumbentSchema.nullable().default(null),
    options: z.array(optionSchema).max(20).default([]),
    /** Box width on the canvas; null uses the standard width. */
    width: z.number().int().min(120).max(800).nullable().default(null),
    /** Accent colour key; null keeps the neutral style. */
    color: z.string().max(20).nullable().default(null),
    /** Badge chosen by hand; null works it out from the design, "" hides it. */
    badge: z
      .object({
        text: z.string().trim().max(40),
        tone: z.enum(badgeTones),
      })
      .strict()
      .nullable()
      .default(null),
  })
  .strict();
export type DesignComponent = z.infer<typeof componentSchema>;

export const zoneSchema = z
  .object({
    id,
    label: z.string().trim().min(1).max(120),
    x: coord,
    y: coord,
    width: z.number().finite().min(80).max(20000),
    height: z.number().finite().min(60).max(20000),
    color: z.string().max(20).default("slate"),
    layer: z.enum(layers).default("both"),
  })
  .strict();
export type DesignZone = z.infer<typeof zoneSchema>;

export const lineShapes = ["curved", "elbow", "straight"] as const;
export type LineShape = (typeof lineShapes)[number];
export const sides = ["top", "right", "bottom", "left"] as const;
export type Side = (typeof sides)[number];
export const flowTones = [
  "default",
  "data",
  "control",
  "identity",
  "alert",
] as const;
export type FlowTone = (typeof flowTones)[number];
const bend = z.number().finite().min(-5000).max(5000).default(0);

export const flowSchema = z
  .object({
    id,
    from: id,
    to: id,
    label: text(80),
    layer: z.enum(layers).default("both"),
    /** Secondary flows are drawn dashed and stay off the delivery critical path. */
    secondary: z.boolean().default(false),
    /** Null follows the diagram's line shape. */
    shape: z.enum(lineShapes).nullable().default(null),
    /** Pinned attachment sides; null picks the sides that face each other. */
    fromSide: z.enum(sides).nullable().default(null),
    toSide: z.enum(sides).nullable().default(null),
    bendX: bend,
    bendY: bend,
    /** Label position along the line, 0 at the start and 1 at the end. */
    labelAt: z.number().finite().min(0).max(1).default(0.5),
    arrow: z.enum(["end", "both", "none"]).default("end"),
    /** Both ends sit at the middle of their side instead of joining the spread. */
    joinEnds: z.boolean().default(false),
    tone: z.enum(flowTones).default("default"),
    /** Step number in the story the diagram tells; null leaves it unnumbered. */
    step: z.number().int().min(1).max(99).nullable().default(null),
  })
  .strict();
export type DesignFlow = z.infer<typeof flowSchema>;

export const noteTones = ["info", "risk", "validate", "decision"] as const;
export type NoteTone = (typeof noteTones)[number];

/** A callout pinned to the canvas: a limitation, assumption or open question. */
export const noteSchema = z
  .object({
    id,
    x: coord,
    y: coord,
    width: z.number().int().min(140).max(600).default(240),
    title: text(80),
    text: text(600),
    tone: z.enum(noteTones).default("info"),
    number: z.number().int().min(1).max(99).nullable().default(null),
    layer: z.enum(layers).default("both"),
  })
  .strict();
export type DesignNote = z.infer<typeof noteSchema>;

/** A column heading across the top of the canvas, shared by comparable diagrams. */
export const laneSchema = z
  .object({
    id,
    label: z.string().trim().min(1).max(60),
    x: coord,
    width: z.number().finite().min(60).max(5000),
  })
  .strict();
export type DesignLane = z.infer<typeof laneSchema>;

export const combinationSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(80),
    picks: z.record(id, id).default({}),
    aiSuggested: z.boolean().default(false),
  })
  .strict();
export type DesignCombination = z.infer<typeof combinationSchema>;

export const canvasSchema = z
  .object({
    version: z.literal(1).default(1),
    summary: text(4000),
    components: z.array(componentSchema).max(250).default([]),
    zones: z.array(zoneSchema).max(60).default([]),
    flows: z.array(flowSchema).max(600).default([]),
    notes: z.array(noteSchema).max(80).default([]),
    lanes: z.array(laneSchema).max(16).default([]),
    /** Shows the line legend in the canvas corner. */
    legend: z.boolean().default(true),
    combinations: z.array(combinationSchema).max(12).default([]),
    activeCombination: id.nullable().default(null),
    lineShape: z.enum(lineShapes).default("curved"),
    /** Lines sharing a box side spread out along it; off joins them at the middle. */
    spreadEnds: z.boolean().default(true),
    /** Blended $/h that turns team hours into money for payback. */
    hourlyRate: z.number().finite().min(0).max(2000).default(95),
    decisions: z
      .array(
        z
          .object({
            id,
            status: z.enum(["proposed", "accepted", "rejected"]),
            text: z.string().trim().min(1).max(400),
          })
          .strict(),
      )
      .max(100)
      .default([]),
  })
  .strict()
  .superRefine((doc, ctx) => {
    const ids = new Set(doc.components.map((c) => c.id));
    if (ids.size !== doc.components.length)
      ctx.addIssue({ code: "custom", message: "Duplicate component" });
    for (const f of doc.flows)
      if (!ids.has(f.from) || !ids.has(f.to) || f.from === f.to)
        ctx.addIssue({ code: "custom", message: "Flow endpoint missing" });
    const zones = new Set(doc.zones.map((z) => z.id));
    for (const c of doc.components)
      if (c.zoneId && !zones.has(c.zoneId))
        ctx.addIssue({ code: "custom", message: "Zone missing" });
  });
export type CanvasContent = z.infer<typeof canvasSchema>;

/** Tiptap JSON. Bounded by the request size limit; structure is the editor's. */
export const docSchema = z
  .object({ type: z.literal("doc"), content: z.array(z.unknown()).max(5000) })
  .passthrough();
export type DocContent = z.infer<typeof docSchema>;

export const pageKinds = ["canvas", "doc"] as const;
export type PageKind = (typeof pageKinds)[number];

export const emptyCanvas = (): CanvasContent =>
  canvasSchema.parse({
    combinations: [{ id: "A", name: "Option A", picks: {} }],
    activeCombination: "A",
  });
export const emptyDoc = (): DocContent => ({
  type: "doc",
  content: [{ type: "paragraph" }],
});

/** Technology fields a design reads, never writes. */
export type TechRef = {
  id: string;
  title: string;
  vendor: string;
  lifecycle: string;
  lifecycleLabel: string;
  oneTimeCost: number | null;
  annualCost: number | null;
  opsFte: number | null;
  inUse: boolean;
};

export type EffectiveOption = DesignOption & {
  technology: TechRef | null;
  /** Fields filled from the linked Technology record rather than this design. */
  inherited: string[];
};

/** A blank design estimate falls back to the linked Technology record. */
export function effectiveOption(
  option: DesignOption,
  techs: ReadonlyMap<string, TechRef>,
): EffectiveOption {
  const technology = option.technologyId
    ? (techs.get(option.technologyId) ?? null)
    : null;
  const inherited: string[] = [];
  const pick = <K extends "oneTimeCost" | "annualCost" | "opsFte">(k: K) => {
    if (option[k] != null || !technology || technology[k] == null)
      return option[k];
    inherited.push(k);
    return technology[k];
  };
  return {
    ...option,
    oneTimeCost: pick("oneTimeCost"),
    annualCost: pick("annualCost"),
    opsFte: pick("opsFte"),
    technology,
    inherited,
  };
}

export const inLayer = (layer: Layer, view: "current" | "target") =>
  layer === "both" || layer === view;

export function selectedOption(
  component: DesignComponent,
  combination: DesignCombination | undefined,
): DesignOption | null {
  if (!component.options.length) return null;
  const chosen = combination?.picks[component.id];
  return component.options.find((o) => o.id === chosen) ?? component.options[0];
}

export type EstateStatus = "retained" | "replaced" | "eliminated";
export type CombinationResult = {
  oneTimeCost: number;
  servicesCost: number;
  annualCost: number;
  /** New spending in year one; incumbents run in parallel until cut-over. */
  yearOne: number;
  displacedAnnual: number;
  netAnnual: number;
  /** Buy + implement + team deploy time + three years running − two years displaced. */
  threeYear: number;
  weeks: number;
  criticalPath: string[];
  opsFte: number;
  currentOpsFte: number;
  integrations: number;
  /** Team hours to deploy the selected options, and their value at the rate. */
  deployHours: number;
  deployCost: number;
  /** Net ongoing hours a month versus today (negative saves). */
  hoursPerMonth: number;
  /** Months for saved hours to repay implementation, licence and deploy time. */
  paybackMonths: number | null;
  estate: { componentId: string; name: string; status: EstateStatus }[];
  conflicts: { componentId: string; message: string }[];
  /** Selected options with no cost estimate at all (excluded from totals). */
  unestimated: { componentId: string; name: string }[];
};

const n = (v: number | null | undefined) => v ?? 0;

/**
 * Costs only the selected option in each target component, never every
 * candidate. Retained incumbents add nothing new; replaced or eliminated
 * incumbents are credited from year two.
 */
export function combinationResult(
  doc: CanvasContent,
  combinationId: string | null,
  techs: ReadonlyMap<string, TechRef>,
): CombinationResult {
  const combo =
    doc.combinations.find((c) => c.id === combinationId) ?? doc.combinations[0];
  const r: CombinationResult = {
    oneTimeCost: 0,
    servicesCost: 0,
    annualCost: 0,
    yearOne: 0,
    displacedAnnual: 0,
    netAnnual: 0,
    threeYear: 0,
    weeks: 0,
    criticalPath: [],
    opsFte: 0,
    currentOpsFte: 0,
    integrations: 0,
    deployHours: 0,
    deployCost: 0,
    hoursPerMonth: 0,
    paybackMonths: null,
    estate: [],
    conflicts: [],
    unestimated: [],
  };
  const weeks = new Map<string, number>();
  const picks = new Map<string, string>();
  const licensed = new Map<string, { oneTime: number; annual: number }>();
  for (const c of doc.components) {
    if (inLayer(c.layer, "current") && c.current)
      r.currentOpsFte += n(c.current.opsFte);
    if (!inLayer(c.layer, "target")) {
      if (c.current) {
        r.displacedAnnual += n(c.current.annualCost);
        r.estate.push({
          componentId: c.id,
          name: c.current.name,
          status: "eliminated",
        });
      }
      continue;
    }
    const chosen = selectedOption(c, combo);
    if (!chosen) {
      if (c.current) {
        r.opsFte += n(c.current.opsFte);
        r.estate.push({
          componentId: c.id,
          name: c.current.name,
          status: "retained",
        });
      }
      continue;
    }
    picks.set(c.id, chosen.id);
    const o = effectiveOption(chosen, techs);
    weeks.set(c.id, n(o.effortWeeks));
    r.integrations += n(o.integrations);
    r.deployHours += n(o.deployHours);
    r.hoursPerMonth += n(o.hoursPerMonth);
    if (o.keepsCurrent) {
      r.opsFte += n(o.opsFte ?? c.current?.opsFte);
      if (c.current)
        r.estate.push({
          componentId: c.id,
          name: c.current.name,
          status: "retained",
        });
      continue;
    }
    r.opsFte += n(o.opsFte);
    // A product already in use costs nothing new.
    if (!o.technology?.inUse) {
      r.servicesCost += n(o.servicesCost);
      // A product picked in several components is licensed once, at its highest price.
      const held = o.technology ? licensed.get(o.technology.id) : undefined;
      const oneTime = n(o.oneTimeCost);
      const annual = n(o.annualCost);
      if (held) {
        r.oneTimeCost += Math.max(0, oneTime - held.oneTime);
        r.annualCost += Math.max(0, annual - held.annual);
        held.oneTime = Math.max(held.oneTime, oneTime);
        held.annual = Math.max(held.annual, annual);
      } else {
        r.oneTimeCost += oneTime;
        r.annualCost += annual;
        if (o.technology) licensed.set(o.technology.id, { oneTime, annual });
      }
      if (
        o.oneTimeCost == null &&
        o.annualCost == null &&
        o.servicesCost == null
      )
        r.unestimated.push({ componentId: c.id, name: o.name });
    }
    if (c.current) {
      r.displacedAnnual += n(c.current.annualCost);
      r.estate.push({
        componentId: c.id,
        name: c.current.name,
        status: "replaced",
      });
    }
  }
  for (const c of doc.components) {
    const chosen = picks.get(c.id);
    const o = c.options.find((x) => x.id === chosen);
    if (!o?.requires) continue;
    if (picks.get(o.requires.componentId) !== o.requires.optionId) {
      const other = doc.components.find(
        (x) => x.id === o.requires!.componentId,
      );
      const need = other?.options.find((x) => x.id === o.requires!.optionId);
      r.conflicts.push({
        componentId: c.id,
        message: `${o.name} requires ${need?.name ?? "another option"}${other ? ` in ${other.label}` : ""}`,
      });
    }
  }
  const path = criticalPath(
    doc.flows.filter((f) => !f.secondary && inLayer(f.layer, "target")),
    weeks,
  );
  r.weeks = path.weeks;
  r.criticalPath = path.ids;
  r.yearOne = r.oneTimeCost + r.servicesCost + r.annualCost;
  r.netAnnual = r.annualCost - r.displacedAnnual;
  const rate = doc.hourlyRate;
  r.deployCost = r.deployHours * rate;
  r.threeYear =
    r.oneTimeCost +
    r.servicesCost +
    r.deployCost +
    3 * r.annualCost -
    2 * r.displacedAnnual +
    36 * r.hoursPerMonth * rate;
  // Payback counts only saved hours and lower running costs against the upfront spend.
  const monthlyGain =
    -r.hoursPerMonth * rate + (r.displacedAnnual - r.annualCost) / 12;
  const upfront = r.oneTimeCost + r.servicesCost + r.deployCost;
  r.paybackMonths =
    monthlyGain > 0 && upfront > 0 ? Math.ceil(upfront / monthlyGain) : null;
  r.opsFte = round1(r.opsFte);
  r.currentOpsFte = round1(r.currentOpsFte);
  return r;
}
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Longest effort-weighted chain along primary flows; cycles are cut. */
export function criticalPath(
  flows: readonly Pick<DesignFlow, "from" | "to">[],
  weeks: ReadonlyMap<string, number>,
): { weeks: number; ids: string[] } {
  const into = new Map<string, string[]>();
  for (const f of flows)
    if (weeks.has(f.from) && weeks.has(f.to))
      into.set(f.to, [...(into.get(f.to) ?? []), f.from]);
  const memo = new Map<string, { weeks: number; ids: string[] }>();
  const visiting = new Set<string>();
  const best = (node: string): { weeks: number; ids: string[] } => {
    const hit = memo.get(node);
    if (hit) return hit;
    visiting.add(node);
    let prior = { weeks: 0, ids: [] as string[] };
    for (const p of into.get(node) ?? []) {
      if (visiting.has(p)) continue;
      const b = best(p);
      if (b.weeks > prior.weeks) prior = b;
    }
    visiting.delete(node);
    const own = weeks.get(node) ?? 0;
    const out = {
      weeks: prior.weeks + own,
      ids: own > 0 ? [...prior.ids, node] : prior.ids,
    };
    memo.set(node, out);
    return out;
  };
  let top = { weeks: 0, ids: [] as string[] };
  for (const node of weeks.keys()) {
    const b = best(node);
    if (b.weeks > top.weeks) top = b;
  }
  return top;
}

// ---- Copilot proposals: reviewed, then applied by the user ----
export const proposalSchema = z
  .object({
    summary: z.string().max(600),
    addComponents: z
      .array(
        z.object({
          id,
          label: z.string().min(1).max(120),
          kind: z.enum(componentKinds),
          purpose: z.string().max(1000),
          zoneId: id.nullable(),
          nearComponentId: id.nullable(),
          options: z
            .array(
              z.object({
                name: z.string().min(1).max(150),
                vendor: z.string().max(120),
                annualCost: z.number().min(0).nullable(),
                notes: z.string().max(600),
              }),
            )
            .max(5),
        }),
      )
      .max(10),
    addFlows: z
      .array(
        z.object({
          from: id,
          to: id,
          label: z.string().max(80),
          secondary: z.boolean(),
        }),
      )
      .max(20),
    addOptions: z
      .array(
        z.object({
          componentId: id,
          name: z.string().min(1).max(150),
          vendor: z.string().max(120),
          annualCost: z.number().min(0).nullable(),
          notes: z.string().max(600),
        }),
      )
      .max(10),
    addRequirements: z
      .array(
        z.object({
          componentId: id,
          priority: z.enum(priorities),
          text: z.string().min(1).max(400),
        }),
      )
      .max(15),
    newCombination: z
      .object({
        name: z.string().min(1).max(80),
        picks: z.array(z.object({ componentId: id, optionName: z.string() })),
      })
      .nullable(),
  })
  .strict();
export type DesignProposal = z.infer<typeof proposalSchema>;

export const proposalSize = (p: DesignProposal) =>
  p.addComponents.length +
  p.addFlows.length +
  p.addOptions.length +
  p.addRequirements.length +
  (p.newCombination ? 1 : 0);

const uid = () =>
  globalThis.crypto?.randomUUID?.().slice(0, 12) ??
  Math.random().toString(36).slice(2, 14);

/**
 * Applies a reviewed proposal. Unknown references are skipped rather than
 * guessed, and the result is revalidated as a whole.
 */
export function applyProposal(
  doc: CanvasContent,
  p: DesignProposal,
  makeId: () => string = uid,
): CanvasContent {
  const next: CanvasContent = structuredClone(doc);
  const idMap = new Map<string, string>();
  const has = (cid: string) => next.components.some((c) => c.id === cid);
  const zones = new Set(next.zones.map((z) => z.id));
  for (const a of p.addComponents) {
    const near = next.components.find((c) => c.id === a.nearComponentId);
    const newId = has(a.id) ? makeId() : a.id;
    idMap.set(a.id, newId);
    next.components.push(
      componentSchema.parse({
        id: newId,
        label: a.label,
        kind: a.kind,
        purpose: a.purpose,
        layer: "target",
        zoneId: a.zoneId && zones.has(a.zoneId) ? a.zoneId : null,
        x: near ? near.x + 30 : 80,
        y: near ? near.y + 150 : 80 + next.components.length * 20,
        options: a.options.map((o) => ({ ...o, id: makeId() })),
      }),
    );
  }
  const ref = (cid: string) => idMap.get(cid) ?? cid;
  for (const f of p.addFlows) {
    const from = ref(f.from);
    const to = ref(f.to);
    if (!has(from) || !has(to) || from === to) continue;
    next.flows.push(
      flowSchema.parse({
        id: makeId(),
        from,
        to,
        label: f.label,
        secondary: f.secondary,
        layer: "target",
      }),
    );
  }
  for (const o of p.addOptions) {
    const c = next.components.find((x) => x.id === ref(o.componentId));
    if (!c || c.options.some((x) => x.name === o.name)) continue;
    c.options.push(
      optionSchema.parse({
        id: makeId(),
        name: o.name,
        vendor: o.vendor,
        annualCost: o.annualCost,
        notes: o.notes,
      }),
    );
  }
  for (const q of p.addRequirements) {
    const c = next.components.find((x) => x.id === ref(q.componentId));
    if (c)
      c.requirements.push({ id: makeId(), priority: q.priority, text: q.text });
  }
  if (p.newCombination && next.combinations.length < 12) {
    const base =
      next.combinations.find((c) => c.id === next.activeCombination) ??
      next.combinations[0];
    const picks = { ...(base?.picks ?? {}) };
    for (const pick of p.newCombination.picks) {
      const c = next.components.find((x) => x.id === ref(pick.componentId));
      const o = c?.options.find(
        (x) => x.name.toLowerCase() === pick.optionName.toLowerCase(),
      );
      if (c && o) picks[c.id] = o.id;
    }
    const cid = makeId();
    next.combinations.push({
      id: cid,
      name: p.newCombination.name,
      picks,
      aiSuggested: true,
    });
    next.activeCombination = cid;
  }
  return canvasSchema.parse(next);
}

/** Compact, model-readable description of a canvas with resolved costs. */
export function describeCanvas(
  doc: CanvasContent,
  techs: ReadonlyMap<string, TechRef>,
) {
  const label = (cid: string) =>
    doc.components.find((c) => c.id === cid)?.label ?? cid;
  return {
    summary: doc.summary,
    zones: doc.zones.map((z) => ({ id: z.id, label: z.label })),
    notes: doc.notes.map((n) => ({
      tone: n.tone,
      layer: n.layer,
      title: n.title,
      text: n.text,
    })),
    components: doc.components.map((c) => ({
      id: c.id,
      label: c.label,
      kind: c.kind,
      layer: c.layer,
      zone: doc.zones.find((z) => z.id === c.zoneId)?.label ?? null,
      purpose: c.purpose,
      considerations: c.considerations,
      requirements: c.requirements.map((q) => `${q.priority}: ${q.text}`),
      current: c.current,
      options: c.options.map((o) => {
        const e = effectiveOption(o, techs);
        return {
          name: e.name,
          vendor: e.vendor,
          inTechnologyInventory: e.technology
            ? `${e.technology.title} (${e.technology.lifecycleLabel})`
            : null,
          keepsCurrent: e.keepsCurrent,
          oneTimeCost: e.oneTimeCost,
          annualCost: e.annualCost,
          servicesCost: e.servicesCost,
          effortWeeks: e.effortWeeks,
          opsFte: e.opsFte,
          customIntegrations: e.integrations,
          notes: e.notes,
          requires: e.requires
            ? `${label(e.requires.componentId)} option`
            : null,
        };
      }),
    })),
    flows: doc.flows.map((f) => ({
      from: f.from,
      to: f.to,
      label: f.label,
      layer: f.layer,
      secondary: f.secondary,
    })),
    combinations: doc.combinations.map((c) => {
      const r = combinationResult(doc, c.id, techs);
      return {
        name: c.name,
        products: Object.fromEntries(
          doc.components
            .filter((x) => x.options.length && inLayer(x.layer, "target"))
            .map((x) => [x.label, selectedOption(x, c)?.name]),
        ),
        yearOne: r.yearOne,
        annualRecurring: r.annualCost,
        netAnnualChange: r.netAnnual,
        threeYearNet: r.threeYear,
        deliveryWeeks: r.weeks,
        opsFte: r.opsFte,
        currentOpsFte: r.currentOpsFte,
        conflicts: r.conflicts.map((x) => x.message),
        unestimated: r.unestimated.map((x) => x.name),
      };
    }),
    decisions: doc.decisions,
  };
}
