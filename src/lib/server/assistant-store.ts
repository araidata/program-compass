import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { ProposalBatch } from "@/lib/domain/assistant";
import { proposalIdentity } from "@/lib/domain/assistant-evaluation";
import { proposalBatchSchema } from "@/lib/domain/assistant-proposals";
import { db } from "./db";
import { HttpError } from "./errors";
import { referenceInput, validateCheckpoint } from "./assistant-review";

type Tx = Prisma.TransactionClient;
const chronological = [{ createdAt: "asc" }, { id: "asc" }] as const;
const leaseMillis = 10 * 60 * 1000;
const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/** SDK responses and Prisma rows are stored as plain JSON. Reject unbounded checkpoints. */
function json(input: unknown, limit = 2_000_000): Prisma.InputJsonValue {
  const value = JSON.stringify(input);
  if (!value || value === "null" || Buffer.byteLength(value) > limit)
    throw new HttpError(
      400,
      "Assistant data is empty or exceeds its storage limit.",
    );
  return JSON.parse(value);
}

export function listConversations() {
  return db().assistantConversation.findMany({
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    take: 200,
  });
}
export function createConversation(title?: string) {
  return db().assistantConversation.create({
    data: {
      title: z
        .string()
        .trim()
        .min(1)
        .max(200)
        .parse(title ?? "New conversation"),
    },
  });
}

