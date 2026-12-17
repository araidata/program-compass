import type { SnapshotDataset } from "../server/snapshots";
import type { ExecutiveReport } from "./executive-report";
import type {
  ScheduledImprovement,
  ScheduleResource,
} from "./resource-schedule";
import { initiativeInScope, planningRowInScope } from "./context";
import { workColumns, type WorkKey } from "./strategy-work";

/**
 * Read-only presentation adapter for the Reports story. It reads one scenario's
 * saved executive report (ledger, schedule, objective outlook) and recorded
 * assessments. It never projects maturity: scenarios change what work finishes,
 * not assessed levels.
 */

export type InitiativeState = "done" | "after" | "blocked" | "excluded";
export type StoryInitiative = {
  id: string;
  title: string;
  domainIds: string[];
  team: WorkKey;
  start: string | null;
  end: string | null;
  state: InitiativeState;
  /** First schedule constraint, for work that cannot be scheduled. */
  reason: string | null;
};
export type GapCover = "full" | "part" | "none" | "no-work";
export type StoryDomain = {
  id: string;
  code: string;
  name: string;
  current: number | null;
  target: number | null;
  gap: number | null;
  team: WorkKey;
  initiatives: number;
  done: number;
  cover: GapCover;
  deficiencies: number;
  closed: number;
};
export type ObjectiveState = "on" | "late" | "after" | "open" | "achieved";
export type StoryObjective = {
  id: string;
  title: string;
  target: string | null;
  date: string | null;
  state: ObjectiveState;
  note: string;
};
export type StoryYear = {
  label: string;
  start: string;
  end: string;
  total: number | null;
  oneTime: number;
  recurring: number;
  additional: number | null;
  missing: number;
};
export type StoryScenario = {
  id: string;
  title: string;
  rationale: string;
  currency: string;
  start: string;
  end: string;
  years: StoryYear[];
  cost: number | null;
  investment?: import("./strategic-investment").StrategicInvestment;
  proposedPositions?: {
    id: string;
    title: string;
    team: string;
    startDate: string | null;
  }[];
  workforceYears?: {
    year: number;
    fte: number;
    productive: number;
    operational: number;
    allocated: number;
  }[];
  additionalFunding: number;
  initiatives: StoryInitiative[];
  completedByYear: number[];
  /** linked: deficiencies with at least one addressing initiative. */
  deficiencies: {
    total: number;
    linked: number;
    closed: number;
    closedByYear: number[];
  };
  domains: StoryDomain[];
  objectives: StoryObjective[];
  staffing: {
    authorized: number;
    filled: number;
    vacant: number;
    proposed: number;
  } | null;
  /** Planned load (operational + scheduled) as a share of productive hours, per year. */
  teams: { key: WorkKey; name: string; load: (number | null)[] }[];
};

/** Ending-year fiscal label, FY2027 → FY27. */
export const fiscalLabel = (year: number) =>
  `FY${String(year % 100).padStart(2, "0")}`;
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const num = (v: string | null | undefined) =>
  v === null || v === undefined || v === "" ? null : Number(v);
const dayAfter = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
const yearBefore = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  return dayAfter(d.toISOString().slice(0, 10));
};

/** Where scheduled work stands at the end of the horizon. */
export function initiativeState(
  item: Pick<ScheduledImprovement, "feasible" | "end" | "state">,
  horizonEnd: string,
): InitiativeState {
  if (item.state === "completed") return "done";
  if (!item.feasible || !item.end) return "blocked";
  return item.end <= horizonEnd ? "done" : "after";
}

/** Gap work is full when every initiative linked to the domain finishes. */
export function gapCover(states: InitiativeState[]): GapCover {
  if (!states.length) return "no-work";
  const done = states.filter((s) => s === "done").length;
  return done === states.length ? "full" : done ? "part" : "none";
}

/** A deficiency closes when all initiatives addressing it finish in the plan. */
export function deficiencyCloses(
  initiativeIds: string[],
  outcome: (id: string) => StoryInitiative | undefined,
  by: string,
) {
  if (!initiativeIds.length) return false;
  return initiativeIds.every((id) => {
    const i = outcome(id);
    return i?.state === "done" && (!i.end || i.end <= by);
  });
}

/** Average planned load per fiscal year across a team's position buckets. */
export function teamLoad(
  resources: Pick<ScheduleResource, "months">[],
  years: number,
): (number | null)[] {
  return Array.from({ length: years }, (_, y) => {
    let productive = 0,
      used = 0;
    for (const r of resources)
      for (const m of r.months.slice(y * 12, y * 12 + 12)) {
        productive += m.productive;
        used += m.operational + m.allocated;
      }
    return productive > 0 ? Math.round((used / productive) * 100) : null;
  });
}

