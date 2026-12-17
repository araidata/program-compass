import { api, input, json } from "@/lib/server/api";
import { assistantError, assistantOrigin } from "@/lib/server/assistant-config";
import { HttpError } from "@/lib/server/errors";
import {
  askDesignCopilot,
  copilotInput,
} from "@/lib/server/solution-design-ai";

export const maxDuration = 120;
type Context = { params: Promise<{ id: string }> };
/** Charged: one model call. Returns proposals for review; nothing is saved here. */
export async function POST(request: Request, { params }: Context) {
  return api(request, "write", async () => {
    assistantOrigin(request);
    const body = await input(request, copilotInput, 40_000);
    try {
      return json(
        await askDesignCopilot(
          (await params).id,
          body,
          AbortSignal.any([request.signal, AbortSignal.timeout(110_000)]),
        ),
      );
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(502, assistantError(error));
    }
  });
}
