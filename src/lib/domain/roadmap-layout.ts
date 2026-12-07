import { committedWork } from "./improvements";
import { pillars, type PillarId } from "@/lib/pillars";

/**
 * Pure layout rules for the executive roadmap: which pillar lane an
 * improvement belongs to, how bars pack into tracks, and how status is
 * expressed as a fill rather than a word.
 */

/** Leading clause of an improvement title, for use on a bar. */
export function shortTitle(title: string) {
  const lead = title
    .split(";")[0]
    .trim()
    .replace(/[.,:]+$/, "");
  return lead || title.trim();
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/and/g, "")
    .replace(/[^a-z0-9]/g, "");

/**
 * Roadmap pillar a delivery team belongs to: a team named after a pillar
 * (for example "Security Operations") maps to it; otherwise its organizational
 * pillar when that is a roadmap pillar. Null when neither applies.
 */
export function teamPillar(team: {
  label: string;
  name?: string;
  pillar?: string;
}): PillarId | null {
  const name = norm(team.name ?? team.label);
  const named = pillars.find(
    (p) => norm(p.name) === name || norm(p.short) === name,
  );
  return named?.id ?? pillars.find((p) => p.id === team.pillar)?.id ?? null;
}

/**
 * Lane for an improvement: the lead delivery team's pillar (the team with the
 * most hours, else the assigned team). Without a team that maps to a pillar,
 * the pillar most of its linked capabilities belong to.
 */
export function improvementPillar(
  teamIds: string[],
  teams: { id: string; label: string; name?: string; pillar?: string }[],
  capabilityIds: string[],
  capabilities: { id: string; pillars: string[] }[],
): PillarId | null {
  for (const id of teamIds) {
    const team = teams.find((t) => t.id === id);
    const pillar = team ? teamPillar(team) : null;
    if (pillar) return pillar;
  }
  return pillarOf(capabilityIds, capabilities);
}

/**
 * Capability lane: the pillar most of its linked capabilities belong
 * to. Ties go to the pillar of the first linked capability; no pillar is null.
 */
export function pillarOf(
  capabilityIds: string[],
  capabilities: { id: string; pillars: string[] }[],
): PillarId | null {
  const byId = new Map(capabilities.map((c) => [c.id, c.pillars]));
  const counts = new Map<PillarId, number>();
  const valid = (p: string): p is PillarId => pillars.some((x) => x.id === p);
  for (const id of capabilityIds)
    for (const p of byId.get(id) ?? [])
      if (valid(p)) counts.set(p, (counts.get(p) ?? 0) + 1);
  if (!counts.size) return null;
  const best = Math.max(...counts.values());
  const first = capabilityIds
    .flatMap((id) => byId.get(id) ?? [])
    .find((p): p is PillarId => valid(p) && counts.get(p) === best);
  return first ?? null;
}

const dayOf = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const lastDay = (y: number, m: number) =>
  new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
/** Shift a date by whole months; month-end dates stay month-end. */
function addMonths(iso: string, months: number) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = total % 12;
  const day =
    d === lastDay(y, m - 1) ? lastDay(ny, nm) : Math.min(d, lastDay(ny, nm));
  return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export type DependencyConflict = {
  id: string;
  prerequisiteId: string;
  /** Proposed dates: shifted by whole months to start after the prerequisite. */
  start: string;
  end: string;
};

/**
 * Improvements whose committed start falls on or before a prerequisite's end.
 * Only committed dates conflict; forecast timing already waits for
 * prerequisites. The latest-ending prerequisite drives the proposed move.
 */
export function dependencyConflicts(
  items: {
    id: string;
    start: string | null;
    end: string | null;
    committed: boolean;
    dependencyIds: string[];
  }[],
): DependencyConflict[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const found: DependencyConflict[] = [];
  for (const item of items) {
    if (!item.committed || !item.start || !item.end) continue;
    const blocking = item.dependencyIds
      .map((id) => byId.get(id))
      .filter(
        (p): p is NonNullable<typeof p> =>
          !!p?.end && dayOf(p.end) >= dayOf(item.start!),
      )
      .sort((a, b) => dayOf(b.end!) - dayOf(a.end!))[0];
    if (!blocking) continue;
    let months = 1;
    while (dayOf(addMonths(item.start, months)) <= dayOf(blocking.end!))
      months += 1;
    found.push({
      id: item.id,
      prerequisiteId: blocking.id,
      start: addMonths(item.start, months),
      end: addMonths(item.end, months),
    });
  }
  return found;
}

/**
 * Greedy interval packing: each item goes on the first track whose last item
 * ends (plus `gap`) at or before it starts. Order is by start, then longer
 * first, so the result is stable for equal inputs.
 */
