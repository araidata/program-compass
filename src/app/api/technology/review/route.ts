import { api, json } from "@/lib/server/api";
import { assistantError, assistantOrigin } from "@/lib/server/assistant-config";
import { HttpError } from "@/lib/server/errors";
import { reviewPortfolio } from "@/lib/server/technology-ai";
export const maxDuration = 180;
/** Charged: one model call plus bounded web research. Findings are proposals; nothing is applied here. */
export async function POST(request: Request) {
  return api(request, "write", async () => {
    assistantOrigin(request);
    try {
      return json(
        await reviewPortfolio(
          AbortSignal.any([request.signal, AbortSignal.timeout(170_000)]),
        ),
      );
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(502, assistantError(error));
    }
  });
}
