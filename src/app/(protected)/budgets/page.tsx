import { Suspense } from "react";
import { requirePage } from "@/lib/server/access";
import { permits } from "@/lib/permissions";
import { readPageCycle } from "@/lib/server/snapshots";
import { loadBudgetRelease } from "@/lib/server/budgets";
import { loadPlanning } from "@/lib/server/planning";
import { loadWorkforce } from "@/lib/server/workforce";
import { loadFinance } from "@/lib/server/finance";
import { HistoricalUnavailable } from "@/components/planning/historical-notice";
import { BudgetWorkspace } from "@/components/budgets/budget-workspace";
export const metadata = { title: "Annual Budget" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string; release?: string }>;
}) {
  const query = await searchParams;
  const user = await requirePage(),
    cycle = await readPageCycle(query.cycle);
  const [finance, planning, workforce, release] = await Promise.all([
    cycle ? cycle.dataset?.finance : loadFinance(),
    cycle ? cycle.dataset?.planning : loadPlanning(),
    cycle ? cycle.dataset?.workforce : loadWorkforce(),
    !cycle && query.release ? loadBudgetRelease(query.release) : null,
  ]);
  const data = release ?? finance?.annualBudgets,
    renewals = finance?.renewals;
  return data && finance && planning && workforce && renewals ? (
    <Suspense>
      <BudgetWorkspace
        key={cycle?.id ?? query.release ?? "current"}
        initial={data}
        finance={finance}
        planning={planning}
        workforce={workforce}
        renewals={renewals}
        canEdit={!cycle && !query.release && permits(user.role, "write")}
      />
    </Suspense>
  ) : (
    <HistoricalUnavailable />
  );
}
