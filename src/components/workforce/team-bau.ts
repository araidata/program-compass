import {
  TEAM_BAU_ALLOWANCE,
  operationalHoursInYear,
  teamBauAllowance,
  teamCapacity,
} from "@/lib/domain/team-capacity";
import type { WorkforceData } from "@/lib/domain/workforce";

async function send(url: string, method: string, body: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error?.message ?? "Could not save BAU");
  }
}

/**
 * Sets each team's total BAU to `share` of its capacity in `year` by writing one
 * team-level allowance record. Position and other team BAU stay as recorded.
 * Returns the teams skipped because they have no capacity or already exceed the share.
 */
export async function applyTeamBau(
  data: WorkforceData,
  teamIds: string[],
  share: number,
  year: number,
) {
  const skipped: string[] = [];
  for (const teamId of teamIds) {
    const team = data.teams?.find((t) => t.id === teamId);
    if (!team) continue;
    const cap = teamCapacity(
      team,
      {
        positions: data.positions,
        bauWork: data.bauWork ?? [],
        efforts: data.teamEfforts ?? [],
        defaultProductiveHours: data.defaultProductiveHours ?? null,
      },
      year,
    );
    const existing = (data.bauWork ?? []).find(
      (b) =>
        b.teamId === teamId && !b.positionId && b.title === TEAM_BAU_ALLOWANCE,
    );
    const current =
      existing?.active === false
        ? 0
        : existing
          ? operationalHoursInYear(existing, year)
          : 0;
    const hours = teamBauAllowance(cap, current, share);
    if (cap.capacityHours <= 0 || (hours === 0 && share > 0)) {
      skipped.push(team.name);
      if (cap.capacityHours <= 0) continue;
    }
    if (hours === 0) {
      if (existing)
        await send(`/api/workforce/${existing.id}`, "DELETE", {
          kind: "bau",
          revision: existing.revision,
        });
      continue;
    }
    const values = {
      positionId: null,
      teamId,
      title: TEAM_BAU_ALLOWANCE,
      hoursPerYear: hours,
      startDate: null,
      endDate: null,
      notes: `Set to ${Math.round(share * 100)}% of team capacity from Workforce.`,
      active: true,
    };
    if (existing)
      await send(`/api/workforce/${existing.id}`, "PATCH", {
        kind: "bau",
        values,
        revision: existing.revision,
      });
    else await send("/api/workforce", "POST", { kind: "bau", values });
  }
  return skipped;
}
