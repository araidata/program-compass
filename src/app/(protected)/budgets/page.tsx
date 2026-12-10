import { Suspense } from "react";
import { requirePage } from "@/lib/server/access";
import { permits } from "@/lib/permissions";
import { readPageCycle } from "@/lib/server/snapshots";
import {
  loadBudgetRelease,
  loadBudgets,
  loadStaffingSuggestions,
} from "@/lib/server/budgets";
import { HistoricalUnavailable } from "@/components/planning/historical-notice";
import { BudgetPlanner } from "@/components/budgets/budget-planner";
export const metadata = { title: "Annual Budget" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string; release?: string }>;
}) {
  const query = await searchParams;
  const user = await requirePage(),
    cycle = await readPageCycle(query.cycle);
  const [data, suggestions] = await Promise.all([
    cycle
      ? cycle.dataset?.finance?.annualBudgets
      : query.release
        ? loadBudgetRelease(query.release)
        : loadBudgets(),
    cycle || query.release
      ? { departments: [], grades: [] }
      : loadStaffingSuggestions(),
  ]);
  return data ? (
    <Suspense>
      <BudgetPlanner
        key={cycle?.id ?? query.release ?? "current"}
        initial={data}
        canEdit={!cycle && !query.release && permits(user.role, "write")}
        source={
          cycle
            ? `&cycle=${encodeURIComponent(cycle.id)}`
            : query.release
              ? `&release=${encodeURIComponent(query.release)}`
              : ""
        }
        suggestions={suggestions}
      />
    </Suspense>
  ) : (
    <HistoricalUnavailable />
  );
}
