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
import { loadCapabilities, hasDemoData } from "@/lib/server/capabilities";
import { permits } from "@/lib/permissions";
export const metadata = { title: "Business Context" };
export default async function ContextPage({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  const cycle = await readPageCycle((await searchParams).cycle);
  const user = await requirePage();
  const [data, capabilities, planning] = await Promise.all([
    cycle ? Promise.resolve(cycle.dataset?.context ?? null) : loadContext(),
    cycle ? Promise.resolve(cycle.capabilities) : loadCapabilities(),
    cycle
      ? Promise.resolve(cycle.dataset?.planning ?? null)
      : loadPlanning().catch(() => null),
  ]);
  const synthetic = cycle
    ? cycle.capabilities.some(
        (c) => c.rationale === "Synthetic development rating.",
      )
    : capabilities && (await hasDemoData());
  const content = (
    <div className="space-y-4">
      <PageHeader
        title="Business Context"
        description="Connect organizational priorities and business threats to capability improvement decisions."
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
            canEdit={!cycle && permits(user.role, "write")}
            synthetic={!!synthetic}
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
