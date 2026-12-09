import type { PositionView, WorkforceData } from "./workforce";
import { laborPositionMatches, type LaborScope } from "./labor";
import { personnelCosts } from "./position-status";

/** Each group carries the placement used by its Add position action. */
export function positionGroup(
  data: WorkforceData,
  position: PositionView,
  by: "team" | "pillar" | "none",
) {
  const team = data.teams?.find((t) => t.id === position.teamId);
  const pillar = data.pillars.find((p) => p.id === position.pillarId);
  const department = data.departments?.find(
    (d) => d.id === position.departmentId,
  );
  const directDepartment =
    !!position.departmentId && !position.pillarId && !position.teamId;
  return {
    id:
      by === "none"
        ? "all"
        : directDepartment
          ? `department:${position.departmentId}`
          : `${by}:${(by === "team" ? position.teamId : position.pillarId) ?? "unassigned"}`,
    label: directDepartment
      ? (department?.name ?? "Unknown department")
      : by === "team"
        ? (team?.name ?? "No team")
        : (pillar?.name ?? "Enterprise leadership"),
    pillar:
      by === "team" && team
        ? (data.pillars.find((p) => p.id === team.pillarId)?.name ?? "")
        : "",
    context: directDepartment
      ? { departmentId: position.departmentId, pillarId: null, teamId: null }
      : by === "team"
        ? {
            teamId: team?.id ?? null,
            ...(team ? { pillarId: team.pillarId } : {}),
          }
        : { pillarId: position.pillarId },
  };
}

/** Currency totals are independent; no implicit exchange rate is assumed. */
export function organizationCosts(positions: PositionView[], asOf: string) {
  return [...new Set(positions.map((p) => p.currency))]
    .sort()
    .map((currency) => ({
      currency,
      costs: personnelCosts(
        positions.filter((p) => p.currency === currency),
        asOf,
      ),
    }));
}

export type OrganizationLevel = "department" | "pillar" | "team";

/** Department membership is direct; pillar and team positions inherit ancestry. */
export function placementError(
  data: {
    departments?: { id: string }[];
    pillars: { id: string }[];
    teams?: { id: string; pillarId: string }[];
  },
  p: Pick<PositionView, "departmentId" | "pillarId" | "teamId">,
): string | null {
  if (p.departmentId && (p.pillarId || p.teamId))
    return "A position must sit directly at a department, pillar or team, not multiple levels";
  if (p.departmentId && !data.departments?.some((d) => d.id === p.departmentId))
    return "Department not found";
  if (p.pillarId && !data.pillars.some((x) => x.id === p.pillarId))
    return "Pillar not found";
  if (p.teamId) {
    const team = data.teams?.find((t) => t.id === p.teamId);
    if (!team) return "Team not found";
    if (team.pillarId !== p.pillarId)
      return "The team must belong to the position's pillar";
  }
  return null;
}

export function leaderEligible(
  p: Pick<PositionView, "status" | "departmentId" | "pillarId" | "teamId">,
  level: OrganizationLevel,
  id: string,
): boolean {
  if (p.status === "eliminated") return false;
  if (level === "department")
    return p.departmentId === id && !p.pillarId && !p.teamId;
  if (level === "pillar") return p.pillarId === id && !p.departmentId;
  return p.teamId === id;
}

/** Keep saved leadership and named labor eligible for a position's new placement. */
export function positionMoveError(
  id: string,
  next: Pick<PositionView, "status" | "departmentId" | "pillarId" | "teamId">,
  hierarchy: {
    departments?: { id: string; leadPositionId?: string | null }[];
    pillars: { id: string; leadPositionId?: string | null }[];
    teams?: { id: string; leadPositionId?: string | null }[];
  },
  labor: (LaborScope & { positionId?: string | null; initiativeId: string })[],
): string | null {
  for (const [level, nodes] of [
    ["department", hierarchy.departments],
    ["pillar", hierarchy.pillars],
    ["team", hierarchy.teams],
  ] as const) {
    const assignment = nodes?.find(
      (n) => n.leadPositionId === id && !leaderEligible(next, level, n.id),
    );
    if (assignment)
      return `Reassign the ${level} leader for ${assignment.id} before moving or eliminating position ${id}.`;
  }
  const line = labor.find(
    (line) =>
      line.positionId === id &&
      (next.status === "eliminated" || !laborPositionMatches(line, next)),
  );
  if (line)
    return `Reassign the named labor for position ${id} on initiative ${line.initiativeId} before moving or eliminating it.`;
  return null;
}

/** Filter the source position set once; never add parent totals to child totals. */
export function organizationPositions(
  data: Pick<WorkforceData, "positions" | "pillars">,
  level: OrganizationLevel,
  id: string,
): PositionView[] {
  const pillarIds = new Set(
    data.pillars.filter((p) => p.departmentId === id).map((p) => p.id),
  );
  return data.positions.filter((p) =>
    level === "team"
      ? p.teamId === id
      : level === "pillar"
        ? p.pillarId === id
        : p.departmentId === id || (!!p.pillarId && pillarIds.has(p.pillarId)),
  );
}

export function positionDepartmentId(
  data: Pick<WorkforceData, "pillars">,
  p: Pick<PositionView, "departmentId" | "pillarId">,
): string | null {
  return (
    p.departmentId ??
    data.pillars.find((x) => x.id === p.pillarId)?.departmentId ??
    null
  );
}
