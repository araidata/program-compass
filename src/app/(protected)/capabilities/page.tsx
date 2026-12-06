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
import { loadMethods } from "@/lib/server/methods";
import { loadPlanning } from "@/lib/server/planning";
import { buildImprovementPlan } from "@/lib/domain/improvement-plan";
import { fiscalYearPeriod } from "@/lib/domain/improvements";
import {
  plannedMaturity,
  type MaturityProjection,
} from "@/lib/domain/maturity-projection";
import type { CapabilityView } from "@/lib/domain/capabilities";
import type { WorkforceData } from "@/lib/domain/workforce";

/** Planned level at the end of plan year three, from the shared projection. */
function plannedAt(projection: MaturityProjection | null | undefined) {
  if (!projection) return null;
  const index = 2;
  const year = projection.capabilities[0]?.years[index]?.year;
  if (year == null) return null;
  return {
    year,
    levels: Object.fromEntries(
      projection.capabilities.map((c) => [
        c.id,
        c.years[index]?.projected ?? null,
      ]),
    ),
  };
}

async function livePlanned(
  capabilities: CapabilityView[],
  workforce: WorkforceData | null,
) {
  try {
    const [methods, planning] = await Promise.all([
      loadMethods(),
      loadPlanning(),
    ]);
    const today = new Date().toISOString().slice(0, 10);
    const plan = buildImprovementPlan(planning, workforce, methods, today);
    return plannedAt(
      plannedMaturity(
        capabilities,
        planning.rows,
        Array.from({ length: 5 }, (_, n) => {
          const year = methods.values.planStartYear + n;
          return {
            year,
            end: fiscalYearPeriod(year, methods.values.fiscalStartMonth).end,
          };
        }),
        plan.forecasts,
        methods.values.fiscalStartMonth,
      ),
    );
  } catch {
    return null;
  }
}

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
  const planned = cycle
    ? plannedAt(cycle.dataset?.plannedMaturity)
    : live
      ? await livePlanned(live, workforce)
      : null;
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
                    name: p.title,
                  })) ?? [])
                : (workforce?.positions.map((p) => ({
                    id: p.id,
                    name: p.title,
                  })) ?? [])
            }
            canEdit={!cycleId && permits(user.role, "write")}
            planned={planned}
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
