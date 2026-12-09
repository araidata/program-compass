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
  searchParams: Promise<{ cycle?: string }>;
}) {
  const user = await requirePage();
  const cycle = await readPageCycle((await searchParams).cycle);
  const data = cycle ? (cycle.dataset?.planning ?? null) : await loadPlanning();
  return (
    <div className="space-y-4">
      <PageHeader
        title="Effort Estimates"
        description="Implementation and ongoing hours for every improvement and contributing team. Edits flow to the Roadmap and Capacity Plan."
      />
      {data ? (
        <Suspense>
          <EffortGrid
            key={cycle?.id ?? "current"}
            initial={data}
            canEdit={!cycle && permits(user.role, "write")}
          />
        </Suspense>
      ) : (
        <HistoricalUnavailable />
      )}
    </div>
  );
}
