import { api, input } from "@/lib/server/api";
import { assistantJson as json } from "@/lib/server/assistant-http";
import { assistantOrigin } from "@/lib/server/assistant-config";
import { acceptanceInput } from "@/lib/server/assistant-review";
import { acceptProposal } from "@/lib/server/assistant-acceptance";

export const maxDuration = 180;
export const POST = (
  request: Request,
  context: { params: Promise<{ id: string }> },
) =>
  api(request, "write", async (user) => {
    assistantOrigin(request);
    return json({
      receipt: await acceptProposal(
        (await context.params).id,
        await input(request, acceptanceInput, 40000),
        user.id,
      ),
    });
  });
