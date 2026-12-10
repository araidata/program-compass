import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { HistoricalUnavailable } from "@/components/planning/historical-notice";
import { EffortGrid } from "@/components/planning/effort-grid";
import { requirePage } from "@/lib/server/access";
import { loadPlanning } from "@/lib/server/planning";
import { readPageCycle } from "@/lib/server/snapshots";
import { permits } from "@/lib/permissions";
export const metadata = { title: "Effort Estimates" };
export default async function EffortPage({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string; objective?: string }>;
}) {
  const user = await requirePage();
  const { cycle: cycleId, objective } = await searchParams;
  const cycle = await readPageCycle(cycleId);
  const planning = cycle
    ? (cycle.dataset?.planning ?? null)
    : await loadPlanning();
  // Send the browser only what this page shows or saves.
  const data = planning && {
    rows: planning.rows.filter((r) => r.kind === "initiative"),
    options: {
      ...planning.options,
      functions: [],
      positions: [],
      capabilities: [],
    },
  };
  return (
    <div className="strategy-ui strategy-page">
      <PageHeader
        title="Effort Estimates"
        description="Hours each team needs to implement an initiative, and to run it every month after. Choose an objective, then open an initiative to change its hours."
      />
      {data ? (
        <Suspense>
          <EffortGrid
            key={cycle?.id ?? "current"}
            initial={data}
            initialObjective={objective}
            canEdit={!cycle && permits(user.role, "write")}
          />
        </Suspense>
      ) : (
        <HistoricalUnavailable />
      )}
    </div>
  );
}
