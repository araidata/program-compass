import { capturedInitiativeTiming } from "@/lib/domain/maturity-projection";
import { readPageCycle } from "@/lib/server/snapshots";
import { MethodProvider } from "@/components/planning/method-provider";
import { HistoricalProvider } from "@/components/planning/historical-provider";
import { HistoricalUnavailable } from "@/components/planning/historical-notice";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { SchemaPending } from "@/components/schema-pending";
import { ContextWorkspace } from "@/components/context/context-workspace";
import { requirePage } from "@/lib/server/access";
import { loadContext } from "@/lib/server/context";
import { loadPlanning } from "@/lib/server/planning";
import { loadCapabilities } from "@/lib/server/capabilities";
import { loadWorkforce } from "@/lib/server/workforce";
import { loadMethods } from "@/lib/server/methods";
import {
  buildImprovementPlan,
  improvementTiming,
} from "@/lib/domain/improvement-plan";
import { improvementFromRow } from "@/lib/domain/improvements";
import { permits } from "@/lib/permissions";
export const metadata = { title: "Objectives" };
export default async function ObjectivesPage({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  const cycle = await readPageCycle((await searchParams).cycle);
  const user = await requirePage();
  const [data, capabilities, planning, workforce, methods] = await Promise.all([
    cycle ? Promise.resolve(cycle.dataset?.context ?? null) : loadContext(),
    cycle ? Promise.resolve(cycle.capabilities) : loadCapabilities(),
    cycle
      ? Promise.resolve(cycle.dataset?.planning ?? null)
      : loadPlanning().catch(() => null),
    cycle ? Promise.resolve(cycle.dataset?.workforce ?? null) : loadWorkforce(),
    cycle ? Promise.resolve(cycle.methods) : loadMethods(),
  ]);
  const asOf = (cycle?.dataset?.capturedAt ?? new Date().toISOString()).slice(
    0,
    10,
  );
  const plan =
    !cycle && planning
      ? buildImprovementPlan(planning, workforce, methods, asOf)
      : null;
  const timing = cycle
    ? capturedInitiativeTiming(cycle.dataset)
    : planning?.rows
        .filter((r) => r.kind === "initiative")
        .map((r) => ({
          id: r.id,
          ...improvementTiming(
            improvementFromRow(r),
            plan?.forecasts[r.id],
            methods.values.fiscalStartMonth,
            r.values,
          ),
        }));
  const content = (
    <div className="strategy-ui strategy-page">
      <PageHeader
        title="Objectives"
        description="What the security program will accomplish, who leads it and when it is due. Select an objective to read it in full."
      />
      {cycle && !cycle.dataset ? (
        <HistoricalUnavailable />
      ) : data && capabilities ? (
        <Suspense>
          <ContextWorkspace
            key={cycle?.id ?? "current"}
            initial={data}
            capabilities={capabilities}
            planning={planning}
            timing={timing}
            canEdit={!cycle && permits(user.role, "write")}
            asOf={(
              cycle?.dataset?.capturedAt ?? new Date().toISOString()
            ).slice(0, 10)}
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
