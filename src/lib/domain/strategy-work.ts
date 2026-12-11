import { laborResourceId, type LaborScope } from "./labor";
import type { PlanningData, PlanningRow } from "./planning";

export const workKeys = [
  "arch",
  "eng",
  "ops",
  "grc",
  "lead",
  "infra",
  "ea",
  "sw",
] as const;
export type WorkKey = (typeof workKeys)[number];
export type WorkColumn = {
  key: WorkKey;
  /** Full name, for legends and tooltips. */
  name: string;
  /** Name for labels and filters. */
  label: string;
  /** Table heading. */
  short: string;
};

const names: Record<WorkKey, [name: string, label: string, short: string]> = {
  arch: ["Architecture", "Architecture", "Arch"],
  eng: ["Engineering", "Engineering", "Eng"],
  ops: ["Security Operations", "SecOps", "SecOps"],
  grc: ["Governance, Risk & Compliance", "GRC", "GRC"],
  lead: ["Other teams", "Other teams", "Other"],
  infra: ["Infrastructure & Operations", "Infrastructure", "Infra"],
  ea: ["Enterprise Architecture & Data", "EA & Data", "EA/Data"],
  sw: ["Software Engineering", "Software", "Software"],
};

/**
 * Groups every team into eight fixed, colour-coded columns: the security teams
 * individually and partner departments as one column each. Anything that does
 * not match stays visible under "Other teams" so no hours are ever dropped.
 */
export function workColumns(
  options?: PlanningData["options"] | null,
  /** Work and lead teams on the page; names the "other" column when it holds one team. */
  rows: PlanningRow[] = [],
  leads: (string | null | undefined)[] = [],
) {
  const used = new Set<unknown>(leads);
  for (const r of rows) {
    if (r.kind !== "initiative") continue;
    used.add(r.values.teamId);
    for (const e of r.teamEfforts ?? []) used.add(e.teamId);
  }
  const pillars = options?.pillars ?? [];
  const home =
    pillars.find((p) => /information security/i.test(p.label))?.id ?? null;
  const classify = (label: string, pillarId?: string | null): WorkKey => {
    const department =
      pillars.find((p) => p.id === pillarId)?.label ??
      (label.includes(" · ") ? label.split(" · ")[0] : "");
    if (pillarId && pillarId === home) {
      const team = label.split(" · ").at(-1) ?? "";
      if (/architect/i.test(team)) return "arch";
      if (/engineer/i.test(team)) return "eng";
      if (/operations|\bsoc\b/i.test(team)) return "ops";
      if (/governance|compliance|\bgrc\b/i.test(team)) return "grc";
      return "lead";
    }
    if (/^infrastructure/i.test(department)) return "infra";
    if (/^enterprise architecture/i.test(department)) return "ea";
    if (/^software/i.test(department)) return "sw";
    return "lead";
  };
  const keys = new Map<string, WorkKey>();
  const other = new Set<string>();
  for (const t of options?.teams ?? []) {
    const key = classify(t.label, t.pillarId);
    keys.set(t.id, key);
    if (key === "lead" && used.has(t.id)) other.add(t.name ?? t.label);
  }
  // A pool of unassigned pillar positions belongs to its department's column.
  for (const p of pillars)
    keys.set(`pillar:${p.id}`, p.id === home ? "lead" : classify("", p.id));
  const single = other.size === 1 ? [...other][0] : null;
  const columns: WorkColumn[] = workKeys.map((key) => {
    const [name, label, short] = names[key];
    if (key !== "lead" || !single) return { key, name, label, short };
    const leadership = /leadership/i.test(single);
    return {
      key,
      name: single,
      label: leadership ? "Leadership" : single,
      short: leadership ? "Leads" : "Other",
    };
  });
  const keyOfResource = (id: string | null | undefined): WorkKey =>
    (id && keys.get(id)) || "lead";
  return {
    columns,
    /** Active teams a column can take new hours for. */
    teamsOf: (key: WorkKey) =>
      (options?.teams ?? []).filter(
        (t) =>
          t.active !== false &&
          keys.get(t.id) === key &&
          (key !== "lead" || other.has(t.name ?? t.label)),
      ),
    keyOfResource,
    keyOf: (line: LaborScope) => keyOfResource(laborResourceId(line)),
  };
}

type Dated = {
  targetPeriod?: string | null;
  priority?: number | null;
  title: string;
};
export const targetYear = (period?: string | null) =>
  period?.match(/20\d\d/)?.[0] ?? "No date";
export const periodLabel = (period?: string | null) =>
  period ? period.replace(/FY\s*/, "FY ") : "Not set";
export const priorityLabel = (p?: number | null) =>
  ({ 5: "Highest", 4: "High", 3: "Medium", 2: "Low", 1: "Lowest" })[p ?? 0] ??
  "Not set";
/** Earliest target first; within a period, highest priority then title. */
export function byTarget(a: Dated, b: Dated) {
  const key = (o: Dated) =>
    targetYear(o.targetPeriod) +
    (o.targetPeriod?.match(/Q(\d)/)?.[1] ?? "9") +
    (9 - (o.priority ?? 0));
  const [ka, kb] = [key(a), key(b)];
  return ka < kb ? -1 : ka > kb ? 1 : a.title.localeCompare(b.title);
}
