import { z } from "zod";
import { api, input } from "@/lib/server/api";
import {
  assistantJson as json,
  clientConversation,
} from "@/lib/server/assistant-http";
import { assistantOrigin } from "@/lib/server/assistant-config";
import { getConversation, saveProposal } from "@/lib/server/assistant-store";
import { loadAssistantSnapshot } from "@/lib/server/assistant-acceptance";
import { allocateProposalIds } from "@/lib/server/assistant-drafts";
import { beforeByOperation } from "@/lib/server/assistant-context";
import {
  evaluateProposal,
  snapshotIdentity,
} from "@/lib/domain/assistant-evaluation";
import { refreshDraftPlanning } from "@/lib/domain/assistant-refresh";
import { HttpError } from "@/lib/server/errors";

export const POST = (
  request: Request,
  context: { params: Promise<{ id: string }> },
) =>
  api(request, "write", async () => {
    assistantOrigin(request);
    const body = await input(
      request,
      z
        .object({
          version: z.number().int().nonnegative(),
          horizonYears: z.number().int().min(1).max(5),
          scenarioOperationIds: z.array(z.string()).min(1).max(500).optional(),
          previewOnly: z.boolean().default(false),
        })
        .strict(),
    );
    const id = (await context.params).id,
      current = await getConversation(id);
    if (!current.proposal || current.revision !== body.version)
      throw new HttpError(
        409,
        "The proposal changed. Reload before refreshing its planning settings.",
      );
    const snapshot = await loadAssistantSnapshot();
    let proposal, evaluation;
    try {
      proposal = allocateProposalIds(
        refreshDraftPlanning(snapshot, current.proposal, body),
        current.proposal,
        snapshot,
      );
      evaluation = evaluateProposal(snapshot, proposal);
    } catch (error) {
      throw new HttpError(400, (error as Error).message);
    }
    if (body.previewOnly) return json({ proposal, evaluation, saved: false });
    await saveProposal(
      id,
      current.revision,
      proposal,
      evaluation,
      snapshotIdentity(snapshot),
    );
    return json(
      clientConversation({
        ...(await getConversation(id)),
        beforeByOperation: beforeByOperation(snapshot, proposal.operations),
      }),
    );
  });
