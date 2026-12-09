import { z } from "zod";
import {
  orderProposalOperations,
  proposalBatchSchema,
  workPackageSchema,
} from "@/lib/domain/assistant-proposals";
import { proposalIdentity } from "@/lib/domain/assistant-evaluation";
import {
  acceptanceInput,
  sameReviewedOperations,
  referenceInput,
  validateCheckpoint,
} from "./assistant-review";
import {
  ExchangeError,
  canonical,
  type RelationalBundle,
} from "./exchange-core";

type ArchiveVersion = {
  batch: ReturnType<typeof proposalBatchSchema.parse>;
  evaluatedIds: string[] | null;
  originRunId: string | null;
};
const versionKey = (conversationId: unknown, version: unknown) =>
  JSON.stringify([conversationId, version]);
const receiptKey = (conversationId: unknown, idempotencyKey: unknown) =>
  JSON.stringify([conversationId, idempotencyKey]);
const nativeIds = z.record(z.string(), z.string().min(1));
const calculatedScenarios = z.array(z.object({ id: z.string() }));
const auditDetails = z.object({
  idempotencyKey: z.string(),
  version: z.number().int(),
  operationIds: z.array(z.string()),
  recordIds: nativeIds,
  originRunId: z.string().nullish(),
  model: z.string().nullish(),
  evaluation: z.object({
    version: z.number().int(),
    operationIds: z.array(z.string()).length(0),
    scenarios: calculatedScenarios,
    comparison: calculatedScenarios,
  }),
});