export async function lockConversation(tx: Tx, id: string) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM "AssistantConversation" WHERE id = ${id} FOR UPDATE`;
  if (!rows.length) throw new HttpError(404, "Conversation not found.");
  return tx.assistantConversation.findUniqueOrThrow({ where: { id } });
}

export async function acceptanceEvidence(tx: Tx, id: string) {
  const events = await tx.changeEvent.findMany({
    where: {
      entityType: "AssistantConversation",
      entityId: id,
      action: "assistant.proposal.accepted",
    },
    select: { details: true },
  });
  const evidence = new Map<string, Prisma.JsonValue>();
  for (const event of events) {
    const details = event.details as Prisma.JsonObject | null;
    if (typeof details?.idempotencyKey === "string" && details.evaluation)
      evidence.set(details.idempotencyKey, details.evaluation);
  }
  return evidence;
}

export async function getConversation(id: string) {
  return db().$transaction(
    async (tx) => {
      const row = await tx.assistantConversation.findUnique({
        where: { id },
        include: {
          messages: { orderBy: [...chronological] },
          runs: {
            orderBy: [...chronological],
            omit: { leaseHash: true },
            include: { checkpoints: { orderBy: { sequence: "asc" } } },
          },
          proposals: { orderBy: { version: "desc" }, take: 1 },
          receipts: { orderBy: [...chronological] },
        },
      });
      if (!row) throw new HttpError(404, "Conversation not found.");
      const { proposals, runs, receipts, ...conversation } = row;
      const current = proposals[0];
      const references = await tx.assistantReference.findMany({
        omit: { sections: true },
        orderBy: [...chronological],
      });
      const evidence = receipts.length
        ? await acceptanceEvidence(tx, id)
        : new Map();
      const acceptedVersions = await tx.assistantProposal.findMany({
        where: {
          conversationId: id,
          version: { in: receipts.map((r) => r.version) },
        },
        select: { version: true, batch: true },
      });
      const acceptedOperations = new Map(
        acceptedVersions.map((v) => [
          v.version,
          proposalBatchSchema.parse(v.batch).operations.map((operation) => ({
            id: operation.id,
            kind: operation.kind,
            recordId: operation.recordId,
            values: {
              title: operation.values.title ?? operation.displayTitle,
              name: operation.values.name,
            },
          })),
        ]),
      );
      return {
        ...conversation,
        receipts: receipts.map((r) => ({
          ...r,
          operations: acceptedOperations.get(r.version) ?? [],
          evaluation: evidence.get(r.idempotencyKey) ?? null,
        })),
        runs: runs.map((run) => ({
          ...run,
          status:
            run.status === "running" &&
            run.leaseUntil &&
            run.leaseUntil.getTime() <= Date.now()
              ? "interrupted"
              : run.status,
        })),
        proposal: current ? proposalBatchSchema.parse(current.batch) : null,
        evaluation: current?.evaluation ?? null,
        originRunId: current?.originRunId ?? null,
        references,
      };
    },
    { isolationLevel: "RepeatableRead", timeout: 30000 },
  );
}

export async function saveProposalInTransaction(
  tx: Tx,
  id: string,
  expectedRevision: number,
  proposal: ProposalBatch,
  evaluation?: unknown,
  workspaceRevision?: string,
  generatingRunId?: string,
) {
  const conversation = await lockConversation(tx, id);
  if (
    conversation.revision !== expectedRevision ||
    proposal.version !== expectedRevision + 1
  )
    throw new HttpError(
      409,
      "Proposal version changed. Reload the reviewed draft.",
    );
  if ((evaluation != null) !== Boolean(workspaceRevision))
    throw new HttpError(
      400,
      "An evaluated draft needs its calculation input revision.",
    );
  const batch = proposalBatchSchema.parse(proposal);
  if (evaluation != null) {
    const result = z
      .object({
        version: z.literal(batch.version),
        inputIdentity: z.literal(workspaceRevision!),
        proposalIdentity: z.literal(proposalIdentity(batch)),
        calculatedAt: z.iso.datetime(),
        operationIds: z.array(z.string()),
      })
      .parse(evaluation);
    if (
      result.operationIds.some(
        (key) => !batch.operations.some((op) => op.id === key),
      )
    )
      throw new HttpError(
        409,
        "Evaluation contains an operation outside this draft.",
      );
  }
  const accepted = await tx.assistantReceipt.findMany({
    where: { conversationId: id },
    select: { operationIds: true },
  });
  const used = new Set(accepted.flatMap((receipt) => receipt.operationIds));
  if (batch.operations.some((op) => used.has(op.id)))
    throw new HttpError(
      409,
      "An operation ID in this draft has already been accepted.",
    );
  const previous =
    !generatingRunId && expectedRevision > 0
      ? await tx.assistantProposal.findUniqueOrThrow({
          where: {
            conversationId_version: {
              conversationId: id,
              version: expectedRevision,
            },
          },
          select: { originRunId: true },
        })
      : null;
  const originRunId = generatingRunId ?? previous?.originRunId ?? null;
  await tx.assistantProposal.create({
    data: {
      conversationId: id,
      version: batch.version,
      originRunId,
      batch: json(batch),
      evaluation: evaluation != null ? json(evaluation, 8_000_000) : undefined,
      workspaceRevision: workspaceRevision ?? null,
    },
  });
  await tx.assistantConversation.update({
    where: { id },
    data: { revision: batch.version },
  });
  return {
    revision: batch.version,
    proposal: batch,
    evaluation: evaluation ?? null,
  };
}
export function saveProposal(
  id: string,
  expectedRevision: number,
  proposal: ProposalBatch,
  evaluation?: unknown,
  workspaceRevision?: string,
  lease?: { id: string; leaseToken: string },
) {
  return db().$transaction(async (tx) => {
    if (lease) {
      const run = await leasedRun(tx, lease.id, lease.leaseToken);
      if (run.conversationId !== id)
        throw new HttpError(409, "The run belongs to another conversation.");
    }
    if (!lease) {
      await lockConversation(tx, id);
      if (
        await tx.assistantRun.count({
          where: {
            conversationId: id,
            status: "running",
            leaseUntil: { gt: new Date() },
          },
        })
      )
        throw new HttpError(
          409,
          "Wait for the current run to finish before editing its draft.",
        );
    }
    return saveProposalInTransaction(
      tx,
      id,
      expectedRevision,
      proposal,
      evaluation,
      workspaceRevision,
      lease?.id,
    );
  });
}

export async function beginRun(
  id: string,
  input: {
    model: string;
    message?: string;
    continueRun?: string;
    scope?: unknown;
  },
) {
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 9)`;
    await lockConversation(tx, id);
    const now = new Date();
    await tx.assistantRun.updateMany({
      where: {
        conversationId: id,
        status: "running",
        leaseUntil: { lte: now },
      },
      data: {
        status: "interrupted",
        leaseHash: null,
        leaseUntil: null,
        error: "Run lease expired.",
      },
    });
    if (
      await tx.assistantRun.count({
        where: { conversationId: id, status: "running" },
      })
    )
      throw new HttpError(409, "A run is already active in this conversation.");
    if (input.continueRun) {
      const latest = await tx.assistantRun.findFirst({
        where: { conversationId: id },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      if (
        !latest ||
        latest.id !== input.continueRun ||
        !["failed", "interrupted"].includes(latest.status)
      )
        throw new HttpError(
          409,
          "Choose the latest interrupted run to continue.",
        );
    }
    const leaseToken = randomUUID();
    const active = await tx.assistantRun.count({
      where: { status: "running", leaseUntil: { gt: now } },
    });
    if (active >= 2)
      throw new HttpError(
        429,
        "The workspace already has two concurrent assistant runs. Finish or stop one before starting another.",
      );
    const recent = await tx.assistantRun.count({
      where: { createdAt: { gte: new Date(now.getTime() - 10 * 60 * 1000) } },
    });
    if (recent >= 30)
      throw new HttpError(
        429,
        "The workspace assistant run-start limit was reached. Saved work is retained; retry after the ten-minute window.",
      );
    const run = await tx.assistantRun.create({
      data: {
        conversationId: id,
        model: input.model,
        status: "running",
        leaseHash: hash(leaseToken),
        leaseUntil: new Date(now.getTime() + leaseMillis),
        scope: input.scope != null ? json(input.scope) : undefined,
        continuedFrom: input.continueRun,
      },
    });
    if (input.message)
      await tx.assistantMessage.create({
        data: {
          conversationId: id,
          runId: run.id,
          role: "user",
          content: input.message,
        },
      });
    await tx.assistantConversation.update({
      where: { id },
      data: { updatedAt: now },
    });
    return { id: run.id, leaseToken };
  });
}

