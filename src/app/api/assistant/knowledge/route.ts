import { api, input } from "@/lib/server/api";
import {
  assistantJson as json,
  knowledgeUploadLimit,
} from "@/lib/server/assistant-http";
import { assistantOrigin } from "@/lib/server/assistant-config";
import { listReferences } from "@/lib/server/assistant-store";
import {
  knowledgeNote,
  saveKnowledgeNote,
  uploadKnowledge,
} from "@/lib/server/assistant-knowledge";
import { HttpError, requireUser } from "@/lib/server/access";
import { failure } from "@/lib/server/api";

export const runtime = "nodejs";
export const GET = (request: Request) =>
  api(request, "read", async () =>
    json({
      references: await listReferences(),
      maxUploadBytes: knowledgeUploadLimit(),
    }),
  );
export async function POST(request: Request) {
  // Native api() requires JSON; multipart uses the same permission and stricter origin checks.
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data"))
    return api(request, "write", async () => {
      assistantOrigin(request);
      return json(
        await saveKnowledgeNote(await input(request, knowledgeNote, 250000)),
        201,
      );
    });
  try {
    await requireUser(request.headers, "write");
    assistantOrigin(request);
    const length = Number(request.headers.get("content-length"));
    if (
      !Number.isFinite(length) ||
      length <= 0 ||
      length > knowledgeUploadLimit() + 65536
    )
      throw new HttpError(
        413,
        `Choose a document up to ${knowledgeUploadLimit() / 1024 / 1024} MiB.`,
      );
    const form = await request.formData(),
      file = form.get("file"),
      title = String(form.get("title") ?? "").trim();
    if (!(file instanceof File))
      throw new HttpError(400, "Choose a reference document.");
    if (title.length > 250)
      throw new HttpError(400, "Reference title exceeds 250 characters.");
    return json(await uploadKnowledge(title || file.name, file), 201);
  } catch (error) {
    return failure(error);
  }
}
