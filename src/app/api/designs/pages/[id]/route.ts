import { api, input, json } from "@/lib/server/api";
import {
  loadDesignPage,
  saveDesignPage,
  saveInput,
} from "@/lib/server/solution-design";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  return api(request, "read", async () =>
    json(await loadDesignPage((await params).id)),
  );
}
/** Whole-page save with optimistic revision (409 when stale). */
export async function PUT(request: Request, { params }: Context) {
  return api(request, "write", async () => {
    const body = await input(request, saveInput, 2_000_000);
    return json(
      await saveDesignPage((await params).id, body.revision, body.content),
    );
  });
}
