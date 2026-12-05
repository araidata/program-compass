import { SettingsLink } from "@/components/settings-link";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { CapabilityWorkspace } from "@/components/capabilities/capability-workspace";
import { requirePage } from "@/lib/server/access";
import {
  listFunctionOptions,
  loadCapabilities,
} from "@/lib/server/capabilities";
import { SchemaPending } from "@/components/schema-pending";
import { loadWorkforce } from "@/lib/server/workforce";
import { readPageCycle } from "@/lib/server/snapshots";
import { MethodProvider } from "@/components/planning/method-provider";
import { HistoricalProvider } from "@/components/planning/historical-provider";
import { CycleComparison } from "@/components/capabilities/cycle-comparison";
import { permits } from "@/lib/permissions";

export const metadata = { title: "Capabilities" };

export default async function CapabilitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  const { cycle: cycleId } = await searchParams;
  const user = await requirePage();
  const [live, functions, workforce] = await Promise.all([
    loadCapabilities(),
    listFunctionOptions(),
    loadWorkforce(),
  ]);
  const cycle = await readPageCycle(cycleId);
  const capabilities = cycle?.capabilities ?? live;
  const applicable = capabilities?.filter((c) => c.applicable) ?? [];
  const assessed = applicable.filter((c) => c.currentLevel != null).length;
  const content = (
    <div>
      <PageHeader
        title="Capabilities"
        meta={
          capabilities
            ? `${capabilities.length} capabilities · ${assessed} of ${applicable.length} assessed${cycle ? ` · captured ${cycle.createdAt.toISOString().slice(0, 10)}` : ""}`
            : undefined
        }
        actions={<SettingsLink tab="methods" label="Maturity settings" />}
      />
      {cycle && live && (
        <div className="mb-5">
          <CycleComparison captured={cycle.capabilities} current={live} />
        </div>
      )}
      {capabilities == null ? (
        <SchemaPending />
      ) : capabilities.length === 0 ? (
        <section className="rounded-lg border bg-card px-6 py-10 text-center">
          <h2>The topic catalogue is not loaded</h2>
          <p className="mx-auto mt-1 max-w-2xl text-dense text-muted-foreground">
            The database migration establishes the standard capabilities.
            Organizational assessments remain unassessed until reviewed.
          </p>
        </section>
      ) : (
        <Suspense>
          <CapabilityWorkspace
            key={cycleId ?? "live"}
            initial={capabilities}
            functions={
              cycle ? (cycle.dataset?.functionOptions ?? []) : functions
            }
            positions={
              cycle
                ? (cycle.dataset?.workforce?.positions.map((p) => ({
                    id: p.id,
                    name: `${p.title} · ${p.id.slice(-6)}`,
                  })) ?? [])
                : (workforce?.positions.map((p) => ({
                    id: p.id,
                    name: `${p.title} · ${p.id.slice(-6)}`,
                  })) ?? [])
            }
            canEdit={!cycleId && permits(user.role, "write")}
            now={cycle?.createdAt.toISOString() ?? new Date().toISOString()}
          />
        </Suspense>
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
