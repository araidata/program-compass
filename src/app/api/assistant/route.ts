import { z } from "zod";
import { api, input } from "@/lib/server/api";
import { assistantJson as json } from "@/lib/server/assistant-http";
import {
  assistantConfiguration,
  assistantOrigin,
} from "@/lib/server/assistant-config";
import {
  createConversation,
  listConversations,
} from "@/lib/server/assistant-store";

export const GET = (request: Request) =>
  api(request, "read", async () =>
    json({
      ...assistantConfiguration(),
      conversations: await listConversations(),
    }),
  );
export const POST = (request: Request) =>
  api(request, "write", async () => {
    assistantOrigin(request);
    const body = await input(
      request,
      z
        .object({ title: z.string().trim().min(1).max(200).optional() })
        .strict(),
    );
    return json(await createConversation(body.title), 201);
  });
