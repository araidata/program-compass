import { Suspense } from "react";
import { requirePage } from "@/lib/server/access";
import { permits } from "@/lib/permissions";
import { readPageCycle } from "@/lib/server/snapshots";
import { loadRenewals } from "@/lib/server/renewals";
import { HistoricalUnavailable } from "@/components/planning/historical-notice";
import { PageHeader } from "@/components/page-header";
import { RenewalsTracker } from "@/components/renewals/renewals-tracker";
export const metadata = { title: "Maintenance & Renewals" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  const user = await requirePage(),
    cycle = await readPageCycle((await searchParams).cycle);
  const data = cycle ? cycle.dataset?.finance?.renewals : await loadRenewals();
  return data ? (
    <Suspense>
      <RenewalsTracker
        key={cycle?.id ?? "current"}
        initial={data}
        canEdit={!cycle && permits(user.role, "write")}
      />
    </Suspense>
  ) : (
    <div className="space-y-4">
      <PageHeader title="Maintenance & Renewals" />
      <HistoricalUnavailable />
    </div>
  );
}
