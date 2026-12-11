import type { FinanceData, FinanceRow } from "@/lib/domain/finance";
import { fiscalYearStartIso } from "@/lib/domain/improvements";
import {
  planningPositionAllocations,
  type PlanningBoundary,
} from "@/lib/domain/planning-boundary";
import {
  readScenarioAssumptions,
  scenarioHorizon,
  type ScenarioAssumptions,
} from "@/lib/domain/scenario-assumptions";
import {
  objectiveStatus,
  type ObjectiveStatus,
  type PlanObjective,
  type ScenarioOutcome,
} from "@/lib/domain/scenario-outcome";
import type { WorkforceData } from "@/lib/domain/workforce";
import type { ScenarioEdit } from "./scenario-store";

/** A saved scenario, read the way the Planning & Funding pages show it. */
export type ScenarioView = {
  row: FinanceRow;
  id: string;
  title: string;
  isDefault: boolean;
  archived: boolean;
  /** Included initiatives. */
  ids: ReadonlySet<string>;
  items: ReadonlyMap<string, FinanceRow["values"]>;
  funding: ReadonlyMap<number, string | null>;
  assumptions: ScenarioAssumptions;
  boundary: PlanningBoundary;
  first: ReadonlySet<string>;
  year: number;
  years: number[];
  fiscalStartMonth: number;
  currency: string;
};
export function readScenario(data: FinanceData, row: FinanceRow): ScenarioView {
  const mine = data.rows.filter((r) => r.values.scenarioId === row.id);
  const assumptions = readScenarioAssumptions(row.values.assumptions);
  const items = new Map(
    mine
      .filter((r) => r.kind === "item" && r.values.initiativeId)
      .map((r) => [String(r.values.initiativeId), r.values]),
  );
  const year = Number(row.values.startYear);
  return {
    row,
    id: row.id,
    title: String(row.values.title),
    isDefault: Boolean(row.values.isDefault),
    archived: !row.values.active,
    ids: new Set([...items].filter(([, v]) => v.included).map(([id]) => id)),
    items,
    funding: new Map(
      mine
        .filter((r) => r.kind === "budget")
        .map((r) => [
          Number(r.values.year),
          r.values.amount == null ? null : String(r.values.amount),
        ]),
    ),
    assumptions,
    boundary: assumptions.planningBoundary ?? { kind: "enterprise" },
    first: new Set(assumptions.firstObjectives),
    year,
    years: Array.from(
      { length: scenarioHorizon(row.values) },
      (_, n) => year + n,
    ),
    fiscalStartMonth: Number(row.values.fiscalStartMonth),
    currency: String(row.values.currency),
  };
}
export const plural = (n: number, word: string) =>
  `${n} ${word}${n === 1 ? "" : "s"}`;
export const listOf = (names: string[]) =>
  names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
export const whole = (n: number) => Math.round(n).toLocaleString("en-US");
export const monthYear = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export const periodText = (period: string | null) =>
  period ? `Due ${period.replace(/FY\s*/, "FY ")}` : "No due date";
export const yearsText = (years: number[]) =>
  `FY ${years[0]}${years.length > 1 ? `–${years.at(-1)}` : ""}`;

export const priorityNames: Record<number, string> = {
  5: "Highest priority",
  4: "High priority",
  3: "Medium priority",
  2: "Low priority",
  1: "Lowest priority",
};

