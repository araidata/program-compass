import { headcount, personnelCosts } from "./position-status";
import {
  organizationPositions,
  organizationCosts,
} from "./workforce-hierarchy";
import { teamCapacity } from "./team-capacity";
import type { WorkforceData, PositionView } from "./workforce";
export const workforceSetKey = (positions: Pick<PositionView, "id">[]) =>
  JSON.stringify(positions.map((p) => p.id).sort());
export function workforceMetrics(
  positions: PositionView[],
  data: WorkforceData,
  asOf: string,
) {
  return {
    counts: headcount(positions, asOf),
    costs: personnelCosts(positions, asOf),
    costGroups: organizationCosts(positions, asOf),
    capacity: teamCapacity(
      { id: "recorded" },
      {
        positions: positions.map((p) => ({ ...p, teamId: "recorded" })),
        bauWork: data.bauWork ?? [],
        efforts: [],
        defaultProductiveHours: data.defaultProductiveHours ?? null,
      },
      Number(asOf.slice(0, 4)),
    ),
  };
}
export function captureWorkforceResults(data: WorkforceData, asOf: string) {
  const sets = [
    data.positions,
    [],
    ...data.pillars.map((p) => organizationPositions(data, "pillar", p.id)),
    ...(data.departments ?? []).flatMap((d) => {
      const all = organizationPositions(data, "department", d.id);
      return [
        all,
        ...data.pillars.map((p) =>
          all.filter((position) => position.pillarId === p.id),
        ),
      ];
    }),
    ...(data.teams ?? []).map((t) => organizationPositions(data, "team", t.id)),
  ];
  const year = Number(asOf.slice(0, 4));
  return {
    asOf,
    sets: Object.fromEntries(
      sets.map((positions) => [
        workforceSetKey(positions),
        workforceMetrics(positions, data, asOf),
      ]),
    ),
    teams: Object.fromEntries(
      Array.from({ length: 5 }, (_, i) => [
        year + i,
        Object.fromEntries(
          (data.teams ?? []).map((t) => [
            t.id,
            teamCapacity(
              t,
              {
                positions: data.positions,
                bauWork: data.bauWork ?? [],
                efforts: data.teamEfforts ?? [],
                defaultProductiveHours: data.defaultProductiveHours ?? null,
              },
              year + i,
            ),
          ]),
        ),
      ]),
    ),
  };
}
