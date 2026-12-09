import { Suspense } from "react";
import Link from "next/link";
import { OverviewSkeleton } from "@/components/overview/overview-skeleton";
import { db } from "@/lib/server/db";
import { captureDataset, readPageCycle } from "@/lib/server/snapshots";
import { MethodProvider } from "@/components/planning/method-provider";
import {
  capturedScopeOptions,
  parsePillar,
  withScope,
  withCycle,
  PILLAR_PARAM,
} from "@/lib/pillars";
import { PageHeader } from "@/components/page-header";
import { requirePage } from "@/lib/server/access";
import { loadCapabilities } from "@/lib/server/capabilities";
import { SchemaPending } from "@/components/schema-pending";
import { Section } from "@/components/ui/section";
import { EmptyState } from "@/components/ui/states";
import { readableDate } from "@/lib/domain/report-presentation";
import { executiveReport } from "@/lib/domain/executive-report";
import { summarize } from "@/lib/domain/capabilities";
import type { PlanningRow } from "@/lib/domain/planning";
import { initiativeInScope } from "@/lib/domain/context";
import {
  DecisionList,
  ExposureWatchlist,
  ObjectivesTable,
  Panel,
  StatusStrip,
  UpcomingList,
  type Decision,
  type ObjectiveRow,
  type Tone,
  type Upcoming,
  type WatchRow,
} from "@/components/overview/command-sections";

const RANK: Record<string, number> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
};
const rank = (v?: string) => RANK[v ?? ""] ?? 4;
const INACTIVE = new Set(["completed", "cancelled", "deferred"]);
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const end = (r: PlanningRow) =>
  typeof r.values.endDate === "string" ? r.values.endDate.slice(0, 10) : null;

/** Existing outlook and delivery-health rules, mapped to display tone only. */
function outlookOf(
  outlook: string,
  health: string,
): { label: string; tone: Tone } {
  if (health === "Blocked" || health === "Overdue")
    return { label: health, tone: "critical" };
  if (outlook === "Outcome confirmed")
    return { label: outlook, tone: "positive" };
  if (outlook.startsWith("Supporting delivery"))
    return { label: "On track · outcome to confirm", tone: "positive" };
  if (outlook.startsWith("At risk"))
    return { label: "At risk · after target", tone: "critical" };
  if (outlook === "Deferred") return { label: outlook, tone: "neutral" };
  return { label: outlook, tone: "caution" };
}