/** Team names, and the one heading each team's hours are shown under. */
export function teamNames(workforce: WorkforceData) {
  const pillars = new Map(workforce.pillars.map((p) => [p.id, p]));
  const teams = new Map((workforce.teams ?? []).map((t) => [t.id, t]));
  const saved = workforce.configuration?.defaultPlanningBoundary;
  const home =
    saved?.kind === "pillar"
      ? saved.id
      : workforce.pillars.find((p) => /information security/i.test(p.name))?.id;
  const pillarOf = (id: string) =>
    id.startsWith("pillar:") ? id.slice(7) : teams.get(id)?.pillarId;
  const pillarName = (id?: string | null) =>
    (id && pillars.get(id)?.name) || "Other";
  return {
    home,
    name: (id: string) =>
      teams.get(id)?.name ??
      (id.startsWith("pillar:") ? pillarName(pillarOf(id)) : "Unassigned team"),
    pillar: (id: string) => pillarName(pillarOf(id)),
    isHome: (id: string) => !!home && pillarOf(id) === home,
    /** Our own teams stand alone; every other department is one line. */
    heading: (id: string) =>
      !!home && pillarOf(id) === home
        ? (teams.get(id)?.name ?? pillarName(pillarOf(id)))
        : departmentOf(pillarName(pillarOf(id))),
  };
}
/** "Software Engineering: Courts" and "Software Engineering: Jail" are one department. */
const departmentOf = (pillar: string) => pillar.split(/[:(]/)[0].trim();

/** Titles people hold today, in the teams this scenario counts. */
export function staffTitles(
  workforce: WorkforceData,
  boundary: PlanningBoundary,
) {
  let counted: Map<string, number> | null = null;
  try {
    counted = planningPositionAllocations(workforce, boundary);
  } catch {
    // An out-of-date boundary still lets every title be listed.
  }
  const titles: {
    name: string;
    teamId: string;
    positionId: string;
    have: number;
  }[] = [];
  for (const p of workforce.positions) {
    if (p.status !== "filled" || !p.teamId) continue;
    if (counted && !counted.has(p.id)) continue;
    const name = titleText(p.title);
    const same = titles.find((t) => t.name === name && t.teamId === p.teamId);
    if (same) same.have++;
    else titles.push({ name, teamId: p.teamId, positionId: p.id, have: 1 });
  }
  return titles;
}
/** "Security Engineer (1 of 2)" is one title held by two people. */
export const titleText = (title: string) =>
  title.replace(/ \(\d+ of \d+\)$/, "");

export const chosenIn = (view: ScenarioView, objective: PlanObjective) =>
  objective.initiatives.filter((i) => view.ids.has(i.id));

/** Objectives in a scenario, in the order it does them. */
export function chosenObjectives(
  view: ScenarioView,
  objectives: PlanObjective[],
) {
  return objectives
    .filter((o) => chosenIn(view, o).length)
    .sort(
      (a, b) =>
        Number(view.first.has(b.id)) - Number(view.first.has(a.id)) ||
        b.priority - a.priority ||
        (a.due ?? "9").localeCompare(b.due ?? "9"),
    );
}
export const statusOf = (
  view: ScenarioView,
  objective: PlanObjective,
  outcome: ScenarioOutcome | null,
) =>
  objectiveStatus(
    objective,
    chosenIn(view, objective).map((i) => i.id),
    outcome,
  );
export type Tally = Record<ObjectiveStatus["kind"], number>;
export function tally(
  view: ScenarioView,
  objectives: PlanObjective[],
  outcome: ScenarioOutcome | null,
): Tally {
  const count: Tally = { "on-time": 0, late: 0, waiting: 0, "no-fit": 0 };
  for (const o of chosenObjectives(view, objectives)) {
    const s = statusOf(view, o, outcome);
    if (s) count[s.kind]++;
  }
  return count;
}
export const workHours = (view: ScenarioView, objectives: PlanObjective[]) =>
  objectives.flatMap((o) => chosenIn(view, o)).reduce((n, i) => n + i.hours, 0);

export function statusText(
  status: ObjectiveStatus,
  objective: PlanObjective,
  view: ScenarioView,
  teamName: (id: string) => string,
) {
  const n = chosenIn(view, objective).length;
  const of = objective.initiatives.length;
  const part = n < of ? ` (${n} of ${of} initiatives)` : "";
  const done = status.end ? `Done ${monthYear(status.end)}` : "Done";
  switch (status.kind) {
    case "waiting":
      return `No date. Needs ${
        status.waitsFor.length > 2
          ? plural(status.waitsFor.length, "other team")
          : listOf(status.waitsFor.map(teamName))
      }`;
    case "no-fit":
      return `Doesn't fit by FY ${view.years.at(-1)}${part}`;
    case "late":
      return `${done}, ${plural(status.monthsLate, "month")} late${part}`;
    default:
      return `${done}${objective.due ? ", on time" : ""}${part}`;
  }
}
export function statusShort(status: ObjectiveStatus, objective: PlanObjective) {
  const done = status.end ? monthYear(status.end) : "Done";
  return status.kind === "waiting"
    ? "No date"
    : status.kind === "no-fit"
      ? "Doesn't fit"
      : status.kind === "late"
        ? `${done}, late`
        : `${done}${objective.due ? ", on time" : ""}`;
}

/** Where dates fall along a scenario's years, in percent. */
export function axis(view: ScenarioView) {
  const from = fiscalYearStartIso(view.year, view.fiscalStartMonth);
  const at = (iso: string, extra: number) =>
    Math.max(
      0,
      Math.min(
        100,
        (((+iso.slice(0, 4) - +from.slice(0, 4)) * 12 +
          +iso.slice(5, 7) -
          +from.slice(5, 7) +
          extra) /
          (view.years.length * 12)) *
          100,
      ),
    );
  return {
    start: (iso: string) => at(iso, 0),
    end: (iso: string) => at(iso, 1),
    inside: (iso: string) =>
      iso >= from &&
      iso <
        fiscalYearStartIso(
          view.year + view.years.length,
          view.fiscalStartMonth,
        ),
  };
}

/** Puts objectives' work in or out of a scenario. */
export function includeEdit(
  view: ScenarioView,
  objectives: PlanObjective[],
  on: boolean,
): ScenarioEdit {
  const initiatives = objectives.flatMap((o) => o.initiatives);
  const edit = initiativeEdit(
    view,
    initiatives.map((i) => i.id),
    on,
    new Map(initiatives.map((i) => [i.id, i.title])),
  );
  const removed = new Set(objectives.map((o) => o.id));
  if (!on && [...view.first].some((id) => removed.has(id)))
    edit.assumptions = {
      ...edit.assumptions,
      firstObjectives: [...view.first].filter((id) => !removed.has(id)),
    };
  return edit;
}
export function initiativeEdit(
  view: ScenarioView,
  ids: string[],
  on: boolean,
  titles: ReadonlyMap<string, string>,
): ScenarioEdit {
  const { scheduling } = view.assumptions;
  // Older plans could park work for later; adding it again brings it back.
  const parked = on
    ? ids.filter((id) => scheduling.improvements[id]?.deferred)
    : [];
  return {
    items: Object.fromEntries(
      ids.map((id) => [
        id,
        { included: on, title: (titles.get(id) ?? id).slice(0, 150) },
      ]),
    ),
    ...(parked.length
      ? {
          assumptions: {
            scheduling: {
              ...scheduling,
              improvements: Object.fromEntries(
                Object.entries(scheduling.improvements).map(([id, v]) => [
                  id,
                  parked.includes(id) ? { ...v, deferred: false } : v,
                ]),
              ),
            },
          },
        }
      : {}),
  };
}
