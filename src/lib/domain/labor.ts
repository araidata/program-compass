export type LaborScope = { teamId?: string | null; pillarId?: string | null };

/** Computational key only; a pillar pool is never persisted as a team. */
export function laborResourceId(line: LaborScope): string | null {
  return line.teamId || (line.pillarId ? `pillar:${line.pillarId}` : null);
}

export function laborPositionMatches(
  line: LaborScope,
  position: LaborScope,
): boolean {
  return line.teamId
    ? position.teamId === line.teamId
    : !!line.pillarId &&
        !position.teamId &&
        position.pillarId === line.pillarId;
}

export function laborUnitLabel(
  line: LaborScope,
  teams: { id: string; label?: string; name?: string }[],
  pillars: { id: string; label?: string; name?: string }[] = [],
): string {
  const unit = line.pillarId
    ? pillars.find((p) => p.id === line.pillarId)
    : teams.find((t) => t.id === line.teamId);
  return (
    unit?.label ??
    unit?.name ??
    (line.pillarId ? "Unknown pillar" : "Unknown team")
  );
}
