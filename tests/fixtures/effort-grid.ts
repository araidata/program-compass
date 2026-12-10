import {
  planningSchemas,
  type PlanningData,
} from "../../src/lib/domain/planning";
import { newPlanningValues } from "../../src/lib/domain/planning-defaults";
import { defaultMethodValues } from "../../src/lib/domain/methods";

export function effortGridFixture(): PlanningData {
  const row = (id: string, title: string, values: Record<string, unknown>) => ({
    id,
    revision: "r1",
    kind: "initiative" as const,
    values: planningSchemas.initiative.parse({
      ...newPlanningValues("initiative", defaultMethodValues, "2027-01-01"),
      title,
      ...values,
    }),
  });
  return {
    rows: [
      {
        ...row("detailed", "Alpha detailed", {
          teamId: "team-a",
          objectiveIds: ["objective-a"],
          effortHours: 999,
          recurringHoursPerMonth: 999,
        }),
        teamEfforts: [
          {
            teamId: "team-a",
            positionId: null,
            role: "Responsible",
            hours: 120,
            recurringHoursPerMonth: 4,
            startDate: null,
            endDate: null,
            notes: "preserve",
          },
          {
            teamId: "team-b",
            positionId: null,
            role: "Supporting",
            hours: 80,
            recurringHoursPerMonth: 6,
            startDate: null,
            endDate: null,
            notes: "preserve",
          },
        ],
      },
      row("summary", "Beta summary", {
        teamId: "team-b",
        objectiveIds: ["objective-b"],
        effortHours: 40,
        recurringHoursPerMonth: 2,
      }),
    ],
    options: {
      teams: [
        { id: "team-a", label: "Team A", active: true },
        { id: "team-b", label: "Team B", active: true },
      ],
      pillars: [],
      objectives: [
        { id: "objective-a", label: "Objective A" },
        { id: "objective-b", label: "Objective B" },
      ],
    },
  } as unknown as PlanningData;
}
