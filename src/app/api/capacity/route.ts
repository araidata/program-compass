import { api, json } from "@/lib/server/api";
import { loadCapacity } from "@/lib/server/capacity";
export async function GET(request: Request) {
  return api(request, "read", async () =>
    json(await loadCapacity(undefined, "linked")),
  );
}
export async function POST() {
  return Response.json(
    {
      error:
        "Responsibility capacity planning is retired. Use Workforce operational work.",
    },
    { status: 410 },
  );
}
