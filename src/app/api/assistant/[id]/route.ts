import { z } from "zod";
import { api, input } from "@/lib/server/api";
import {
  assistantJson as json,
  clientConversation,
} from "@/lib/server/assistant-http";
import { assistantOrigin } from "@/lib/server/assistant-config";
import { getConversation, saveProposal } from "@/lib/server/assistant-store";
import { loadAssistantSnapshot } from "@/lib/server/assistant-acceptance";
import { beforeByOperation } from "@/lib/server/assistant-context";
import {
  evaluateProposal,
  snapshotIdentity,
} from "@/lib/domain/assistant-evaluation";
import { proposalBatchSchema } from "@/lib/domain/assistant-proposals";
import { assistantResponse } from "@/lib/server/assistant-runtime";
import { allocateProposalIds } from "@/lib/server/assistant-drafts";

export const maxDuration = 300;
type Context = { params: Promise<{ id: string }> };
async function conversationView(id: string) {
  const [conversation, snapshot] = await Promise.all([
    getConversation(id),
    loadAssistantSnapshot(),
  ]);
  return clientConversation({
    ...conversation,
    beforeByOperation: beforeByOperation(
      snapshot,
      conversation.proposal?.operations ?? [],
    ),
  });
}
export const GET = (request: Request, context: Context) =>
  api(request, "read", async () =>
    json(await conversationView((await context.params).id)),
  );
export const PATCH = (request: Request, context: Context) =>
  api(request, "write", async () => {
    assistantOrigin(request);
    const body = await input(
      request,
      z
        .object({
          revision: z.number().int().min(0),
          proposal: proposalBatchSchema,
        })
        .strict(),
      2_000_000,
    );
    const id = (await context.params).id,
      current = await getConversation(id);
    const snapshot = await loadAssistantSnapshot();
    const proposal = allocateProposalIds(
      { ...body.proposal, version: body.revision + 1 },
      current.proposal,
      snapshot,
    );
    let evaluation: ReturnType<typeof evaluateProposal> | undefined,
      validationError: string | undefined;
    try {
      evaluation = evaluateProposal(snapshot, proposal);
    } catch (error) {
      validationError = (error as Error).message;
    }
    await saveProposal(
      id,
      body.revision,
      proposal,
      evaluation,
      evaluation ? snapshotIdentity(snapshot) : undefined,
    );
    return json({ ...(await conversationView(id)), validationError });
  });
export const POST = (request: Request, context: Context) =>
  api(request, "write", async () => {
    assistantOrigin(request);
    const body = await input(
      request,
      z
        .object({
          message: z.string().trim().min(1).max(16000).optional(),
          continueRun: z.string().min(1).max(120).optional(),
          research: z.boolean().optional(),
          scope: z
            .object({
              kind: z.string().max(50).nullish(),
              recordId: z.string().max(120).nullish(),
              query: z.string().max(300).nullish(),
              pillar: z.string().max(120).nullish(),
            })
            .strict()
            .optional(),
        })
        .strict()
        .refine(
          (value) => Boolean(value.message) !== Boolean(value.continueRun),
          "Send a message or continue an interrupted run",
        ),
      20000,
    );
    return assistantResponse((await context.params).id, body, request.signal);
  });
