import { Suspense } from "react";
import { requirePage } from "@/lib/server/access";
import { permits } from "@/lib/permissions";
import { readPageCycle } from "@/lib/server/snapshots";
import { loadRenewals } from "@/lib/server/renewals";
import { loadPlanning } from "@/lib/server/planning";
import { loadWorkforce } from "@/lib/server/workforce";
import { HistoricalUnavailable } from "@/components/planning/historical-notice";
import { PageHeader } from "@/components/page-header";
import { MaintenanceRenewalsWorkspace } from "@/components/renewals/maintenance-renewals-workspace";
export const metadata = { title: "Maintenance & Renewals" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  const user = await requirePage(),
    cycle = await readPageCycle((await searchParams).cycle);
  const [data, planning, workforce] = await Promise.all([
    cycle ? cycle.dataset?.finance?.renewals : loadRenewals(),
    cycle ? cycle.dataset?.planning : loadPlanning(),
    cycle ? cycle.dataset?.workforce : loadWorkforce(),
  ]);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Maintenance & Renewals"
        description="Recurring technology and service obligations: decide what to renew, replace or retire and understand fiscal-year exposure."
      />
      {data && planning && workforce ? (
        <Suspense>
          <MaintenanceRenewalsWorkspace
            key={cycle?.id ?? "current"}
            initial={data}
            planning={planning}
            workforce={workforce}
            canEdit={!cycle && permits(user.role, "write")}
          />
        </Suspense>
      ) : (
        <HistoricalUnavailable />
      )}
    </div>
  );
}
