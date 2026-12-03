import { z } from "zod";
import { api, json } from "@/lib/server/api";
import { HttpError } from "@/lib/server/errors";
import { assessmentInput } from "@/lib/domain/workforce-assessment";
import { saveAssessment } from "@/lib/server/workforce-assessment";
const envelope = z
  .object({
    id: z.string().min(1).max(100).nullable(),
    templateId: z.string().min(1).max(100).optional(),
    ...assessmentInput.shape,
  })
  .strict();
export async function POST(request: Request) {
  return api(request, "write", async (user) => {
    const body = await request.text();
    if (body.length > 1_000_000)
      throw new HttpError(413, "Assessment is too large");
    const { id, templateId, ...values } = envelope.parse(JSON.parse(body));
    return json(
      await saveAssessment(user.id, id, values, templateId),
      id ? 200 : 201,
    );
  });
}
