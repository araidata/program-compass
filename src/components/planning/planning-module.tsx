import { Suspense } from "react";
import { requirePage } from "@/lib/server/access";
import { loadPlanning } from "@/lib/server/planning";
import { readPageCycle } from "@/lib/server/snapshots";
import { loadWorkforce } from "@/lib/server/workforce";
import { loadMethods } from "@/lib/server/methods";
import { PageHeader } from "@/components/page-header";
import { PlanningWorkspace } from "./planning-workspace";
import { MethodProvider } from "./method-provider";
import { HistoricalProvider } from "./historical-provider";
import { HistoricalUnavailable } from "./historical-notice";
import { permits } from "@/lib/permissions";
import type { PlanningKind } from "@/lib/domain/planning";
import { loadFinance } from "@/lib/server/finance";
import { loadCapabilities } from "@/lib/server/capabilities";
import {
  computeBaseSchedule,
  scheduleInputs,
  viewKind,
  type InitialSchedule,
} from "./initial-schedule";
export async function PlanningModule({
  searchParams,
  title,
  description,
  kinds,
  actions,
  footer,
  schedulingMode,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  title: string;
  description: string;
  kinds: PlanningKind[];
  actions?: React.ReactNode;
  /** "capacity" re-plans improvements by priority and team capacity. */
  schedulingMode?: "capacity";
  /** Live-only derived content shown below the workspace. */
  footer?: React.ReactNode;
}) {
  const user = await requirePage();
  const query = await searchParams;
  // Read like the browser's URLSearchParams: the first of repeated values.
  const params = {
    get: (key: string) => {
      const value = query[key];
      return (Array.isArray(value) ? value[0] : value) ?? null;
    },
  };
  const cycle = await readPageCycle(params.get("cycle") ?? undefined);
  const initiatives = kinds.includes("initiative");
  // Independent read-only loads run together (they were sequential).
  const [data, methods, workforce, finance, capabilities] = await Promise.all([
    cycle ? (cycle.dataset?.planning ?? null) : loadPlanning(),
    cycle?.methods ?? loadMethods(),
    !initiatives
      ? null
      : cycle
        ? (cycle.dataset?.workforce ?? null)
        : loadWorkforce(),
    !initiatives
      ? null
      : cycle
        ? (cycle.dataset?.finance ?? null)
        : loadFinance(),
    !initiatives ? [] : cycle ? cycle.capabilities : loadCapabilities(),
  ]);
  // The browser reuses this base schedule while its inputs are unchanged,
  // instead of repeating the same calculation when the page loads.
  let initialSchedule: InitialSchedule | null = null;
  if (!cycle && data && workforce && viewKind(kinds, params) === "initiative") {
    try {
      const inputs = scheduleInputs(data, workforce, methods.values, params);
      initialSchedule = {
        inputs,
        result: computeBaseSchedule(data, workforce, inputs),
      };
    } catch {
      // Leave it to the browser, exactly as before.
    }
  }
  const content = (
    <div>
      <PageHeader title={title} description={description} actions={actions} />
      {data ? (
        <Suspense>
          <PlanningWorkspace
            key={cycle?.id ?? "current"}
            initial={data}
            finance={finance}
            capabilities={capabilities ?? []}
            workforce={workforce}
            kinds={kinds}
            schedulingMode={schedulingMode}
            initialSchedule={initialSchedule}
            canEdit={!cycle && permits(user.role, "write")}
            now={cycle?.createdAt.toISOString() ?? new Date().toISOString()}
          />
        </Suspense>
      ) : (
        <HistoricalUnavailable />
      )}
      {!cycle && footer ? <Suspense>{footer}</Suspense> : null}
    </div>
  );
  return (
    <MethodProvider methods={methods}>
      {cycle ? (
        <HistoricalProvider cycleId={cycle.id} dataset={cycle.dataset}>
          {content}
        </HistoricalProvider>
      ) : (
        content
      )}
    </MethodProvider>
  );
}
