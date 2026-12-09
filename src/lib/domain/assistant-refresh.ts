import type { AssistantSnapshot, ProposalBatch } from "./assistant";
import { defaultPlanningBoundary } from "./planning-boundary";
import { readScenarioAssumptions } from "./scenario-assumptions";

/** Explicitly rebase only unsaved draft scenarios; source records and prior versions survive. */
export function refreshDraftPlanning(
  snapshot: AssistantSnapshot,
  batch: ProposalBatch,
  options: { horizonYears: number; scenarioOperationIds?: string[] },
): ProposalBatch {
  if (
    !Number.isInteger(options.horizonYears) ||
    options.horizonYears < 1 ||
    options.horizonYears > 5
  )
    throw new Error("Choose a planning horizon between one and five years");
  const method = snapshot.finance.methods[0];
  if (!method)
    throw new Error("Configure a planning method before refreshing drafts");
  const candidates = batch.operations.filter(
    (o) => o.kind === "scenario" && o.recordId === null,
  );
  const selected = options.scenarioOperationIds ?? candidates.map((o) => o.id);
  if (
    !selected.length ||
    new Set(selected).size !== selected.length ||
    selected.some((id) => !candidates.some((o) => o.id === id))
  )
    throw new Error(
      "Select unsaved draft scenarios to refresh; saved scenarios require a separate reviewed edit",
    );
  const targets = new Set(
    candidates
      .filter((o) => selected.includes(o.id))
      .flatMap((o) => [`draft:${o.id}`, ...(o.createId ? [o.createId] : [])]),
  );
  const boundary = defaultPlanningBoundary(snapshot.workforce);
  return {
    ...batch,
    version: batch.version + 1,
    operations: batch.operations.map((o) => {
      const scenario = o.kind === "scenario" && selected.includes(o.id);
      const decisions =
        o.kind === "scenarioDecisions" &&
        !!o.recordId &&
        targets.has(o.recordId);
      if (!scenario && !decisions) return o;
      // Keep every recorded decision and narrative. Calculation settings alone change.
      // A decisions operation is a patch over its parent, not a new assumption
      // set. Do not inject legacy defaults that could overwrite parent values.
      const assumptions = decisions
        ? JSON.parse(String(o.values.assumptions ?? "{}"))
        : readScenarioAssumptions(o.values.assumptions as string | undefined);
      return {
        ...o,
        values: {
          ...o.values,
          ...(scenario
            ? {
                methodVersionId: method.id,
                fiscalStartMonth: method.values.fiscalStartMonth,
                currency: method.values.currency,
              }
            : {}),
          assumptions: JSON.stringify({
            ...assumptions,
            horizonYears: options.horizonYears,
            planningBoundary: boundary,
          }),
        },
      };
    }),
  };
}
