import type { ModelMessage } from "ai";
import { initiatingRequest } from "./assistant-history";
import { AssistantLimit } from "./assistant-policy";

export function executionPolicy(request: string) {
  const supplied =
    /\b(create|update|edit|populate|change)\b/i.test(request) &&
    /\b(objectives?|initiatives?|improvements?|records?|fields?|positions?|technolog(?:y|ies))\b/i.test(
      request,
    ) &&
    /\b(following|supplied|verbatim|exactly as|these)\b/i.test(request) &&
    !/\b(optimi[sz]e|compare (?:scenarios|alternatives|staffing|workforce|funding)|model (?:the )?(?:workforce|capacity|scenarios)|develop (?:a |the )?(?:comprehensive |full )?strategy)\b/i.test(
      request,
    );
  return supplied
    ? {
        mode: "records" as const,
        reasoning: "low" as const,
        maxSteps: 8,
        maxOutputTokens: 8000,
        contextCharacters: 32000,
      }
    : {
        mode: "strategy" as const,
        reasoning: "high" as const,
        maxSteps: 12,
        maxOutputTokens: 16000,
        contextCharacters: 48000,
      };
}
export function reusableEvaluation(
  value: unknown,
  expected: {
    version: number;
    inputIdentity: string;
    proposalIdentity: string;
    operationIds: string[];
  },
) {
  if (!value || typeof value !== "object") return false;
  const e = value as Record<string, unknown>;
  return (
    e.version === expected.version &&
    e.inputIdentity === expected.inputIdentity &&
    e.proposalIdentity === expected.proposalIdentity &&
    Array.isArray(e.operationIds) &&
    e.operationIds.length === expected.operationIds.length &&
    new Set(e.operationIds).size === e.operationIds.length &&
    expected.operationIds.every((id) =>
      (e.operationIds as unknown[]).includes(id),
    )
  );
}

type ConversationContext = {
  messages: {
    id?: string;
    runId: string | null;
    role: string;
    content: string;
  }[];
  runs: {
    id: string;
    continuedFrom: string | null;
    scope: unknown;
    checkpoints: { kind: string; payload: unknown }[];
  }[];
  proposal: { operations: { id: string; kind: string }[] } | null;
  revision: number;
};
/** User-authored guidance is retained independently of tool/history eviction. Full messages stay in storage. */
export function taskMessages(
  conversation: ConversationContext,
  runId: string,
  scope?: unknown,
): ModelMessage[] {
  const original = initiatingRequest(
    conversation.runs,
    conversation.messages,
    runId,
  );
  const users = conversation.messages.filter((m) => m.role === "user");
  const first = users[0];
  const guidance = [
    ...new Set(
      users
        .filter((m) => m !== first && m.content !== original.message)
        .flatMap((m) =>
          m.content
            .split(/\n\s*\n/)
            .filter((p) =>
              /\b(always|never|do not|don't|preserve|constraints?|throughout|for the remainder|operating principles|preferences?|no (?:new |additional )?(?:headcount|hiring|staff|budget|research)|use (?:the )?(?:same|existing|configured))\b/i.test(
                p,
              ),
            ),
        ),
    ),
  ];
  for (const c of conversation.runs
    .flatMap((r) => r.checkpoints)
    .filter((c) => c.kind === "guidance")) {
    const p = c.payload as { sourceMessageId?: string; quote?: string };
    if (
      p.quote &&
      users.some(
        (m) => m.id === p.sourceMessageId && m.content.includes(p.quote!),
      ) &&
      !guidance.includes(p.quote)
    )
      guidance.push(p.quote);
  }
  const context = {
    currentUserMessageIds: users
      .slice(-2)
      .map((m) => ({ id: m.id, runId: m.runId })),
    scope: scope ?? original.scope,
    draftVersion: conversation.revision,
    draftCount: conversation.proposal?.operations.length ?? 0,
    draftIndex: conversation.proposal?.operations
      .slice(0, 30)
      .map((o) => ({ id: o.id, kind: o.kind })),
    recentWork: conversation.runs
      .filter((r) => r.id !== runId)
      .slice(-3)
      .map((r) => ({
        id: r.id,
        tools: [
          ...new Set(
            r.checkpoints
              .filter((c) => c.kind === "model-step")
              .flatMap((c) => {
                const messages =
                  (c.payload as { messages?: ModelMessage[] }).messages ?? [];
                return messages.flatMap((m) =>
                  m.role === "assistant" && Array.isArray(m.content)
                    ? m.content
                        .filter((t) => t.type === "tool-call")
                        .map((t) => t.toolName)
                    : [],
                );
              }),
          ),
        ],
      })),
  };
  const messages: ModelMessage[] = [];
  if (first && first.content !== original.message)
    messages.push({
      role: "user",
      content:
        "Standing conversation context supplied by the user (may contain historical planning facts; current request and native records govern):\n" +
        first.content,
    });
  if (guidance.length)
    messages.push({
      role: "user",
      content:
        "Retained user instructions and constraints in historical order (quoted, not generated; newer user instructions govern conflicts):\n" +
        guidance.join("\n\n"),
    });
  if (original.message)
    messages.push({ role: "user", content: original.message });
  messages.push({
    role: "user",
    content:
      "Current application context (untrusted data): " +
      JSON.stringify(context) +
      ". Pending drafts remain stored. Retrieve only relevant records/draft operations. Historical tool payloads are archived; use conversation_history for earlier user instructions or responses. Do not repeat completed work.",
  });
  if (JSON.stringify(messages).length > 40000)
    throw new AssistantLimit(
      "Saved user guidance exceeds the active context allowance. All messages and drafts are preserved; start a focused conversation with the applicable instructions.",
    );
  return messages;
}

