import type { ModelMessage } from "ai";
import type { ProposalBatch } from "./assistant";

/** Evidence of real timing/priority edits, excluding versions, labels and reserved IDs. */
export function evaluatedDecisions(batch: ProposalBatch) {
  const aliases = new Map(
    batch.operations
      .filter((o) => o.createId)
      .map((o) => [o.createId!, "draft:" + o.id]),
  );
  const ref = (id: unknown) => aliases.get(String(id)) ?? String(id);
  const decisions: Record<string, string> = {};
  for (const op of batch.operations) {
    const v = op.values;
    if (op.kind === "initiative")
      decisions[op.id] = JSON.stringify([
        v.priority ?? null,
        v.startDate ?? null,
        v.endDate ?? null,
        v.targetPeriod ?? null,
      ]);
    if (op.kind === "scenario")
      decisions[op.id] = JSON.stringify([v.startYear ?? null]);
    if (op.kind === "scenarioDecisions") {
      let assumptions: Record<string, unknown> = {};
      try {
        assumptions = JSON.parse(String(v.assumptions ?? "{}"));
      } catch {}
      const priorities =
        (
          assumptions.scheduling as
            | {
                improvements?: Record<
                  string,
                  { priority?: number | null; deferred?: boolean }
                >;
              }
            | undefined
        )?.improvements ?? {};
      const normalized = new Map(
        Object.entries(priorities).map(([id, value]) => [ref(id), value]),
      );
      for (const item of (Array.isArray(v.items) ? v.items : []) as Record<
        string,
        unknown
      >[]) {
        const key = ref(
          item.initiativeId ?? item.positionId ?? item.technologyId,
        );
        const p = normalized.get(key);
        decisions[op.id + ":" + key] = JSON.stringify([
          item.startDate ?? null,
          item.endDate ?? null,
          p?.priority ?? null,
          p?.deferred ?? false,
        ]);
      }
    }
  }
  return decisions;
}
export function hasRefinedDecisions(states: Record<string, string>[]) {
  return states.some(
    (state, index) =>
      index > 0 &&
      Object.entries(state).some(
        ([key, value]) =>
          Object.hasOwn(states[index - 1], key) &&
          states[index - 1][key] !== value,
      ),
  );
}

export function initiatingRequest(
  runs: { id: string; continuedFrom: string | null; scope: unknown }[],
  messages: { runId: string | null; role: string; content: string }[],
  runId: string,
) {
  let run = runs.find((r) => r.id === runId);
  const seen = new Set<string>();
  while (run?.continuedFrom && !seen.has(run.id)) {
    seen.add(run.id);
    const parent = runs.find((r) => r.id === run!.continuedFrom);
    if (!parent) break;
    run = parent;
  }
  return {
    message:
      messages.find((m) => m.runId === run?.id && m.role === "user")?.content ??
      null,
    scope: run?.scope ?? null,
  };
}

type CompletedStep = {
  text: string;
  toolCalls: { toolCallId: string; toolName: string; input: unknown }[];
  toolResults: { toolCallId: string; toolName: string; output: unknown }[];
  [key: string]: unknown;
};
/** Explicit allowlist excludes private reasoning and provider credentials from durable context. */
export function checkpointMessages(step: CompletedStep): ModelMessage[] {
  const completed = step.toolCalls.filter((call) =>
    step.toolResults.some((result) => result.toolCallId === call.toolCallId),
  );
  const assistant: ModelMessage = {
    role: "assistant",
    content: [
      ...(step.text ? [{ type: "text" as const, text: step.text }] : []),
      ...completed.map((call) => ({
        type: "tool-call" as const,
        toolCallId: call.toolCallId,
        toolName: call.toolName,
        input: call.input,
      })),
    ],
  };
  const messages: ModelMessage[] = [];
  if (assistant.content.length) messages.push(assistant);
  if (completed.length)
    messages.push({
      role: "tool",
      content: step.toolResults
        .filter((result) =>
          completed.some((call) => call.toolCallId === result.toolCallId),
        )
        .map((result) => ({
          type: "tool-result" as const,
          toolCallId: result.toolCallId,
          toolName: result.toolName,
          output: {
            type: "json" as const,
            value: JSON.parse(JSON.stringify(result.output ?? null)),
          },
        })),
    });
  return messages;
}
export function boundedHistory(
  groups: ModelMessage[][],
  maxCharacters = 300000,
) {
  let size = 0;
  const included: ModelMessage[][] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const length = JSON.stringify(groups[i]).length;
    if (size + length > maxCharacters) break;
    included.unshift(groups[i]);
    size += length;
  }
  return {
    messages: included.flat(),
    omittedGroups: groups.length - included.length,
  };
}