async function leasedRun(tx: Tx, id: string, token: string) {
  const owner = await tx.assistantRun.findUnique({
    where: { id },
    select: { conversationId: true },
  });
  if (!owner) throw new HttpError(404, "Run not found.");
  await lockConversation(tx, owner.conversationId);
  const run = await tx.assistantRun.findUnique({ where: { id } });
  if (
    !run ||
    run.status !== "running" ||
    run.leaseHash !== hash(token) ||
    !run.leaseUntil ||
    run.leaseUntil.getTime() <= Date.now()
  )
    throw new HttpError(
      409,
      "This run no longer holds the conversation lease.",
    );
  return run;
}

export function checkpointRun(
  id: string,
  token: string,
  input: { key: string; kind: string; payload: unknown },
) {
  return db().$transaction(async (tx) => {
    await leasedRun(tx, id, token);
    const prior = await tx.assistantCheckpoint.findUnique({
      where: { runId_key: { runId: id, key: input.key } },
    });
    if (prior) return prior;
    const payload = json(input.payload);
    validateCheckpoint(input.kind, payload);
    const sequence = await tx.assistantCheckpoint.count({
      where: { runId: id },
    });
    const checkpoint = await tx.assistantCheckpoint.create({
      data: {
        runId: id,
        key: input.key,
        kind: input.kind,
        payload,
        sequence,
      },
    });
    await tx.assistantRun.update({
      where: { id },
      data: { leaseUntil: new Date(Date.now() + leaseMillis) },
    });
    return checkpoint;
  });
}

export function finishRun(
  id: string,
  token: string,
  input: {
    status: "completed" | "interrupted" | "failed";
    message?: string;
    usage?: unknown;
    error?: string;
  },
) {
  return db().$transaction(async (tx) => {
    const { conversationId } = await leasedRun(tx, id, token);
    if (input.message)
      await tx.assistantMessage.create({
        data: {
          conversationId,
          runId: id,
          role: "assistant",
          content: input.message,
        },
      });
    await tx.assistantRun.update({
      where: { id },
      data: {
        status: input.status,
        usage: input.usage != null ? json(input.usage) : undefined,
        error: input.error ?? null,
        leaseHash: null,
        leaseUntil: null,
      },
    });
    return { id, status: input.status };
  });
}

export function listReferences() {
  return db().assistantReference.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
}
export function createReference(input: z.input<typeof referenceInput>) {
  const data = referenceInput.parse(input);
  return db().assistantReference.create({ data });
}
