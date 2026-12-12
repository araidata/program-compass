import { ScopedLink } from "@/components/scoped-link";
import { Suspense } from "react";
import { requirePage } from "@/lib/server/access";
import { db } from "@/lib/server/db";
import { captureDataset, readPageCycle } from "@/lib/server/snapshots";
import { PageHeader } from "@/components/page-header";
import { ReportsWorkspace } from "@/components/planning/reports-workspace";
import { ReportStory } from "@/components/reports/report-story";
import { MethodProvider } from "@/components/planning/method-provider";
import { HistoricalProvider } from "@/components/planning/historical-provider";
import { HistoricalUnavailable } from "@/components/planning/historical-notice";
export const metadata = { title: "Leadership reports" };
const headerLink =
  "inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-dense font-medium text-foreground transition-colors hover:bg-hover";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string; view?: string; pack?: string }>;
}) {
  await requirePage();
  const query = await searchParams;
  // Links to a report pack predate the presentation and keep opening the tables.
  const tables = query.view === "tables" || Boolean(query.pack);
  const cycle = await readPageCycle(query.cycle);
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
          <>
            <ScopedLink
              href={tables ? "/reports" : "/reports?view=tables"}
              className={headerLink}
            >
              {tables ? "Presentation" : "Detailed tables"}
            </ScopedLink>
            <ScopedLink href="/reports/data" className={headerLink}>
              Data export &amp; restore
            </ScopedLink>
          </>
        }
      />
      {data ? (
        <Suspense>
          {tables ? (
            <ReportsWorkspace key={cycle?.id ?? "current"} data={data} />
          ) : (
            <ReportStory
              key={cycle?.id ?? "current"}
              data={data}
              basis={cycle ? "Saved planning cycle" : "Live plan"}
            />
          )}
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
