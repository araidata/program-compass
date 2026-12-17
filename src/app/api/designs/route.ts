import { api, input, json } from "@/lib/server/api";
import {
  createDesignItem,
  createInput,
  deleteDesignItem,
  deleteInput,
  loadDesignTree,
  renameDesignItem,
  renameInput,
} from "@/lib/server/solution-design";

/** Solution Design notebooks, sections and pages (sandbox only). */
export async function GET(request: Request) {
  return api(request, "read", async () => json(await loadDesignTree()));
}
export async function POST(request: Request) {
  return api(request, "write", async (user) =>
    json(
      await createDesignItem(user.id, await input(request, createInput)),
      201,
    ),
  );
}
export async function PATCH(request: Request) {
  return api(request, "write", async () =>
    json(await renameDesignItem(await input(request, renameInput))),
  );
}
export async function DELETE(request: Request) {
  return api(request, "write", async (user) =>
    json(await deleteDesignItem(user.id, await input(request, deleteInput))),
  );
}