export default async function Command({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePage();
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <CommandContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CommandContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const search = await searchParams;
  const cycle = await readPageCycle(
    typeof search.cycle === "string" ? search.cycle : undefined,
  );
  const raw = search[PILLAR_PARAM];
  const now = cycle ? cycle.createdAt : new Date();
  const loaded = cycle ? cycle.capabilities : await loadCapabilities();
  const data = cycle
    ? cycle.dataset
    : loaded
      ? await db().$transaction((tx) => captureDataset(tx), {
          isolationLevel: "RepeatableRead",
          timeout: 60000,
          maxWait: 10000,
        })
      : null;
  let scope;
  try {
    scope = parsePillar(
      typeof raw === "string" ? raw : null,
      capturedScopeOptions(data),
    );
  } catch {
    return (
      <p role="alert" className="py-6 text-dense">
        Unknown pillar scope. Choose a saved scope in the header to continue.
      </p>
    );
  }
  const all = loaded ?? [];
  const items = scope
    ? all.filter((item) => item.pillarKeys.includes(scope.id))
    : all;
  const applicable = items.filter((i) => i.applicable);
  const summary = summarize(items, now);
  const href = (path: string) =>
    withCycle(withScope(path, scope), cycle?.id ?? null);
  const capabilities = (query = "") =>
    href(`/capabilities${query ? `?${query}` : ""}`);
  const today = now.toISOString().slice(0, 10);

  const startYear = data?.methods.values.planStartYear ?? now.getFullYear();
  const report = data
    ? executiveReport(data, {
        scope: scope?.id ?? null,
        // Command shows the authoritative enterprise plan; scenarios are compared on Roadmap.
        scenarioId: null,
        horizon: 3,
        year: startYear,
      })
    : null;

  const work = (data?.planning?.rows ?? []).filter(
    (r) => r.kind === "initiative" && !INACTIVE.has(String(r.values.status)),
  );
  const scopedWork = work.filter((row) =>
    initiativeInScope(row, data?.planning, scope?.id ?? null),
  );
  const nextWork = (capabilityId: string) =>
    work
      .filter((r) => ids(r.values.capabilityIds).includes(capabilityId))
      .sort((a, b) => (end(a) ?? "9999").localeCompare(end(b) ?? "9999"))[0];

  const exposed = applicable
    .filter((i) => rank(i.riskExposure) <= 1)
    .sort(
      (a, b) =>
        rank(a.riskExposure) - rank(b.riskExposure) ||
        (b.targetLevel ?? 0) -
          (b.currentLevel ?? 0) -
          ((a.targetLevel ?? 0) - (a.currentLevel ?? 0)) ||
        a.code.localeCompare(b.code),
    );
  const watch: WatchRow[] = exposed.map((item) => {
    const next = nextWork(item.id);
    return {
      item,
      nextWork: next
        ? { title: String(next.values.title), end: end(next) }
        : null,
      href: capabilities(`topic=${item.id}`),
    };
  });
  const unplanned = watch.filter((w) => !w.nextWork).length;

  const positions = new Map(
    (data?.context?.positions ?? []).map((p) => [p.id, p.title]),
  );
  const objectives: ObjectiveRow[] = (report?.objectives ?? [])
    .map(({ objective: o, delivery, outlook, date }) => {
      const shown = outlookOf(outlook, delivery.health);
      const targetPeriod = o.targetPeriod ? ` · target ${o.targetPeriod}` : "";
      return {
        id: o.id,
        title: o.title,
        owner: o.responsibleTeamId
          ? (data?.planning?.options.teams?.find(
              (team) => team.id === o.responsibleTeamId,
            )?.label ?? "Unknown responsible team")
          : null,
        targetPeriod: o.targetPeriod ?? null,
        priority: o.priority,
        capabilities: delivery.capabilityIds.length,
        completed: delivery.completed,
        total: delivery.total,
        outlook: shown.label,
        tone: shown.tone,
        detail: date ? `Completes ${readableDate(date)}${targetPeriod}` : null,
        href: href(`/objectives?search=${encodeURIComponent(o.title)}`),
      };
    })
    .sort(
      (a, b) =>
        // Priority 5 is highest; unset sorts last.
        (b.priority ?? 0) - (a.priority ?? 0) || a.title.localeCompare(b.title),
    );

  const undated = scopedWork.filter((r) => !end(r)).length;
  const decisions: Decision[] = [
    {
      label: "High exposure with nothing planned",
      count: unplanned,
      detail: "High or critical exposure and no active initiative linked",
      tone: "critical" as Tone,
      href: capabilities("filter=exposure&sort=exposure"),
    },
    {
      label: "Initiatives without an end date",
      count: undated,
      detail: "Cannot be scheduled against capacity or budget",
      tone: "caution" as Tone,
      href: href("/roadmap"),
    },
    {
      label: "Reviews overdue",
      count: summary.reviewOverdue,
      detail: "Assessment older than the review cadence",
      tone: "caution" as Tone,
      href: capabilities(),
    },
    {
      label: "Domains not assessed",
      count: summary.unassessed,
      detail: "Not assessed is tracked separately from Level 0",
      tone: "neutral" as Tone,
      href: capabilities("filter=unassessed"),
    },
  ].filter((d) => d.count > 0);

  const horizon = new Date(now.getTime() + 90 * 86400000)
    .toISOString()
    .slice(0, 10);
  const within = (d: string | null) => !!d && d >= today && d <= horizon;
  const upcoming: Upcoming[] = [
    ...applicable
      .filter((i) => within(i.targetDate?.slice(0, 10) ?? null))
      .map((i) => ({
        date: i.targetDate!.slice(0, 10),
        label: i.name,
        detail: "Domain target date",
        href: capabilities(`topic=${i.id}`),
      })),
    ...scopedWork
      .filter((r) => within(end(r)))
      .map((r) => ({
        date: end(r)!,
        label: String(r.values.title),
        detail: `Initiative ends · ${positions.get(String(r.values.ownerId)) ?? "no owner position"}`,
        href: href(
          `/roadmap?search=${encodeURIComponent(String(r.values.title))}`,
        ),
      })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 8);

  const projected = report?.projection ? report.capabilities.length : 0;
  const meta = [
    data?.assessmentName ?? null,
    cycle
      ? `Captured cycle · ${readableDate(cycle.createdAt.toISOString())}`
      : "Current assessment",
    `${summary.assessed} of ${summary.applicable} domains assessed`,
  ]
    .filter(Boolean)
    .join(" · ");
  const linkClass = "text-link hover:underline";

  const content = (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        title="Command"
        meta={meta}
        actions={
          <>
            <Link
              href={href("/reports")}
              className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-dense font-medium text-foreground transition-colors hover:bg-hover"
            >
              Board brief
            </Link>
            <Link
              href={capabilities()}
              className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-dense font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              Assess domains
            </Link>
          </>
        }
      />

      {loaded == null ? (
        <SchemaPending />
      ) : summary.assessed === 0 &&
        scopedWork.length === 0 &&
        objectives.length === 0 ? (
        <div className="space-y-5">
          <EmptyState
            className="rounded-lg border bg-card"
            title="No assessments recorded yet"
            description="Rate current and target maturity for each domain to see position, gaps and the plan here. Figures are never estimated."
            action={
              <Link
                href={capabilities()}
                className="text-dense font-medium text-link hover:underline"
              >
                Start the assessment in Domains
              </Link>
            }
          />
          <Section title="Planning workflow" surface bodyClassName="px-5 py-4">
            <p className="text-dense text-muted-foreground">
              Start with a domain assessment, record its deficiencies and
              initiatives, then use position capacity and costs to plan delivery
              and funding.
            </p>
            <Link
              href={href("/guide")}
              className="mt-2 inline-block text-dense text-link hover:underline"
            >
              Open the planning guide
            </Link>
          </Section>
        </div>
      ) : (
        <div className="space-y-5">
          <StatusStrip
            cells={[
              {
                label: "Program maturity",
                value: summary.averageCurrent?.toFixed(1) ?? "—",
                unit:
                  summary.averageTarget != null
                    ? `→ ${summary.averageTarget.toFixed(1)} target`
                    : "no targets set",
                bar: {
                  current: summary.averageCurrent,
                  target: summary.averageTarget,
                },
                href: capabilities("view=analysis"),
              },
              {
                label: "Below target",
                value: summary.belowTarget,
                unit: `of ${summary.assessed}`,
                detail: `${summary.levelsToClose} maturity levels to close`,
                href: capabilities("view=gaps&filter=below"),
              },
              {
                label: "High or critical exposure",
                value: exposed.length,
                unit: "capabilities",
                detail: unplanned
                  ? `${unplanned} with nothing planned`
                  : "All have planned work",
                tone: unplanned ? "critical" : "neutral",
                href: capabilities("filter=exposure&sort=exposure"),
              },
              {
                label: `At target by FY${startYear + 2}`,
                value: report?.projection ? report.targetCount : "—",
                unit: report?.projection
                  ? `of ${projected} projected`
                  : "projection unavailable",
                detail: "From the authoritative enterprise plan",
                href: href("/roadmap"),
              },
              {
                label: "Assessed",
                value: summary.assessed,
                unit: `of ${summary.applicable}`,
                detail: summary.unassessed
                  ? `${summary.unassessed} not yet assessed`
                  : "All domains rated",
                href: capabilities("filter=unassessed"),
              },
            ]}
          />

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="min-w-0 space-y-5">
              <Panel
                title="Strategic objectives"
                description="Outlook uses delivery health and the scheduled completion of directly linked initiatives."
                actions={
                  <Link href={href("/objectives")} className={linkClass}>
                    Open Strategy
                  </Link>
                }
              >
                {objectives.length ? (
                  <ObjectivesTable rows={objectives} />
                ) : (
                  <EmptyState
                    title="No strategic objectives yet"
                    description="Define the business outcomes the program serves, assign an accountable position, and link domains. Their outlook appears here."
                    action={
                      <Link
                        href={href("/objectives")}
                        className="text-dense font-medium text-link hover:underline"
                      >
                        Define objectives in Strategy
                      </Link>
                    }
                  />
                )}
              </Panel>
              <Panel
                title="Exposure watchlist"
                description="High and critical exposure, ordered by exposure then planning priority."
                actions={
                  <Link
                    href={capabilities("filter=exposure&sort=exposure")}
                    className={linkClass}
                  >
                    All domains
                  </Link>
                }
              >
                {watch.length ? (
                  <ExposureWatchlist rows={watch.slice(0, 10)} />
                ) : (
                  <p className="px-5 py-4 text-dense text-muted-foreground">
                    No domain is rated High or Critical exposure.
                  </p>
                )}
              </Panel>
            </div>
            <div className="min-w-0 space-y-5">
              <Panel title="Needs your decision">
                <DecisionList items={decisions} />
              </Panel>
              <Panel
                title="Next 90 days"
                actions={
                  <Link href={href("/roadmap")} className={linkClass}>
                    Roadmap
                  </Link>
                }
              >
                <UpcomingList items={upcoming} />
              </Panel>
            </div>
          </div>
        </div>
      )}
    </div>
  );
  return cycle ? (
    <MethodProvider methods={cycle.methods}>{content}</MethodProvider>
  ) : (
    content
  );
}
