import type { FinanceData, FinanceRow } from "./finance";
import {
  readScenarioAssumptions,
  type ScenarioAssumptions,
} from "./scenario-assumptions";
import type { PositionView, WorkforceData } from "./workforce";

const PREFIX = "added-person:";

/**
 * People a scenario adds to an existing title. Each becomes a calculation-only
 * copy of that position, hired on the scenario date; Workforce is never changed.
 * The returned scenario no longer carries the additions, so applying this twice
 * counts them once.
 */
export function withAddedPeople(
  data: FinanceData,
  workforce: WorkforceData,
  row: FinanceRow,
): { data: FinanceData; workforce: WorkforceData; row: FinanceRow } {
  const assumptions = readScenarioAssumptions(row.values.assumptions);
  if (!assumptions.addedPeople?.length) return { data, workforce, row };
  const positions: PositionView[] = [];
  const items: FinanceRow[] = [];
  const shared = new Map(
    (assumptions.planningBoundary?.sharedPositions ?? []).map((p) => [
      p.positionId,
      p.allocation,
    ]),
  );
  for (const add of assumptions.addedPeople) {
    const source = workforce.positions.find((p) => p.id === add.positionId);
    if (!source) continue;
    for (let n = 1; n <= add.count; n++) {
      const id = `${PREFIX}${add.id}:${n}`;
      positions.push({
        ...source,
        id,
        status: "proposed",
        effectiveDate: null,
        anticipatedFillDate: null,
        startYear: null,
      });
      // A copy of a shared position is shared to the same extent.
      if (shared.has(source.id)) shared.set(id, shared.get(source.id)!);
      items.push({
        id,
        kind: "item",
        revision: "",
        values: {
          title: source.title,
          scenarioId: row.id,
          initiativeId: null,
          technologyId: null,
          positionId: id,
          included: true,
          startDate: add.startDate,
          endDate: null,
          source: "Added in this scenario",
          deferral: "",
        },
      });
    }
  }
  const applied: ScenarioAssumptions = {
    ...assumptions,
    addedPeople: undefined,
    ...(assumptions.planningBoundary?.sharedPositions
      ? {
          planningBoundary: {
            ...assumptions.planningBoundary,
            sharedPositions: [...shared].map(([positionId, allocation]) => ({
              positionId,
              allocation,
            })),
          },
        }
      : {}),
  };
  return {
    data: { ...data, rows: [...data.rows, ...items] },
    workforce: {
      ...workforce,
      positions: [...workforce.positions, ...positions],
    },
    row: {
      ...row,
      values: { ...row.values, assumptions: JSON.stringify(applied) },
    },
  };
}
