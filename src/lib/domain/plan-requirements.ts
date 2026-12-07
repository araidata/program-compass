import type { PlanningData, PlanningRow } from "./planning";
import type { WorkforceData } from "./workforce";
import type { Scenario, ScenarioItem } from "./finance";
import {
  fiscalYearStartIso,
  parsePeriod,
  technologyCost,
} from "./improvements";
import { costStart } from "./position-status";

/** Something the selected improvements need that the plan adds automatically. */
export type PlanRequirement = {
  key: string;
  kind: "improvement" | "technology" | "position";
  id: string;
  title: string;
  startDate: string | null;
  /** Titles of the selected improvements that need it; empty when added directly. */
  requiredBy: string[];
  note: string | null;
};
/** Existing technology a selected replacement displaces inside this scenario only. */
export type Displacement = {
  technologyId: string;
  title: string;
  replacedBy: string;
  /** First day without the displaced technology: the day after the replacement's finish. */
  goLive: string;
};
export type PlanRequirements = {
  /** Effective scenario members: improvements, derived requirements and direct additions. */
  members: ScenarioItem[];
  requirements: PlanRequirement[];
  displaced: Displacement[];
  /** Requirements the plan cannot supply (missing, retired, eliminated, conditional). */
  unmet: { improvementId: string; message: string }[];
};

const day = 86400000;
const iso = (n: number) => new Date(n).toISOString().slice(0, 10);
const shiftDay = (date: string, days: number) =>
  iso(Date.parse(`${date}T00:00:00Z`) + days * day);
const earliest = (...dates: (string | null | undefined)[]) =>
  dates.filter((d): d is string => !!d).sort()[0] ?? null;
const strings = (value: unknown) =>
  Array.isArray(value) ? (value as string[]) : [];
/** Authorized positions are funded commitments; every scenario counts them. */
const committedPosition = (status: string) =>
  ["filled", "vacant", "approved_future", "eliminated"].includes(status);

/**
 * Derive everything the chosen improvements need from links recorded on the
 * improvement: prerequisite improvements, proposed technology and new positions.
 * Commitments (authorized positions, existing technology) are never members: every
 * scenario counts them. Recorded dates on a resource win; otherwise it starts when
 * the first improvement that needs it is requested to start.
 */