export function packLanes<T>(
  items: { item: T; start: number; end: number }[],
  gap = 0,
): { item: T; start: number; end: number; track: number }[] {
  const sorted = [...items].sort(
    (a, b) => a.start - b.start || b.end - b.start - (a.end - a.start),
  );
  const trackEnds: number[] = [];
  return sorted.map((entry) => {
    let track = trackEnds.findIndex((end) => end + gap <= entry.start);
    if (track === -1) {
      track = trackEnds.length;
      trackEnds.push(entry.end);
    } else trackEnds[track] = entry.end;
    return { ...entry, track };
  });
}

/**
 * Packing that keeps prerequisite chains together. Items linked by
 * dependencies (within the same lane) form a block placed on consecutive
 * tracks, each prerequisite directly above what depends on it, at the first
 * position where every row of the block is free. Unlinked items then fill the
 * remaining space greedily by start.
 */
export function packWithDependencies<T>(
  items: {
    item: T;
    id: string;
    start: number;
    end: number;
    dependencyIds: string[];
  }[],
  gap = 0,
): { item: T; start: number; end: number; track: number }[] {
  const byId = new Map(items.map((e) => [e.id, e]));
  const neighbours = new Map<string, Set<string>>(
    items.map((e) => [e.id, new Set<string>()]),
  );
  for (const e of items)
    for (const d of e.dependencyIds)
      if (byId.has(d) && d !== e.id) {
        neighbours.get(e.id)!.add(d);
        neighbours.get(d)!.add(e.id);
      }
  // Connected components of the dependency graph.
  const seen = new Set<string>();
  const components: (typeof items)[] = [];
  for (const e of items) {
    if (seen.has(e.id)) continue;
    const stack = [e.id];
    const group: typeof items = [];
    seen.add(e.id);
    while (stack.length) {
      const id = stack.pop()!;
      group.push(byId.get(id)!);
      for (const n of neighbours.get(id)!)
        if (!seen.has(n)) {
          seen.add(n);
          stack.push(n);
        }
    }
    components.push(group);
  }
  // Depth = longest prerequisite path, so prerequisites sit above dependents.
  const depth = new Map<string, number>();
  const depthOf = (id: string, trail = new Set<string>()): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (trail.has(id)) return 0;
    trail.add(id);
    const deps = byId.get(id)!.dependencyIds.filter((d) => byId.has(d));
    const value = deps.length
      ? 1 + Math.max(...deps.map((d) => depthOf(d, trail)))
      : 0;
    trail.delete(id);
    depth.set(id, value);
    return value;
  };
  const rows: { start: number; end: number }[][] = [];
  const free = (track: number, start: number, end: number) =>
    (rows[track] ?? []).every(
      (r) => r.end + gap <= start || end + gap <= r.start,
    );
  const place = (track: number, start: number, end: number) =>
    (rows[track] ??= []).push({ start, end });
  const placed: { item: T; start: number; end: number; track: number }[] = [];
  const blocks = components
    .filter((c) => c.length > 1)
    .map((c) =>
      [...c].sort(
        (a, b) =>
          depthOf(a.id) - depthOf(b.id) || a.start - b.start || a.end - b.end,
      ),
    )
    .sort(
      (a, b) =>
        Math.min(...a.map((e) => e.start)) - Math.min(...b.map((e) => e.start)),
    );
  for (const block of blocks) {
    let base = 0;
    while (!block.every((e, i) => free(base + i, e.start, e.end))) base += 1;
    block.forEach((e, i) => {
      place(base + i, e.start, e.end);
      placed.push({
        item: e.item,
        start: e.start,
        end: e.end,
        track: base + i,
      });
    });
  }
  const singles = components
    .filter((c) => c.length === 1)
    .map((c) => c[0])
    .sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  for (const e of singles) {
    let track = 0;
    while (!free(track, e.start, e.end)) track += 1;
    place(track, e.start, e.end);
    placed.push({ item: e.item, start: e.start, end: e.end, track });
  }
  return placed;
}

/** How committed an improvement is, shown as the bar's fill. */
export type RoadmapFill =
  "funded" | "proposed" | "tentative" | "complete" | "paused";

export const fillLabels: Record<RoadmapFill, string> = {
  funded: "Committed",
  proposed: "Intended timing",
  tentative: "Timing not committed",
  complete: "Complete",
  paused: "Blocked or deferred",
};

export function roadmapFill(
  status: unknown,
  investmentState: unknown,
  basis: string,
): RoadmapFill {
  if (status === "completed") return "complete";
  if (status === "blocked" || status === "deferred" || status === "cancelled")
    return "paused";
  // Committed dates on approved or under-way work; intended dates set on proposed
  // or planned work; everything else is placed by forecast or desired period.
  if (basis === "Committed" && committedWork({ status, investmentState }))
    return "funded";
  if (basis === "Committed" || basis === "Intended") return "proposed";
  return "tentative";
}

/** Compact hour figure for headline tiles: 840 → "840", 58 200 → "58.2k". */
export function compactNumber(value: number) {
  if (Math.abs(value) < 1000) return Math.round(value).toLocaleString("en-US");
  if (Math.abs(value) < 1_000_000)
    return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0).replace(/\.0$/, "")}k`;
  return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
}
