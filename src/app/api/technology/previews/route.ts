import { api, input, json } from "@/lib/server/api";
import {
  captureInput,
  capturePreview,
  previewState,
  uploadInput,
  uploadPreview,
} from "@/lib/server/technology-preview";
export const maxDuration = 90;
export async function GET(request: Request) {
  return api(request, "read", async () =>
    json(
      await previewState(new URL(request.url).searchParams.get("url") ?? ""),
    ),
  );
}
/** Takes the picture for a product's saved link, once unless asked to retry. */
export async function POST(request: Request) {
  return api(request, "write", async () =>
    json(await capturePreview(await input(request, captureInput))),
  );
}
export async function PUT(request: Request) {
  return api(request, "write", async () =>
    json(await uploadPreview(await input(request, uploadInput, 4_100_000))),
  );
}
