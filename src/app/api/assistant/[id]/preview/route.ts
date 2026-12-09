import { z } from "zod";
import { api, input } from "@/lib/server/api";
import {
  assistantJson as json,
  clientConversation,
} from "@/lib/server/assistant-http";
import { assistantOrigin } from "@/lib/server/assistant-config";
import { getConversation, saveProposal } from "@/lib/server/assistant-store";
import { loadAssistantSnapshot } from "@/lib/server/assistant-acceptance";
import {
  evaluateProposal,
  snapshotIdentity,
} from "@/lib/domain/assistant-evaluation";
import { HttpError } from "@/lib/server/errors";
import { allocateProposalIds } from "@/lib/server/assistant-drafts";
import { beforeByOperation } from "@/lib/server/assistant-context";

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
          version: z.number().int().min(0),
          operationIds: z.array(z.string()).min(1).max(500),
        })
        .strict(),
      40000,
    );
    const id = (await context.params).id,
      current = await getConversation(id);
    if (!current.proposal || current.revision !== body.version)
      throw new HttpError(
        409,
        "The proposal changed. Reload before reviewing this selection.",
      );
    const snapshot = await loadAssistantSnapshot(),
      proposal = allocateProposalIds(
        { ...current.proposal, version: current.revision + 1 },
        current.proposal,
        snapshot,
      );
    let evaluation: ReturnType<typeof evaluateProposal>;
    try {
      evaluation = evaluateProposal(snapshot, proposal, {
        operationIds: body.operationIds,
      });
    } catch (error) {
      throw new HttpError(400, (error as Error).message);
    }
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
