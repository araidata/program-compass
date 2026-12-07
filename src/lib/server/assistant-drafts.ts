import { randomUUID } from "node:crypto";
import type {
  ProposalBatch,
  AssistantSnapshot,
  ProposalOperation,
} from "@/lib/domain/assistant";

function displayTitle(
  operation: ProposalOperation,
  snapshot?: AssistantSnapshot,
): string | undefined {
  if (!operation.recordId)
    return typeof operation.values.title === "string"
      ? operation.values.title
      : undefined;
  if (!snapshot) return undefined;
  const id = operation.recordId;
  const row =
    operation.kind === "capability"
      ? snapshot.capabilities.find((r) => r.id === id)
      : operation.kind === "objective"
        ? snapshot.context.objectives.find((r) => r.id === id)
        : operation.kind === "position"
          ? snapshot.workforce.positions.find((r) => r.id === id)
          : operation.kind === "bau"
            ? snapshot.workforce.bauWork?.find((r) => r.id === id)
            : operation.kind === "scenario" ||
                operation.kind === "scenarioDecisions"
              ? snapshot.finance.rows.find((r) => r.id === id)
              : operation.kind === "budgetLine"
                ? snapshot.finance.annualBudgets?.lines.find((r) => r.id === id)
                : snapshot.planning.rows.find((r) => r.id === id);
  if (!row) return undefined;
  const values = ("values" in row ? row.values : row) as Record<
    string,
    unknown
  >;
  const title = values.title ?? values.name;
  return typeof title === "string" ? title : undefined;
}

/** Native IDs are server allocated before calculation so scheduler ties cannot change at acceptance. */
export function allocateProposalIds(
  batch: ProposalBatch,
  previous: ProposalBatch | null,
  snapshot?: AssistantSnapshot,
): ProposalBatch {
  return {
    ...batch,
    operations: batch.operations.map((operation) => {
      const {
        createId: _supplied,
        displayTitle: _clientTitle,
        ...rest
      } = operation;
      const label =
        displayTitle(operation, snapshot) ??
        previous?.operations.find((o) => o.id === operation.id)?.displayTitle;
      const fields = { ...rest, ...(label ? { displayTitle: label } : {}) };
      if (operation.recordId !== null) return fields;
      const prior = previous?.operations.find(
        (op) =>
          op.id === operation.id &&
          op.kind === operation.kind &&
          op.recordId === null,
      );
      return { ...fields, createId: prior?.createId ?? randomUUID() };
    }),
  };
}