export function objectiveState(o: {
  achieved: boolean;
  date: string | null;
  target: string | null;
  horizonEnd: string;
}): ObjectiveState {
  if (o.achieved) return "achieved";
  if (!o.date) return "open";
  if (o.target && o.date > o.target) return "late";
  if (o.date > o.horizonEnd) return "after";
  return "on";
}

export function reportStory(
  data: SnapshotDataset,
  rep: ExecutiveReport,
  scenarioId: string,
  scope: string | null,
): StoryScenario | null {
  const financial = rep.model.report.financial;
  const schedule = rep.schedule;
  if (!financial || !schedule) return null;
  const investment = rep.model.investment!;
  const annual = investment.annual.filter((a) => a.end <= rep.end);
  const end = rep.end;
  const start = annual.length ? yearBefore(annual[0].end) : end;
  const planning = data.planning;
  const rows = planning?.rows ?? [];
  const { keyOfResource, columns } = workColumns(planning?.options, rows);
  const rowById = new Map(rows.map((r) => [r.id, r]));
  // Links can be recorded on either side: an initiative's issueIds or a
  // deficiency's initiativeIds. Domains come from the initiative itself or
  // from the deficiencies it addresses.
  const allIssues = rows.filter((r) => r.kind === "issue");
  const issuesOf = (initiativeId: string) =>
    allIssues.filter(
      (r) =>
        ids(r.values.initiativeIds).includes(initiativeId) ||
        ids(rowById.get(initiativeId)?.values.issueIds).includes(r.id),
    );
  const domainsOf = (initiativeId: string) => [
    ...new Set([
      ...ids(rowById.get(initiativeId)?.values.capabilityIds),
      ...issuesOf(initiativeId).flatMap((r) => ids(r.values.capabilityIds)),
    ]),
  ];
  const initiativesOf = (issueId: string) => [
    ...new Set([
      ...ids(rowById.get(issueId)?.values.initiativeIds),
      ...rows
        .filter(
          (r) =>
            r.kind === "initiative" && ids(r.values.issueIds).includes(issueId),
        )
        .map((r) => r.id),
    ]),
  ];
  const inScope = (id: string) => {
    const r = rowById.get(id);
    return !r || !planning || initiativeInScope(r, planning, scope);
  };

  const initiatives: StoryInitiative[] = [
    ...schedule.improvements
      .filter((i) => inScope(i.id))
      .map((i) => {
        const r = rowById.get(i.id);
        return {
          id: i.id,
          title: i.title,
          domainIds: domainsOf(i.id),
          team: keyOfResource(r?.values.teamId as string | null),
          start: i.start,
          end: i.end,
          state: initiativeState(i, end),
          reason:
            !i.feasible || !i.end
              ? (i.constraints[0]?.message ?? "Not scheduled")
              : null,
        };
      }),
    ...rep.model.excludedImprovements.map((x) => {
      const r = rowById.get(x.id);
      return {
        id: x.id,
        title: x.title,
        domainIds: domainsOf(x.id),
        team: keyOfResource(r?.values.teamId as string | null),
        start: null,
        end: null,
        state: "excluded" as const,
        reason: "Not in this scenario",
      };
    }),
  ];
  const byId = new Map(initiatives.map((i) => [i.id, i]));

  const capabilities = data.capabilities.filter(
    (c) => c.applicable && (!scope || c.pillarKeys.includes(scope)),
  );
  const capIds = new Set(capabilities.map((c) => c.id));
  const issues = rows.filter(
    (r) =>
      r.kind === "issue" &&
      String(r.values.status) !== "resolved" &&
      (!planning || planningRowInScope(r, planning, scope, capIds)),
  );
  const closes = (r: (typeof issues)[number], by: string) =>
    deficiencyCloses(initiativesOf(r.id), (id) => byId.get(id), by);

  const domains: StoryDomain[] = capabilities.map((c) => {
    const work = initiatives.filter((i) => i.domainIds.includes(c.id));
    const teams = new Map<WorkKey, number>();
    for (const w of work) teams.set(w.team, (teams.get(w.team) ?? 0) + 1);
    const own = issues.filter((r) =>
      ids(r.values.capabilityIds).includes(c.id),
    );
    return {
      id: c.id,
      code: c.code,
      name: c.name,
      current: c.currentLevel,
      target: c.targetLevel,
      gap:
        c.currentLevel === null || c.targetLevel === null
          ? null
          : Math.max(0, c.targetLevel - c.currentLevel),
      team: [...teams].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "lead",
      initiatives: work.length,
      done: work.filter((w) => w.state === "done").length,
      cover: gapCover(work.map((w) => w.state)),
      deficiencies: own.length,
      closed: own.filter((r) => closes(r, end)).length,
    };
  });

  const resourcesByTeam = new Map<WorkKey, ScheduleResource[]>();
  for (const r of schedule.resources) {
    const key = keyOfResource(r.teamId);
    resourcesByTeam.set(key, [...(resourcesByTeam.get(key) ?? []), r]);
  }

  return {
    id: scenarioId,
    title: financial.scenario.title,
    rationale: financial.scenario.source ?? "",
    currency: financial.scenario.currency,
    start,
    end,
    years: annual.map((a, i) => {
      return {
        label: fiscalLabel(a.year),
        start: i ? dayAfter(annual[i - 1].end) : start,
        end: a.end,
        total: num(a.total),
        oneTime: Number(a.oneTime),
        recurring: Number(a.recurring),
        additional: num(a.additionalFunding),
        missing: a.missing.length,
      };
    }),
    cost: num(investment.threeYearTotal),
    investment: { ...investment, annual },
    proposedPositions: schedule.resources
      .filter((p) => p.status === "proposed" || p.status === "conditional")
      .map((p) => ({
        id: p.id,
        title: p.title,
        team:
          columns.find((c) => c.key === keyOfResource(p.teamId))?.name ??
          "Unassigned team",
        startDate: p.availableFrom,
      })),
    workforceYears: schedule.annual.slice(0, annual.length).map((a) => ({
      year: a.year,
      fte: a.fte,
      productive: a.productive,
      operational: a.operational,
      allocated: a.allocated,
    })),
    additionalFunding: annual.reduce(
      (s, a) => s + (num(a.additionalFunding) ?? 0),
      0,
    ),
    initiatives,
    completedByYear: annual.map(
      (a) =>
        initiatives.filter(
          (i) => i.state === "done" && (!i.end || i.end <= a.end),
        ).length,
    ),
    deficiencies: {
      total: issues.length,
      linked: issues.filter((r) => initiativesOf(r.id).length).length,
      closed: issues.filter((r) => closes(r, end)).length,
      closedByYear: annual.map(
        (a) => issues.filter((r) => closes(r, a.end)).length,
      ),
    },
    domains,
    objectives: rep.objectives.map((o) => ({
      id: o.objective.id,
      title: o.objective.title,
      target: o.target ?? null,
      date: o.date,
      state: objectiveState({
        achieved: o.objective.lifecycleStatus === "achieved",
        date: o.date,
        target: o.target ?? null,
        horizonEnd: end,
      }),
      note: o.outlook,
    })),
    staffing: schedule.staffing ?? null,
    teams: [...resourcesByTeam]
      .map(([key, list]) => ({
        key,
        name: columns.find((c) => c.key === key)?.name ?? key,
        load: teamLoad(list, annual.length),
      }))
      .filter((t) => t.load.some((v) => v !== null))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Totals for one scenario, used by the cover, comparison and needs. */
export function storyTotals(s: StoryScenario) {
  const count = (state: InitiativeState) =>
    s.initiatives.filter((i) => i.state === state).length;
  const objectives = (state: ObjectiveState) =>
    s.objectives.filter((o) => o.state === state).length;
  const overloaded = s.teams
    .map((t) => {
      const peak = Math.max(...t.load.map((v) => v ?? 0));
      return { key: t.key, name: t.name, peak, year: t.load.indexOf(peak) };
    })
    .filter((t) => t.peak > 100)
    .sort((a, b) => b.peak - a.peak);
  return {
    done: count("done"),
    after: count("after"),
    blocked: count("blocked"),
    excluded: count("excluded"),
    planned: s.initiatives.length,
    onTime: objectives("on") + objectives("achieved"),
    late: objectives("late"),
    beyond: objectives("after") + objectives("open"),
    gapsFull: s.domains.filter((d) => d.gap && d.cover === "full").length,
    gapsPart: s.domains.filter((d) => d.gap && d.cover === "part").length,
    gaps: s.domains.filter((d) => d.gap).length,
    overloaded,
  };
}

export type StoryNeed = {
  kind:
    | "funding"
    | "additional"
    | "people"
    | "capacity"
    | "excluded"
    | "blocked"
    | "carry"
    | "dates";
  title: string;
  detail: string;
  amount: string;
  unit: string;
  when: string;
};

/** What leadership must agree for a scenario to deliver as planned. */
export function storyNeeds(
  s: StoryScenario,
  money: (n: number | null) => string,
): StoryNeed[] {
  const t = storyTotals(s);
  const first = s.years[0];
  const names = (list: { title: string }[], n = 3) =>
    list
      .slice(0, n)
      .map((i) => i.title)
      .join(", ") + (list.length > n ? ` and ${list.length - n} more` : "");
  const plural = (n: number, word: string, many = `${word}s`) =>
    `${n} ${n === 1 ? word : many}`;
  const needs: StoryNeed[] = [];
  if (first)
    needs.push({
      kind: "funding",
      title: `Fund ${first.label} at ${money(first.total)}`,
      detail: `${money(s.cost)} over three years: one-time ${money(s.years.reduce((a, y) => a + y.oneTime, 0))}, recurring ${money(s.years.reduce((a, y) => a + y.recurring, 0))}.${first.missing ? ` ${plural(first.missing, "cost entry", "cost entries")} in ${first.label} still unknown.` : ""}`,
      amount: money(first.total),
      unit: first.label,
      when: `Before ${first.label}`,
    });
  if (s.additionalFunding > 0)
    needs.push({
      kind: "additional",
      title: "Approve funding above the annual budget",
      detail: `Planned spending exceeds approved or requested budget in ${s.years
        .filter((y) => (y.additional ?? 0) > 0)
        .map((y) => y.label)
        .join(", ")}.`,
      amount: money(s.additionalFunding),
      unit: "additional",
      when: "At approval",
    });
  if (s.staffing?.proposed)
    needs.push({
      kind: "people",
      title: `Authorize ${plural(s.staffing.proposed, "new position")}`,
      detail: `Proposed positions this scenario depends on.${s.staffing.vacant ? ` ${plural(s.staffing.vacant, "current vacancy")} also need filling.` : ""}`,
      amount: `+${s.staffing.proposed}`,
      unit: "positions",
      when: first?.label ?? "",
    });
  else if (s.staffing?.vacant)
    needs.push({
      kind: "people",
      title: `Fill ${plural(s.staffing.vacant, "vacant position")}`,
      detail:
        "This scenario adds no positions, so its dates depend on filling today's vacancies.",
      amount: String(s.staffing.vacant),
      unit: "vacancies",
      when: first?.label ?? "",
    });
  for (const o of t.overloaded.slice(0, 2))
    needs.push({
      kind: "capacity",
      title: `Relieve ${o.name} in ${s.years[o.year]?.label ?? ""}`,
      detail: `Planned work needs ${o.peak}% of the team's available hours. Add capacity, move lower-priority work later, or accept later dates.`,
      amount: `${o.peak}%`,
      unit: "load",
      when: s.years[o.year]?.label ?? "",
    });
  const excluded = s.initiatives.filter((i) => i.state === "excluded");
  if (excluded.length)
    needs.push({
      kind: "excluded",
      title: `Agree to leave ${plural(excluded.length, "initiative")} out`,
      detail: `${names(excluded)}.${s.deficiencies.linked ? " Their deficiencies stay open until a later plan includes them." : ""}`,
      amount: String(excluded.length),
      unit: "not included",
      when: "At approval",
    });
  const blocked = s.initiatives.filter((i) => i.state === "blocked");
  if (blocked.length)
    needs.push({
      kind: "blocked",
      title: `Unblock ${plural(blocked.length, "initiative")} that cannot be scheduled`,
      detail: `${names(blocked)}. ${blocked[0].reason ?? ""}`.trim(),
      amount: String(blocked.length),
      unit: "unscheduled",
      when: "At approval",
    });
  const after = s.initiatives.filter((i) => i.state === "after");
  if (after.length)
    needs.push({
      kind: "carry",
      title: `Commit to finishing ${plural(after.length, "initiative")} after the plan`,
      detail: `${names(after)}. Their cost continues into the next plan.`,
      amount: String(after.length),
      unit: "carry over",
      when: `After ${s.years.at(-1)?.label ?? ""}`,
    });
  const moved = s.objectives.filter((o) =>
    ["late", "after", "open"].includes(o.state),
  );
  if (moved.length)
    needs.push({
      kind: "dates",
      title: `Accept new dates for ${plural(moved.length, "objective")}`,
      detail: `${names(moved)}.`,
      amount: String(moved.length),
      unit: "objectives",
      when: "At approval",
    });
  return needs;
}

/** Compact money for headline figures, such as $20.7M. Detail tables keep full amounts. */
export function compactMoney(value: number | null, currency: string) {
  if (value === null || !Number.isFinite(value)) return "Unknown";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: Math.abs(value) >= 1e7 ? 1 : 2,
  }).format(value);
}
