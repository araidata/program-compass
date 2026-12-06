import { statusLabel, type PositionStatus } from "./position-status";

export type PositionOption = {
  id: string;
  label: string;
  /** Team and status, shown muted beside the title in pickers. */
  hint: string;
  status?: PositionStatus | null;
  pillarId?: string | null;
  teamId?: string | null;
};

/**
 * Picker options for positions: the title people recognise, with team and
 * status as context. Grouped by team, eliminated positions last; record ids
 * are never shown.
 */
export function positionOptions(
  positions: {
    id: string;
    title: string;
    status?: PositionStatus | null;
    pillarId?: string | null;
    teamId?: string | null;
    teamName?: string | null;
  }[],
): PositionOption[] {
  const rank = (p: (typeof positions)[number]) =>
    p.status === "eliminated" ? 2 : p.teamName ? 0 : 1;
  return [...positions]
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.teamName ?? "").localeCompare(b.teamName ?? "") ||
        a.title.localeCompare(b.title),
    )
    .map((p) => ({
      id: p.id,
      status: p.status,
      label: p.title,
      hint: [p.teamName ?? "No team", p.status ? statusLabel(p.status) : null]
        .filter(Boolean)
        .join(" · "),
      pillarId: p.pillarId ?? null,
      teamId: p.teamId ?? null,
    }));
}