export function validateAssistantArchive(tables: RelationalBundle["tables"]) {
  const runs = new Map(tables.AssistantRun.map((row) => [row.id, row]));
  const versions = new Map<string, ArchiveVersion>();
  const latestVersions = new Map<unknown, number>();
  for (const row of tables.AssistantProposal) {
    const batch = proposalBatchSchema.parse(row.batch);
    if (batch.version !== row.version)
      throw new ExchangeError(400, "Stored proposal versions differ.");
    const originRunId = z.string().nullish().parse(row.originRunId) ?? null;
    if (
      originRunId !== null &&
      runs.get(originRunId)?.conversationId !== row.conversationId
    )
      throw new ExchangeError(
        400,
        "Proposal origin references a different conversation.",
      );
    const evaluation =
      row.evaluation === null
        ? null
        : z
            .object({
              version: z.literal(batch.version),
              calculatedAt: z.iso.datetime(),
              inputIdentity: z.string().min(1),
              proposalIdentity: z.literal(proposalIdentity(batch)),
              operationIds: z.array(z.string()),
              scenarios: calculatedScenarios,
              comparison: calculatedScenarios,
            })
            .parse(row.evaluation);
    if ((evaluation?.inputIdentity ?? null) !== row.workspaceRevision)
      throw new ExchangeError(
        400,
        "Stored evaluation does not match its calculation revision.",
      );
    versions.set(versionKey(row.conversationId, row.version), {
      batch,
      evaluatedIds: evaluation?.operationIds ?? null,
      originRunId,
    });
    latestVersions.set(
      row.conversationId,
      Math.max(batch.version, latestVersions.get(row.conversationId) ?? 0),
    );
  }
  for (const c of tables.AssistantConversation)
    if (c.revision !== (latestVersions.get(c.id) ?? 0))
      throw new ExchangeError(
        400,
        "Conversation proposal revision is missing.",
      );

  const events = new Map<string, z.infer<typeof auditDetails>>();
  for (const event of tables.ChangeEvent ?? []) {
    if (
      event.entityType !== "AssistantConversation" ||
      event.action !== "assistant.proposal.accepted"
    )
      continue;
    const details = auditDetails.parse(event.details);
    const key = receiptKey(event.entityId, details.idempotencyKey);
    if (events.has(key))
      throw new ExchangeError(
        400,
        "An acceptance receipt has multiple audit events.",
      );
    events.set(key, details);
  }
  const accepted = new Set<string>();
  for (const row of tables.AssistantReceipt) {
    const { version, operationIds, idempotencyKey } = acceptanceInput.parse({
      version: row.version,
      operationIds: row.operationIds,
      idempotencyKey: row.idempotencyKey,
    });
    const reviewed = versions.get(versionKey(row.conversationId, version));
    if (
      !reviewed?.evaluatedIds ||
      !sameReviewedOperations(reviewed.evaluatedIds, operationIds)
    )
      throw new ExchangeError(
        400,
        "Acceptance receipt does not match its exact reviewed calculation.",
      );
    const mapping = nativeIds.parse(row.recordIds);
    if (!sameReviewedOperations(Object.keys(mapping), operationIds))
      throw new ExchangeError(
        400,
        "Acceptance receipt does not match the native record mapping.",
      );
    const ordered = orderProposalOperations(reviewed.batch, operationIds);
    for (const op of ordered) {
      const expected = op.recordId?.startsWith("draft:")
        ? mapping[op.recordId.slice(6)]
        : (op.recordId ?? op.createId);
      if (expected && expected !== mapping[op.id])
        throw new ExchangeError(
          400,
          "Acceptance receipt replaces the reviewed native identity.",
        );
      const key = JSON.stringify([row.conversationId, op.id]);
      if (accepted.has(key))
        throw new ExchangeError(
          400,
          "An operation appears in two acceptance receipts.",
        );
      accepted.add(key);
    }
    const selected = new Set(operationIds);
    const remaining = reviewed.batch.operations
      .filter((op) => !selected.has(op.id))
      .map((op) => op.id);
    const next = versions.get(versionKey(row.conversationId, version + 1));
    if (
      !next ||
      next.evaluatedIds !== null ||
      next.originRunId !== reviewed.originRunId ||
      !sameReviewedOperations(
        next.batch.operations.map((op) => op.id),
        remaining,
      )
    )
      throw new ExchangeError(
        400,
        "Acceptance receipt lacks its subsequent residual proposal.",
      );
    const model = reviewed.originRunId
      ? runs.get(reviewed.originRunId)?.model
      : null;
    if (
      (row.originRunId ?? null) !== reviewed.originRunId ||
      (row.model ?? null) !== model
    )
      throw new ExchangeError(
        400,
        "Acceptance receipt references a different generating run.",
      );
    const key = receiptKey(row.conversationId, idempotencyKey);
    const event = events.get(key);
    if (
      !event ||
      event.version !== version ||
      event.evaluation.version !== version ||
      (event.originRunId ?? null) !== reviewed.originRunId ||
      (event.model ?? null) !== model ||
      !sameReviewedOperations(event.operationIds, operationIds) ||
      canonical(event.recordIds) !== canonical(mapping)
    )
      throw new ExchangeError(
        400,
        "The acceptance receipt and its native audit event differ.",
      );
    events.delete(key);
  }
  if (events.size)
    throw new ExchangeError(
      400,
      "An assistant acceptance audit event has no receipt.",
    );
  for (const row of tables.Initiative)
    if (row.estimationEvidence != null)
      z.object({
        basis: z.string().min(1),
        workBreakdown: z.array(workPackageSchema).min(1).max(250),
      })
        .strict()
        .parse(row.estimationEvidence);
  for (const row of tables.AssistantReference) {
    const { title, kind, status, sections, sourceName, mediaType } = row;
    referenceInput.parse({
      title,
      kind,
      status,
      sections,
      sourceName,
      mediaType,
    });
  }
  for (const row of runs.values()) {
    z.enum(["running", "interrupted", "failed", "completed"]).parse(row.status);
    if (
      row.continuedFrom !== null &&
      runs.get(row.continuedFrom)?.conversationId !== row.conversationId
    )
      throw new ExchangeError(
        400,
        "Run continuation references a different conversation.",
      );
    if (row.status === "running" && (!row.leaseUntil || !row.leaseHash))
      throw new ExchangeError(400, "Running assistant request has no lease.");
    if (row.usage !== null) z.record(z.string(), z.json()).parse(row.usage);
    if (row.scope !== null) z.json().parse(row.scope);
  }
  for (const row of tables.AssistantMessage) {
    z.enum(["user", "assistant"]).parse(row.role);
    if (
      row.runId !== null &&
      runs.get(row.runId)?.conversationId !== row.conversationId
    )
      throw new ExchangeError(
        400,
        "Message references a different conversation.",
      );
  }
  for (const row of tables.AssistantCheckpoint) {
    z.number().int().nonnegative().parse(row.sequence);
    validateCheckpoint(String(row.kind), row.payload);
    if (Buffer.byteLength(JSON.stringify(row.payload)) > 2_000_000)
      throw new ExchangeError(400, "Run checkpoint exceeds the storage limit.");
  }
}
