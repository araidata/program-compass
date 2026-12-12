import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { HistoricalUnavailable } from "@/components/planning/historical-notice";
import {
  EffortGrid,
  type EffortScenario,
} from "@/components/planning/effort-grid";
import { loadFinance } from "@/lib/server/finance";
import { loadWorkforce } from "@/lib/server/workforce";
import { planRequirements } from "@/lib/domain/plan-requirements";
import type { Scenario, ScenarioItem } from "@/lib/domain/finance";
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
  const [planning, finance, workforce] = cycle
    ? [cycle.dataset?.planning ?? null, null, null]
    : await Promise.all([
        loadPlanning(),
        loadFinance().catch(() => null),
        loadWorkforce().catch(() => null),
      ]);
  // Each active scenario's initiatives, including the prerequisites it brings.
  const scenarios: EffortScenario[] =
    planning && finance && workforce
      ? finance.rows
          .filter((r) => r.kind === "scenario" && r.values.active !== false)
          .map((r) => ({
            id: r.id,
            title: String(r.values.title),
            initiativeIds: [
              ...new Set(
                planRequirements(
                  finance.rows
                    .filter(
                      (i) => i.kind === "item" && i.values.scenarioId === r.id,
                    )
                    .map((i) => i.values as ScenarioItem),
                  planning,
                  workforce,
                  r.values as Scenario,
                )
                  .members.filter((m) => m.included && m.initiativeId)
                  .map((m) => m.initiativeId!),
              ),
            ],
          }))
      : [];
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
        description="Hours each team needs to implement an initiative, and to run it every month after. Choose an objective, then type hours straight into the table, including for a team not yet on the initiative."
      />
      {data ? (
        <Suspense>
          <EffortGrid
            key={cycle?.id ?? "current"}
            initial={data}
            initialObjective={objective}
            scenarios={scenarios}
            canEdit={!cycle && permits(user.role, "write")}
          />
        </Suspense>
      ) : (
        <HistoricalUnavailable />
      )}
    </div>
  );
}