export function planRequirements(
  items: ScenarioItem[],
  planning: PlanningData,
  workforce: WorkforceData,
  scenario: Scenario,
): PlanRequirements {
  const horizon = fiscalYearStartIso(
    scenario.startYear,
    scenario.fiscalStartMonth,
  );
  const rows = new Map(planning.rows.map((r) => [r.id, r]));
  const title = (r: PlanningRow | undefined, id: string) =>
    r ? String(r.values.title) : id;
  const unmet: PlanRequirements["unmet"] = [];
  const itemFor = (
    key: "initiativeId" | "technologyId" | "positionId",
    id: string,
  ) => items.find((i) => i[key] === id);

  // Chosen improvements plus their unfinished prerequisite chains.
  const selected = new Map<string, string[]>();
  const queue = items
    .filter((i) => i.initiativeId && i.included)
    .map((i) => i.initiativeId!);
  for (const id of queue) if (!selected.has(id)) selected.set(id, []);
  while (queue.length) {
    const id = queue.shift()!;
    const row = rows.get(id);
    if (!row || row.kind !== "initiative") continue;
    for (const depId of strings(row.values.dependencyIds)) {
      const dep = rows.get(depId);
      if (!dep || dep.kind !== "initiative") {
        unmet.push({
          improvementId: id,
          message: `${title(row, id)}: prerequisite ${depId} no longer exists`,
        });
        continue;
      }
      if (dep.values.status === "completed") continue;
      if (dep.values.status === "cancelled") {
        unmet.push({
          improvementId: id,
          message: `${title(row, id)}: prerequisite ${title(dep, depId)} is cancelled`,
        });
        continue;
      }
      const by = selected.get(depId);
      if (by) {
        // Chosen improvements keep an empty list; prerequisites name every needer.
        if (by.length && !by.includes(title(row, id))) by.push(title(row, id));
        continue;
      }
      selected.set(depId, [title(row, id)]);
      queue.push(depId);
    }
  }
  const requested = (id: string) => {
    const row = rows.get(id)!,
      item = itemFor("initiativeId", id),
      period = parsePeriod(
        typeof row.values.targetPeriod === "string"
          ? row.values.targetPeriod
          : null,
        scenario.fiscalStartMonth,
      );
    const start =
      item?.startDate ??
      (typeof row.values.startDate === "string"
        ? row.values.startDate
        : null) ??
      period?.start ??
      horizon;
    return {
      start: start < horizon ? horizon : start,
      end:
        item?.endDate ??
        (typeof row.values.endDate === "string" ? row.values.endDate : null) ??
        period?.end ??
        null,
    };
  };

  type Need = { id: string; start: string; by: string[]; end: string | null };
  const positionNeeds = new Map<string, Need>();
  const technologyNeeds = new Map<string, Need>();
  const need = (map: Map<string, Need>, id: string, improvementId: string) => {
    const when = requested(improvementId),
      by = title(rows.get(improvementId), improvementId);
    const current = map.get(id);
    if (!current)
      map.set(id, { id, start: when.start, end: when.end, by: [by] });
    else {
      current.start = earliest(current.start, when.start)!;
      current.end = earliest(current.end, when.end);
      if (!current.by.includes(by)) current.by.push(by);
    }
  };
  const illustrative =
    scenario.conditional === true && scenario.evidenceStatus === "illustrative";
  for (const id of selected.keys()) {
    const row = rows.get(id);
    if (!row || row.kind !== "initiative") continue;
    const positionIds = new Set([
      ...strings(row.values.positionIds),
      ...(row.teamEfforts ?? []).flatMap((e) =>
        e.positionId ? [e.positionId] : [],
      ),
    ]);
    for (const pid of positionIds) {
      const p = workforce.positions.find((x) => x.id === pid);
      if (!p)
        unmet.push({
          improvementId: id,
          message: `${title(row, id)}: required position ${pid} no longer exists`,
        });
      else if (p.status === "eliminated")
        unmet.push({
          improvementId: id,
          message: `${title(row, id)}: required position ${p.title} is eliminated`,
        });
      else if (p.status === "conditional" && !illustrative)
        unmet.push({
          improvementId: id,
          message: `${title(row, id)}: ${p.title} is a conditional position; it counts only in an illustrative scenario`,
        });
      else if (!committedPosition(p.status)) need(positionNeeds, pid, id);
    }
    for (const tid of strings(row.values.technologyIds)) {
      const t = rows.get(tid);
      if (!t || t.kind !== "technology")
        unmet.push({
          improvementId: id,
          message: `${title(row, id)}: required technology ${tid} no longer exists`,
        });
      else if (t.values.state === "retired")
        unmet.push({
          improvementId: id,
          message: `${title(row, id)}: required technology ${title(t, tid)} is retired`,
        });
      else if (t.values.state !== "existing") need(technologyNeeds, tid, id);
    }
  }

  // Proposed technology added directly (not needed by any improvement) still competes
  // with its alternatives, so legacy selections never buy every option.
  for (const i of items)
    if (i.technologyId && i.included && !technologyNeeds.has(i.technologyId)) {
      const t = rows.get(i.technologyId);
      if (
        t?.kind === "technology" &&
        !["existing", "retired"].includes(String(t.values.state))
      )
        technologyNeeds.set(i.technologyId, {
          id: i.technologyId,
          start:
            i.startDate ??
            (typeof t.values.startDate === "string"
              ? t.values.startDate
              : horizon),
          end: null,
          by: [],
        });
    }

  // Alternatives of each other count once: the selected or acquiring option,
  // otherwise the higher known estimate until one is chosen.
  const notes = new Map<string, string>();
  const ids = [...technologyNeeds.keys()].sort();
  const group = new Map(ids.map((id) => [id, id]));
  const root = (id: string): string =>
    group.get(id) === id ? id : root(group.get(id)!);
  for (const a of ids)
    for (const b of strings(rows.get(a)!.values.alternativeIds))
      if (technologyNeeds.has(b)) group.set(root(b), root(a));
  const groups = new Map<string, string[]>();
  for (const id of ids)
    groups.set(root(id), [...(groups.get(root(id)) ?? []), id]);
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const values = (id: string) => rows.get(id)!.values;
    const decided = members.filter(
      (id) =>
        !!values(id).selectedOption || values(id).decision === "acquisition",
    );
    const estimate = (id: string) => {
      const c = technologyCost(values(id));
      return c.oneTime == null && c.annual == null
        ? -Infinity
        : (c.oneTime ?? 0) + (c.annual ?? 0);
    };
    const pool = decided.length ? decided : members;
    const winner = [...pool].sort(
      (a, b) => estimate(b) - estimate(a) || a.localeCompare(b),
    )[0];
    const losers = members.filter((id) => id !== winner);
    const kept = technologyNeeds.get(winner)!;
    for (const id of losers) {
      const lost = technologyNeeds.get(id)!;
      kept.start = earliest(kept.start, lost.start)!;
      kept.end = earliest(kept.end, lost.end);
      for (const by of lost.by) if (!kept.by.includes(by)) kept.by.push(by);
      technologyNeeds.delete(id);
    }
    if (decided.length !== 1)
      notes.set(
        winner,
        `Pending selection: counts the higher estimate of ${members.map((id) => title(rows.get(id), id)).join(" or ")}`,
      );
  }

  // A replacement displaces the existing technology it lists, inside this scenario
  // only. Both run until the replacement's work finishes (migration overlap).
  const displaced = new Map<string, Displacement>();
  for (const [tid, n] of technologyNeeds) {
    const t = rows.get(tid)!;
    if (t.values.decision !== "replacement") continue;
    const recordedStart =
      typeof t.values.startDate === "string" ? t.values.startDate : null;
    const goLive = n.end ? shiftDay(n.end, 1) : (recordedStart ?? n.start);
    for (const aid of strings(t.values.alternativeIds)) {
      const old = rows.get(aid);
      if (old?.kind !== "technology" || old.values.state !== "existing")
        continue;
      const prior = displaced.get(aid);
      if (!prior || goLive < prior.goLive)
        displaced.set(aid, {
          technologyId: aid,
          title: title(old, aid),
          replacedBy: title(t, tid),
          goLive,
        });
      notes.set(
        tid,
        [notes.get(tid), `Replaces ${title(old, aid)} from ${goLive}`]
          .filter(Boolean)
          .join(" · "),
      );
    }
  }

  const member = (
    patch: Pick<
      ScenarioItem,
      "title" | "initiativeId" | "technologyId" | "positionId"
    >,
    startDate: string | null,
    source: string,
  ): ScenarioItem => ({
    scenarioId: items[0]?.scenarioId ?? "",
    ...patch,
    included: true,
    startDate,
    endDate: null,
    source,
    deferral: "",
  });
  const members: ScenarioItem[] = [];
  const requirements: PlanRequirement[] = [];
  for (const [id, by] of selected) {
    const explicit = itemFor("initiativeId", id);
    if (explicit?.included) members.push(explicit);
    else {
      members.push(
        member(
          {
            title: title(rows.get(id), id),
            initiativeId: id,
            technologyId: null,
            positionId: null,
          },
          null,
          "Prerequisite",
        ),
      );
      requirements.push({
        key: `initiative:${id}`,
        kind: "improvement",
        id,
        title: title(rows.get(id), id),
        startDate: null,
        requiredBy: by,
        note: "Prerequisite",
      });
    }
  }
  for (const n of technologyNeeds.values()) {
    const t = rows.get(n.id)!;
    const explicit = itemFor("technologyId", n.id);
    const start =
      (explicit?.included ? explicit.startDate : null) ??
      // A recorded date before the plan is stale; the needing improvement sets it.
      (typeof t.values.startDate === "string" && t.values.startDate >= horizon
        ? t.values.startDate
        : null) ??
      n.start;
    members.push(
      member(
        {
          title: title(t, n.id),
          initiativeId: null,
          technologyId: n.id,
          positionId: null,
        },
        start,
        n.by.length ? "Required by improvement" : "Added directly",
      ),
    );
    requirements.push({
      key: `technology:${n.id}`,
      kind: "technology",
      id: n.id,
      title: title(t, n.id),
      startDate: start,
      requiredBy: n.by,
      note: notes.get(n.id) ?? null,
    });
  }
  for (const n of positionNeeds.values()) {
    const p = workforce.positions.find((x) => x.id === n.id)!;
    const explicit = itemFor("positionId", n.id);
    const recorded = costStart(p, horizon);
    const start =
      (explicit?.included ? explicit.startDate : null) ??
      (recorded && recorded > horizon ? recorded : null) ??
      n.start;
    members.push(
      member(
        {
          title: p.title,
          initiativeId: null,
          technologyId: null,
          positionId: n.id,
        },
        start,
        "Required by improvement",
      ),
    );
    requirements.push({
      key: `position:${n.id}`,
      kind: "position",
      id: n.id,
      title: p.title,
      startDate: start,
      requiredBy: n.by,
      note: null,
    });
  }
  // Direct additions: an included proposed position nothing requires.
  for (const i of items) {
    if (!i.positionId || !i.included || positionNeeds.has(i.positionId))
      continue;
    const p = workforce.positions.find((x) => x.id === i.positionId);
    if (!p || committedPosition(p.status)) continue;
    if (p.status === "conditional" && !illustrative) continue;
    members.push(i);
    requirements.push({
      key: `position:${p.id}`,
      kind: "position",
      id: p.id,
      title: p.title,
      startDate: i.startDate,
      requiredBy: [],
      note: null,
    });
  }
  // Excluded improvements stay visible as decisions; they never count.
  for (const i of items)
    if (i.initiativeId && !i.included && !selected.has(i.initiativeId))
      members.push(i);
  return { members, requirements, displaced: [...displaced.values()], unmet };
}

/**
 * End a displaced technology's costs inside the scenario. A contracted service period
 * that has begun by go-live runs to its end; later cycles and estimates stop.
 */
export function displaceLine<
  T extends {
    technologyId: string | null;
    startDate: string | null;
    endDate: string | null;
    renewalBasis?: { basis: string } | null;
  },
>(line: T, displaced: Displacement[]): T {
  const d = line.technologyId
    ? displaced.find((x) => x.technologyId === line.technologyId)
    : undefined;
  if (!d) return line;
  if (line.startDate && line.startDate >= d.goLive)
    return { ...line, endDate: shiftDay(line.startDate, -1) };
  if (line.renewalBasis && line.renewalBasis.basis !== "future amount unknown")
    return line;
  const last = shiftDay(d.goLive, -1);
  return {
    ...line,
    endDate: line.endDate && line.endDate < last ? line.endDate : last,
  };
}
