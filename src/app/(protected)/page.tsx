import { Suspense } from "react";
import { OverviewSkeleton } from "@/components/overview/overview-skeleton";
import { db } from "@/lib/server/db";
import { captureDataset, readPageCycle } from "@/lib/server/snapshots";
import { MethodProvider } from "@/components/planning/method-provider";
import { PageHeader } from "@/components/page-header";
import { requirePage } from "@/lib/server/access";
import { ExecutiveAnalysis } from "@/components/planning/executive-analysis";
import { HistoricalUnavailable } from "@/components/planning/historical-notice";
import { loadCapabilities } from "@/lib/server/capabilities";
import { SchemaPending } from "@/components/schema-pending";
export default async function Overview({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePage();
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <OverviewContent searchParams={searchParams} />
    </Suspense>
  );
}
async function OverviewContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const search = await searchParams;
  const cycle = await readPageCycle(
    typeof search.cycle === "string" ? search.cycle : undefined,
  );
  if (!cycle && (await loadCapabilities()) === null) return <SchemaPending />;
  const data = cycle
    ? cycle.dataset
    : await db().$transaction((tx) => captureDataset(tx), {
        isolationLevel: "RepeatableRead",
        timeout: 60000,
        maxWait: 10000,
      });
  const content = (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        title="Overview"
        description="Cybersecurity strategic outcomes, feasible delivery and leadership planning decisions."
      />
      {data ? <ExecutiveAnalysis data={data} /> : <HistoricalUnavailable />}
    </div>
  );
  return cycle ? (
    <MethodProvider methods={cycle.methods}>{content}</MethodProvider>
  ) : (
    content
  );
}
