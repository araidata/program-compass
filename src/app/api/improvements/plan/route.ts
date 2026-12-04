import { api, json } from "@/lib/server/api";
import { loadImprovementPlan } from "@/lib/server/improvements";
export async function GET(request: Request) {
  return api(request, "read", async () => json(await loadImprovementPlan()));
}
