import { api, json } from "@/lib/server/api";
import { loadPlanning } from "@/lib/server/planning";
import { loadFinance } from "@/lib/server/finance";
import { loadWorkforce } from "@/lib/server/workforce";
import { loadCapabilities } from "@/lib/server/capabilities";
import { loadMethods } from "@/lib/server/methods";
import { readCycle } from "@/lib/server/snapshots";
import { HttpError } from "@/lib/server/access";
import { permits } from "@/lib/permissions";

/** Loaded only when an initiative is opened outside the Roadmap. */
export async function GET(request: Request) {
  return api(request, "read", async (user) => {
    const cycleId = new URL(request.url).searchParams.get("cycle");
    const cycle = cycleId ? await readCycle(cycleId) : null;
    if (cycle && !cycle.dataset?.planning)
      throw new HttpError(
        404,
        "Initiative details are unavailable in this capture.",
      );
    const [initial, finance, workforce, capabilities, methods] =
      await Promise.all([
        cycle ? cycle.dataset!.planning : loadPlanning(),
        cycle ? (cycle.dataset?.finance ?? null) : loadFinance(),
        cycle ? (cycle.dataset?.workforce ?? null) : loadWorkforce(),
        cycle ? cycle.capabilities : loadCapabilities(),
        cycle ? cycle.methods : loadMethods(),
      ]);
    return json({
      initial,
      finance,
      workforce,
      capabilities,
      methods,
      cycle: cycle ? { id: cycle.id, dataset: cycle.dataset } : null,
      canEdit: !cycle && permits(user.role, "write"),
      now: cycle?.createdAt.toISOString() ?? new Date().toISOString(),
    });
  });
}
