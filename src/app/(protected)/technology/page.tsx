import { requirePage } from "@/lib/server/access";
import { loadPlanning } from "@/lib/server/planning";
import { readPageCycle } from "@/lib/server/snapshots";
import { loadTechnologyFindings } from "@/lib/server/technology";
import { assistantConfiguration } from "@/lib/server/assistant-config";
import { permits } from "@/lib/permissions";
import { HistoricalProvider } from "@/components/planning/historical-provider";
import { HistoricalUnavailable } from "@/components/planning/historical-notice";
import { TechnologyWorkspace } from "@/components/technology/technology-workspace";
export const metadata = { title: "Technology" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    cycle?: string;
    search?: string;
    capability?: string;
  }>;
}) {
  const user = await requirePage();
  const params = await searchParams;
  const cycle = await readPageCycle(params.cycle);
  const data = cycle ? (cycle.dataset?.planning ?? null) : await loadPlanning();
  if (!data) return <HistoricalUnavailable />;
  const ai = assistantConfiguration();
  const workspace = (
    <TechnologyWorkspace
      key={cycle?.id ?? "current"}
      initial={data}
      findings={cycle ? [] : await loadTechnologyFindings()}
      canEdit={!cycle && permits(user.role, "write")}
      aiError={ai.configured ? null : ai.configurationError}
      initialSearch={params.search ?? ""}
      initialDomain={params.capability ?? null}
    />
  );
  return cycle ? (
    <HistoricalProvider cycleId={cycle.id} dataset={cycle.dataset}>
      {workspace}
    </HistoricalProvider>
  ) : (
    workspace
  );
}
