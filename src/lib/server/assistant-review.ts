import { z } from "zod";
import { HttpError } from "./errors";

export const acceptanceInput = z
  .object({
    version: z.number().int().positive(),
    operationIds: z
      .array(z.string().min(1).max(120))
      .min(1)
      .max(500)
      .refine((ids) => new Set(ids).size === ids.length, "Duplicate selection"),
    idempotencyKey: z.string().trim().min(1).max(150),
  })
  .strict();
export type AcceptanceInput = z.infer<typeof acceptanceInput>;
export type AcceptanceReceipt = AcceptanceInput & {
  recordIds: Record<string, string>;
};

export function sameReviewedOperations(reviewed: string[], selected: string[]) {
  const ids = new Set(reviewed);
  return (
    reviewed.length === selected.length &&
    ids.size === selected.length &&
    new Set(selected).size === selected.length &&
    selected.every((id) => ids.has(id))
  );
}

export function checkReviewedSelection(
  reviewed: {
    version: number;
    workspaceRevision: string | null;
    evaluated: boolean;
  },
  currentRevision: string,
  input: AcceptanceInput,
  existing: AcceptanceReceipt | null,
) {
  if (existing) {
    const selected = new Set(input.operationIds);
    if (
      input.version !== existing.version ||
      selected.size !== existing.operationIds.length ||
      !existing.operationIds.every((id) => selected.has(id))
    )
      throw new HttpError(
        409,
        "This idempotency key belongs to a different selection.",
      );
    return existing;
  }
  if (input.version !== reviewed.version)
    throw new HttpError(
      409,
      "The reviewed proposal version changed. Reload before accepting.",
    );
  if (!reviewed.evaluated || reviewed.workspaceRevision !== currentRevision)
    throw new HttpError(
      409,
      "Planning inputs changed or the draft needs evaluation. Recalculate before accepting.",
    );
  return null;
}

export const referenceInput = z
  .object({
    title: z.string().trim().min(1).max(250),
    kind: z.enum(["note", "document"]),
    status: z.enum(["ready", "partial", "unreadable"]),
    sections: z
      .array(
        z
          .object({ label: z.string().max(500), text: z.string().max(240000) })
          .strict(),
      )
      .max(500),
    sourceName: z.string().max(250).nullish(),
    mediaType: z.string().max(150).nullish(),
  })
  .strict()
  .refine(
    (value) => value.sections.reduce((n, s) => n + s.text.length, 0) <= 1000000,
    "Reference text is too large",
  )
  .refine(
    (value) =>
      value.status === "unreadable" ||
      value.sections.some((s) => s.text.trim()),
    "Reference has no readable text",
  );

// Checkpoints become SDK history on continuation. Only the message shapes
// actually written by checkpointMessages can participate in that history.
const toolIdentity = {
  toolCallId: z.string().min(1),
  toolName: z.string().min(1),
};
const checkpointMessage = z.discriminatedUnion("role", [
  z
    .object({
      role: z.literal("assistant"),
      content: z.array(
        z.discriminatedUnion("type", [
          z.object({ type: z.literal("text"), text: z.string() }).strict(),
          z
            .object({
              type: z.literal("tool-call"),
              ...toolIdentity,
              input: z.json(),
            })
            .strict(),
        ]),
      ),
    })
    .strict(),
  z
    .object({
      role: z.literal("tool"),
      content: z.array(
        z
          .object({
            type: z.literal("tool-result"),
            ...toolIdentity,
            output: z
              .object({ type: z.literal("json"), value: z.json() })
              .strict(),
          })
          .strict(),
      ),
    })
    .strict(),
]);
export function validateCheckpoint(kind: string, payload: unknown) {
  if (kind === "model-step")
    z.object({
      messages: z.array(checkpointMessage),
      model: z.string().optional(),
      responseId: z.string().optional(),
      gatewayGenerationId: z.string().max(250).optional(),
      chargedCost: z
        .object({
          amount: z.number().finite().min(0),
          currency: z.literal("USD"),
        })
        .strict()
        .optional(),
      usage: z.record(z.string(), z.json()).optional(),
    })
      .strict()
      .parse(payload);
  else z.object({}).loose().parse(payload);
}
