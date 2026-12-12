import { ScopedLink } from "@/components/scoped-link";
import { Suspense } from "react";
import { requirePage } from "@/lib/server/access";
import { db } from "@/lib/server/db";
import { captureDataset, readPageCycle } from "@/lib/server/snapshots";
import { PageHeader } from "@/components/page-header";
import { ReportsWorkspace } from "@/components/planning/reports-workspace";
import { MethodProvider } from "@/components/planning/method-provider";
import { HistoricalProvider } from "@/components/planning/historical-provider";
import { HistoricalUnavailable } from "@/components/planning/historical-notice";
export const metadata = { title: "Leadership reports" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  await requirePage();
  const cycle = await readPageCycle((await searchParams).cycle);
  const data = cycle
    ? cycle.dataset
    : // One consistent snapshot, read over helper connections that share it.
      // Live reports never show change history; cycles keep theirs.
      await db().$transaction(
        (tx) => captureDataset(tx, { sharedSnapshot: true, history: false }),
        {
          isolationLevel: "RepeatableRead",
          timeout: 60_000,
          maxWait: 10_000,
        },
      );
  const content = (
    <div className="space-y-6">
      <PageHeader
        title="Leadership reports"
        description="A clear investment story for leadership, with the source detail to defend every decision."
        className="mb-0"
        actions={
          <ScopedLink
            href="/reports/data"
            className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-dense font-medium text-foreground transition-colors hover:bg-hover"
          >
            Data export &amp; restore
          </ScopedLink>
        }
      />
      {data ? (
        <Suspense>
          <ReportsWorkspace key={cycle?.id ?? "current"} data={data} />
        </Suspense>
      ) : (
        <HistoricalUnavailable />
      )}
    </div>
  );
  return data ? (
    <MethodProvider methods={data.methods}>
      {cycle ? (
        <HistoricalProvider cycleId={cycle.id} dataset={data}>
          {content}
        </HistoricalProvider>
      ) : (
        content
      )}
    </MethodProvider>
  ) : (
    content
  );
}
