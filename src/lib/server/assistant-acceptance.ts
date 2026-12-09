import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type {
  AssistantSnapshot,
  ProposalOperation,
} from "@/lib/domain/assistant";
import {
  evaluateProposal,
  prepareProposal,
  snapshotIdentity,
} from "@/lib/domain/assistant-evaluation";
import {
  laborBasis,
  proposalBatchSchema,
  resolveProposalReferences,
} from "@/lib/domain/assistant-proposals";
import { contextInput } from "@/lib/domain/context";
import { financeSchemas } from "@/lib/domain/finance";
import { workforceInput } from "@/lib/domain/workforce";
import { capabilityUpdateSchema } from "@/lib/validation";
import { db } from "./db";
import { HttpError } from "./errors";
import {
  acceptanceInput,
  checkReviewedSelection,
  sameReviewedOperations,
  type AcceptanceInput,
} from "./assistant-review";
import {
  acceptanceEvidence,
  lockConversation,
  saveProposalInTransaction,
} from "./assistant-store";
import { loadPlanning, savePlanningInTransaction } from "./planning";
import { listCapabilities, updateCapability } from "./capabilities";
import { loadContext, saveContext } from "./context";
import { loadFinance, saveFinance, saveScenarioDecisions } from "./finance";
import { loadWorkforce, saveWorkforce } from "./workforce";
import { saveBudgetLine } from "./budgets";

type Tx = Prisma.TransactionClient;

async function snapshot(tx: Tx): Promise<AssistantSnapshot> {
  const [planning, context, workforce, finance, capabilities] =
    await Promise.all([
      loadPlanning(tx),
      loadContext(tx),
      loadWorkforce(tx),
      loadFinance(tx),
      listCapabilities(tx),
    ]);
  if (!workforce || !context)
    throw new HttpError(
      409,
      "Planning data is unavailable. Verify the workspace schema.",
    );
  return { planning, context, workforce, finance, capabilities };
}
export function loadAssistantSnapshot(tx?: Tx) {
  return tx
    ? snapshot(tx)
    : db().$transaction(snapshot, {
        isolationLevel: "RepeatableRead",
        timeout: 60_000,
        maxWait: 10_000,
      });
}

async function applyOperation(
  tx: Tx,
  actor: string | null,
  op: ProposalOperation,
) {
  const { kind, values, recordId, revision } = op;
  if (!recordId && !z.uuid().safeParse(op.createId).success)
    throw new HttpError(
      409,
      "The reviewed draft lacks a reserved native identity. Recalculate before accepting.",
    );
  switch (kind) {
    case "issue":
    case "initiative":
    case "technology": {
      const saved = await savePlanningInTransaction(
        tx,
        actor,
        kind,
        recordId,
        values,
        revision,
        op.teamEfforts,
        { createId: op.createId },
      );
      if (op.workBreakdown) {
        await tx.initiative.update({
          where: { id: saved.id },
          data: {
            estimationEvidence: {
              basis: laborBasis(values, op.teamEfforts),
              workBreakdown: op.workBreakdown,
            },
          },
        });
      }
      return saved.id;
    }
    case "objective":
      return (
        await saveContext(
          actor,
          recordId,
          contextInput.parse({ kind, values, revision }),
          tx,
          op.createId,
        )
      ).id;
    case "bau":
    case "position":
      return (
        await saveWorkforce(
          actor,
          recordId,
          workforceInput.parse({ kind, values, revision }),
          tx,
          op.createId,
        )
      ).id;
    case "capability":
      if (!recordId || !revision)
        throw new HttpError(
          400,
          "Choose an existing assessment and its revision.",
        );
      return (
        await updateCapability(
          actor,
          recordId,
          capabilityUpdateSchema.parse({ ...values, revision }),
          tx,
        )
      ).id;
    case "scenario":
      return (
        await saveFinance(
          actor,
          kind,
          recordId,
          values,
          revision,
          tx,
          op.createId,
        )
      ).id;
    case "scenarioDecisions": {
      if (!recordId)
        throw new HttpError(
          400,
          "Choose a scenario for its planning decisions.",
        );
      const scenario = await tx.planningScenario.findUniqueOrThrow({
        where: { id: recordId },
      });
      const decisions = z
        .object({
          assumptions: z.string().optional(),
          items: z.array(financeSchemas.item).default([]),
          budgets: z.array(financeSchemas.budget).default([]),
        })
        .strict()
        .parse(values);
      return (
        await saveScenarioDecisions(
          actor,
          recordId,
          { ...decisions, revision: scenario.updatedAt.toISOString() },
          tx,
        )
      ).id;
    }
    case "budgetLine":
      return saveBudgetLine(
        actor,
        { ...values, id: recordId ?? undefined, revision },
        tx,
        op.createId,
      );
  }
}

// These native targets can gain a revision when another selected operation
// saves the opposite end of a relationship or saves the scenario's decisions.
function linkedRevision(source: AssistantSnapshot, op: ProposalOperation) {
  if (op.kind === "initiative")
    return source.planning.rows.find(
      (r) => r.kind === "initiative" && r.id === op.recordId,
    )?.revision;
  if (op.kind === "objective")
    return source.context.objectives.find((r) => r.id === op.recordId)
      ?.revision;
  if (op.kind === "scenario" || op.kind === "scenarioDecisions")
    return source.finance.rows.find(
      (r) => r.kind === "scenario" && r.id === op.recordId,
    )?.revision;
}

