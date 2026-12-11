import { readPageCycle } from "@/lib/server/snapshots";
import { MethodProvider } from "@/components/planning/method-provider";
import { HistoricalProvider } from "@/components/planning/historical-provider";
import { HistoricalUnavailable } from "@/components/planning/historical-notice";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { WorkforceWorkspace } from "@/components/workforce/workforce-workspace";
import { SchemaPending } from "@/components/schema-pending";
import { loadWorkforce } from "@/lib/server/workforce";
import { requirePage } from "@/lib/server/access";
import { permits } from "@/lib/permissions";
export const metadata = { title: "Workforce" };
export default async function WorkforcePage({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  const cycle = await readPageCycle((await searchParams).cycle);
  const user = await requirePage();
  const data = cycle
    ? (cycle.dataset?.workforce ?? null)
    : await loadWorkforce();
  const content = (
    <div>
      <PageHeader
        title="Workforce"
        description="Who we have, how they are organized and how much of their time is left for strategic work."
      />
      {cycle && !cycle.dataset ? (
        <HistoricalUnavailable />
      ) : data ? (
        <Suspense>
          <WorkforceWorkspace
            key={cycle?.id ?? "current"}
            initial={data}
            canEdit={!cycle && permits(user.role, "write")}
          />
        </Suspense>
      ) : (
        <SchemaPending />
      )}
    </div>
  );
  return cycle ? (
    <MethodProvider methods={cycle.methods}>
      <HistoricalProvider cycleId={cycle.id} dataset={cycle.dataset}>
        {content}
      </HistoricalProvider>
    </MethodProvider>
  ) : (
    content
  );
}
