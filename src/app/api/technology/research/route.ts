import { api, input, json } from "@/lib/server/api";
import { assistantError, assistantOrigin } from "@/lib/server/assistant-config";
import { HttpError } from "@/lib/server/errors";
import { researchInput, researchTechnology } from "@/lib/server/technology-ai";
export const maxDuration = 120;
/** Charged: web research plus one model call. Nothing is stored until the user saves results. */
export async function POST(request: Request) {
  return api(request, "write", async () => {
    assistantOrigin(request);
    const body = await input(request, researchInput);
    try {
      return json(
        await researchTechnology(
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