export async function acceptProposal(
  id: string,
  request: AcceptanceInput,
  actor: string | null,
) {
  const input = acceptanceInput.parse(request);
  return db().$transaction(
    async (tx) => {
      // All native domains share this lock order with relational restore.
      // Read committed obtains the fresh source snapshot *after* waiting for native writers.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(87341602)`;
      for (let group = 1; group <= 7; group++)
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245,${group}::int)`;
      const conversation = await lockConversation(tx, id);
      const prior = await tx.assistantReceipt.findUnique({
        where: {
          conversationId_idempotencyKey: {
            conversationId: id,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      const receipt = prior
        ? {
            version: prior.version,
            originRunId: prior.originRunId,
            model: prior.model,
            idempotencyKey: prior.idempotencyKey,
            operationIds: prior.operationIds,
            recordIds: z.record(z.string(), z.string()).parse(prior.recordIds),
          }
        : null;
      const current = await tx.assistantProposal.findUnique({
        where: {
          conversationId_version: {
            conversationId: id,
            version: conversation.revision,
          },
        },
        include: {
          originRun: { select: { model: true, conversationId: true } },
        },
      });
      const reviewed = {
        version: conversation.revision,
        workspaceRevision: current?.workspaceRevision ?? null,
        evaluated: current?.evaluation != null,
      };
      if (receipt) {
        checkReviewedSelection(reviewed, "", input, receipt);
        const evidence = await acceptanceEvidence(tx, id);
        return {
          ...receipt,
          evaluation: evidence.get(input.idempotencyKey) ?? null,
        };
      }
      if (!current)
        throw new HttpError(
          409,
          "Create and evaluate a draft before accepting.",
        );
      const source = await snapshot(tx);
      checkReviewedSelection(reviewed, snapshotIdentity(source), input, null);
      const batch = proposalBatchSchema.parse(current.batch);
      let operations: ProposalOperation[];
      try {
        const evaluation = z
          .object({
            calculatedAt: z.iso.datetime(),
            operationIds: z.array(z.string()),
          })
          .parse(current.evaluation);
        if (
          !sameReviewedOperations(evaluation.operationIds, input.operationIds)
        )
          throw new Error(
            "Review and calculate this exact selection before accepting.",
          );
        evaluateProposal(source, batch, {
          operationIds: input.operationIds,
          calculatedAt: evaluation.calculatedAt,
        });
        operations = prepareProposal(
          source,
          batch,
          input.operationIds,
          evaluation.calculatedAt,
        ).operations;
      } catch (error) {
        throw new HttpError(
          400,
          error instanceof Error ? error.message : "Draft validation failed.",
        );
      }
      const recordIds: Record<string, string> = Object.create(null);
      for (const proposal of operations) {
        const op = resolveProposalReferences(proposal, recordIds);
        // The graph already checked the reviewed revisions against the locked source.
        // Earlier native writes may advance the opposite end of an objective/improvement link.
        if (
          op.recordId &&
          (op.kind === "initiative" ||
            op.kind === "objective" ||
            op.kind === "scenario")
        ) {
          const query = {
            where: { id: op.recordId },
            select: { updatedAt: true },
          };
          const current =
            op.kind === "initiative"
              ? await tx.initiative.findUniqueOrThrow(query)
              : op.kind === "scenario"
                ? await tx.planningScenario.findUniqueOrThrow(query)
                : await tx.businessObjective.findUniqueOrThrow(query);
          op.revision = current.updatedAt.toISOString();
        }
        const savedId = await applyOperation(tx, actor, op);
        if (savedId !== (op.recordId ?? op.createId))
          throw new HttpError(
            409,
            "The native record identity differs from the reviewed draft.",
          );
        recordIds[op.id] = savedId;
      }
      if (current.originRun && current.originRun.conversationId !== id)
        throw new HttpError(
          409,
          "The proposal belongs to a different generating conversation.",
        );
      const result = {
        ...input,
        originRunId: current.originRunId,
        model: current.originRun?.model ?? null,
        recordIds: { ...recordIds },
      };
      await tx.assistantReceipt.create({
        data: { conversationId: id, ...result },
      });
      // Keep the native calculation from the committed record identities alongside
      // the reviewed calculation and receipt, under the same locks.
      const actual = await snapshot(tx);
      const evaluation = JSON.parse(
        JSON.stringify(
          evaluateProposal(actual, { version: batch.version, operations: [] }),
        ),
      ) as Prisma.JsonObject;
      await tx.changeEvent.create({
        data: {
          actorId: actor,
          action: "assistant.proposal.accepted",
          entityType: "AssistantConversation",
          entityId: id,
          details: JSON.parse(JSON.stringify({ ...result, evaluation })),
        },
      });
      const remaining = batch.operations
        .filter((op) => !Object.hasOwn(recordIds, op.id))
        .map((op) => {
          const residual = resolveProposalReferences(op, recordIds, {
            allowUnresolved: true,
          });
          const nextRevision = linkedRevision(actual, residual);
          if (
            nextRevision &&
            (residual.recordId !== op.recordId ||
              op.revision === linkedRevision(source, op))
          )
            residual.revision = nextRevision;
          return {
            ...residual,
            dependsOn: residual.dependsOn.filter(
              (dep) => !Object.hasOwn(recordIds, dep),
            ),
          };
        });
      await saveProposalInTransaction(tx, id, batch.version, {
        version: batch.version + 1,
        operations: remaining,
      });
      return { ...result, evaluation };
    },
    { timeout: 120_000, maxWait: 15_000 },
  );
}