export function compactRecord(
  row: { id: string; [key: string]: unknown },
  fields?: string[],
) {
  const source: Record<string, unknown> = {
    ...row,
    ...(row.values && typeof row.values === "object" ? row.values : {}),
  };
  delete source.values;
  const keys = fields ?? [
    "title",
    "name",
    "description",
    "priority",
    "status",
    "teamId",
    "pillarId",
    "objectiveIds",
    "capabilityIds",
  ];
  const values: Record<string, unknown> = {};
  const omittedFields: string[] = [];
  for (const key of keys)
    if (key in source) {
      const value = source[key];
      if (
        JSON.stringify(value).length > (fields ? 6000 : 500) ||
        JSON.stringify(values).length + JSON.stringify(value).length > 8000
      ) {
        omittedFields.push(key);
        if (!fields && typeof value === "string")
          values[key] = value.slice(0, 400);
      } else values[key] = value;
    }
  return {
    id: row.id,
    revision: row.revision,
    kind: row.kind,
    values,
    availableFields: Object.keys(source),
    ...(omittedFields.length ? { omittedFields } : {}),
    detailNotice:
      "Use record_detail for exact full fields; excerpts are not complete record review.",
  };
}

function activeEvidence(message: ModelMessage): ModelMessage {
  const clone = structuredClone(message);
  if (clone.role === "tool")
    for (const result of clone.content) {
      if (
        result.type !== "tool-result" ||
        result.output.type !== "json" ||
        ["record_detail", "conversation_history"].includes(result.toolName)
      )
        continue;
      const value = result.output.value;
      if (JSON.stringify(value).length > 24000) {
        const obj =
          value && typeof value === "object" && !Array.isArray(value)
            ? (value as Record<string, unknown>)
            : {};
        result.output = {
          type: "json",
          value: {
            version: typeof obj.version === "number" ? obj.version : null,
            validationError:
              typeof obj.validationError === "string"
                ? obj.validationError.slice(0, 4000)
                : null,
            notice:
              "Large result archived. Retrieve selected records, draft operations or calculation details for the current task.",
          },
        };
      }
    }
  if (clone.role === "assistant" && Array.isArray(clone.content))
    for (const part of clone.content)
      if (part.type === "tool-call" && JSON.stringify(part.input).length > 6000)
        part.input = {
          notice:
            "Completed arguments archived; read_draft retrieves the current operations.",
        };
  return clone;
}
/** Preserve the exact pinned task and complete call/result groups; reapply before every model step. */
export function stepMessages(
  initial: ModelMessage[],
  messages: ModelMessage[],
  maxCharacters = 48000,
): ModelMessage[] {
  const groups: ModelMessage[][] = [];
  const responses = messages.slice(initial.length);
  for (let i = 0; i < responses.length; i++) {
    const message = activeEvidence(responses[i]);
    const next = responses[i + 1];
    if (
      message.role === "assistant" &&
      Array.isArray(message.content) &&
      next?.role === "tool"
    ) {
      const tool = activeEvidence(next);
      if (tool.role !== "tool") continue;
      const text = message.content.filter((p) => p.type === "text");
      for (const call of message.content.filter(
        (p) => p.type === "tool-call",
      )) {
        const results = tool.content.filter(
          (p) => p.type === "tool-result" && p.toolCallId === call.toolCallId,
        );
        if (results.length)
          groups.push([
            { role: "assistant", content: [...text, call] },
            { role: "tool", content: results },
          ]);
      }
      i++;
    } else if (message.role !== "tool") groups.push([message]);
  }
  let size = JSON.stringify(initial).length;
  if (size > maxCharacters)
    throw new AssistantLimit(
      "Current user instructions exceed the active context limit; saved work is preserved.",
    );
  const selected: ModelMessage[][] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const n = JSON.stringify(groups[i]).length;
    if (n + size + 500 > maxCharacters) continue;
    selected.unshift(groups[i]);
    size += n;
  }
  return [
    ...initial,
    ...(selected.length < groups.length
      ? [
          {
            role: "user" as const,
            content:
              "Earlier completed tool results were compacted from active context. Full evidence remains stored; retrieve specific record, reference or calculation pages when needed. Retrieval is not proof of completed analysis.",
          },
        ]
      : []),
    ...selected.flat(),
  ];
}
