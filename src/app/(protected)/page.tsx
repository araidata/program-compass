import { Suspense } from "react";
import { OverviewSkeleton } from "@/components/overview/overview-skeleton";
import Link from "next/link";
import { db } from "@/lib/server/db";
import { captureDataset, readPageCycle } from "@/lib/server/snapshots";
import { MethodProvider } from "@/components/planning/method-provider";
import {
  parsePillar,
  pillars,
  withScope,
  withCycle,
  PILLAR_PARAM,
} from "@/lib/pillars";
import { PageHeader } from "@/components/page-header";
import { requirePage } from "@/lib/server/access";
import { loadCapabilities } from "@/lib/server/capabilities";
import { SchemaPending } from "@/components/schema-pending";
import { Section } from "@/components/ui/section";
import { Metric, MetricStrip, ProgressBar } from "@/components/ui/metric";
import { EmptyState } from "@/components/ui/states";
import { MaturityBar } from "@/components/analytics/visuals";
import {
  buildPresentation,
  readableDate,
} from "@/lib/domain/report-presentation";
import { alignmentSummary } from "@/lib/domain/alignment";
import {
  AlignmentTable,
  DeficiencyList,
  GroupMaturity,
  InvestmentOutlook,
  MilestoneList,
  RoadmapStrip,
  StaffingOutlook,
  TrajectoryOutlook,
  type AlignmentRow,
  type Deficiency,
  type Milestone,
} from "@/components/overview/overview-sections";
import {
  byGroup,
  byPillar,
  gap,
  reviewStatus,
  summarize,
  type CapabilityView,
} from "@/lib/domain/capabilities";

const HIGH = new Set(["High", "Critical"]);

/** Existing "needs attention" ranking: deficient first, then overdue, unrated, unowned. */
function attention(items: CapabilityView[], now: Date): Deficiency[] {
  const list: (Deficiency & { rank: number; weight: number })[] = [];
  for (const item of items) {
    if (!item.applicable) continue;
    const review = reviewStatus(item, now);
    const itemGap = gap(item) ?? 0;
    const exposure = HIGH.has(item.riskExposure ?? "") ? 1 : 0;
    if (item.currentLevel != null && item.currentLevel <= 2 && itemGap > 0)
      list.push({
        item,
        reason: `Level ${item.currentLevel} · ${itemGap} below target`,
        tone: "critical",
        rank: 0,
        weight: -(itemGap * 2 + exposure),
      });
    else if (review === "overdue")
      list.push({
        item,
        reason: "Review overdue",
        tone: "critical",
        rank: 1,
        weight: 0,
      });
    else if (item.currentLevel == null)
      list.push({
        item,
        reason: "Not assessed",
        tone: "caution",
        rank: 2,
        weight: 0,
      });
    else if (!item.ownerPersonId && !item.accountableFunctionId)
      list.push({
        item,
        reason: "No accountable owner",
        tone: "caution",
        rank: 3,
        weight: 0,
      });
  }
  return list
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.weight - b.weight ||
        a.item.code.localeCompare(b.item.code),
    )
    .slice(0, 8);
}

export default async function Overview({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePage();
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <OverviewContent searchParams={searchParams} />
    </Suspense>
  );
}

async function OverviewContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const search = await searchParams;
  const cycle = await readPageCycle(
    typeof search.cycle === "string" ? search.cycle : undefined,
  );
  const raw = search[PILLAR_PARAM];
  const scope = parsePillar(typeof raw === "string" ? raw : null);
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
  const all = loaded ?? [];
  const items = scope
    ? all.filter((item) => item.pillarKeys.includes(scope.id))
    : all;
  const summary = summarize(items, now);
  const href = (path: string) =>
    withCycle(withScope(path, scope), cycle?.id ?? null);
  const capabilities = (query = "") =>
    href(`/capabilities${query ? `?${query}` : ""}`);
  const highExposure = items.filter(
    (i) => i.applicable && HIGH.has(i.riskExposure ?? ""),
  ).length;

  const scenario = data?.finance?.rows.find(
    (r) => r.kind === "scenario" && r.values.active,
  );
  const model = data
    ? buildPresentation(data, {
        scope: scope?.id ?? null,
        pack: "executive",
        year: data.methods.values.planStartYear,
        scenarioId: scenario?.id ?? null,
      })
    : null;

  const horizon = new Date(now.getTime() + 180 * 86400000)
    .toISOString()
    .slice(0, 10);
  const today = now.toISOString().slice(0, 10);
  const milestones: Milestone[] = [
    ...items
      .filter(
        (i) =>
          i.targetDate &&
          i.targetDate.slice(0, 10) >= today &&
          i.targetDate.slice(0, 10) <= horizon,
      )
      .map((i) => ({
        date: i.targetDate!.slice(0, 10),
        label: `${i.code} ${i.name}`,
        detail: `Capability target date · target level ${i.targetLevel ?? "not set"}`,
        href: capabilities(`topic=${i.id}`),
      })),
    ...(model?.priorities ?? [])
      .filter(
        (p) =>
          p.end && p.end.slice(0, 10) >= today && p.end.slice(0, 10) <= horizon,
      )
      .map((p) => ({
        date: p.end!.slice(0, 10),
        label: p.title,
        detail: `Initiative end · ${p.owner}`,
        href: href(p.href),
      })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 6);

  const ids = new Set(items.map((c) => c.id));
  const alignment: AlignmentRow[] =
    data?.alignment?.frameworks.map((f) => {
      const source = data.alignment!;
      const filtered = {
        ...source,
        requirements: scope
          ? source.requirements.filter((r) =>
              r.values.capabilityIds.some((id) => ids.has(id)),
            )
          : source.requirements,
      };
      const s = alignmentSummary(
        filtered,
        data.capabilities,
        data.methods,
        f.id,
        source.requirements,
      );
      return {
        id: f.id,
        name: `${f.name} ${f.version}`,
        covered: s.covered,
        applicable: s.applicable,
        unknown: s.unknown,
        unmapped: s.unmapped,
        href: href(`/compliance?framework=${f.id}`),
      };
    }) ?? [];

  const name = data?.assessmentName ?? null;
  const meta = [
    name,
    cycle
      ? `Captured cycle · ${readableDate(cycle.createdAt.toISOString())}`
      : "Current assessment",
    `${summary.assessed} of ${summary.applicable} capabilities assessed`,
  ]
    .filter(Boolean)
    .join(" · ");

  const content = (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        title="Overview"
        meta={meta}
        actions={
          <>
            <Link
              href={href("/reports")}
              className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-dense font-medium text-foreground transition-colors hover:bg-hover"
            >
              Board brief
            </Link>
            {cycle ? null : (
              <Link
                href={href("/roadmap/plan?view=builder&step=1&scenario=new")}
                className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-dense font-medium text-foreground transition-colors hover:bg-hover"
              >
                Create three-year plan
              </Link>
            )}
            <Link
              href={capabilities()}
              className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-dense font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              Assess capabilities
            </Link>
          </>
        }
      />

      {loaded == null ? (
        <SchemaPending />
      ) : summary.assessed === 0 ? (
        <EmptyState
          className="rounded-lg border bg-card"
          title="No assessments recorded yet"
          description="Rate current and target maturity for each capability to see position, gaps and the plan here. Figures are never estimated."
          action={
            <Link
              href={capabilities()}
              className="text-dense font-medium text-link hover:underline"
            >
              Start the assessment in Capabilities
            </Link>
          }
        />
      ) : (
        <div className="space-y-10">
          <section
            aria-label="Program position"
            className="rounded-lg border bg-card px-5"
          >
            <MetricStrip columns={4}>
              <Metric
                label="Program maturity"
                value={summary.averageCurrent?.toFixed(1) ?? "—"}
                unit={
                  summary.averageTarget != null
                    ? `→ ${summary.averageTarget.toFixed(1)} target`
                    : "no targets set"
                }
                href={capabilities("view=analysis")}
              >
                <MaturityBar
                  current={summary.averageCurrent}
                  target={summary.averageTarget}
                  size="sm"
                />
              </Metric>
              <Metric
                label="Assessed"
                value={summary.assessed}
                unit={`of ${summary.applicable}`}
                detail={
                  summary.unassessed
                    ? `${summary.unassessed} not yet assessed`
                    : "All capabilities rated"
                }
                href={capabilities("filter=unassessed")}
              >
                <ProgressBar
                  value={summary.assessed}
                  max={summary.applicable}
                  label="Assessment coverage"
                />
              </Metric>
              <Metric
                label="Below target"
                value={summary.belowTarget}
                unit="capabilities"
                detail={`${summary.levelsToClose} maturity levels to close`}
                href={capabilities("view=gaps&filter=below")}
              />
              <Metric
                label="High or critical exposure"
                value={highExposure}
                unit="capabilities"
                detail={`${summary.reviewOverdue} reviews overdue · ${summary.noOwner} without owner`}
                href={capabilities("view=gaps")}
              />
            </MetricStrip>
          </section>

          <div className="grid gap-8 min-[1440px]:grid-cols-5">
            <Section
              title="Maturity by group"
              description="Average current against target per function. Select a function to review it."
              className="min-[1440px]:col-span-3"
              surface
              bodyClassName="px-5 py-4"
            >
              <GroupMaturity
                groups={byGroup(items)}
                href={(g) => capabilities(`group=${g.key}`)}
              />
            </Section>
            <Section
              title="Most significant deficiencies"
              description="Ranked by deficiency, gap and exposure."
              className="min-[1440px]:col-span-2"
              actions={
                <Link
                  href={capabilities("view=gaps")}
                  className="text-link hover:underline"
                >
                  All gaps
                </Link>
              }
              surface
              bodyClassName="px-5 py-2"
            >
              <DeficiencyList
                entries={attention(items, now)}
                href={(item) => capabilities(`topic=${item.id}`)}
              />
            </Section>
          </div>

          {model && data ? (
            <>
              <Section
                title="Planning workflow"
                description={
                  model.threeYearGaps.length
                    ? `What the plan does about it · ${model.threeYearGaps.length} capabilit${model.threeYearGaps.length === 1 ? "y remains" : "ies remain"} below target after year three of the plan.`
                    : "What the plan does about it · initiatives scheduled over the next three years."
                }
                actions={
                  <Link
                    href={href("/roadmap")}
                    className="text-link hover:underline"
                  >
                    Open roadmap
                  </Link>
                }
                surface
                bodyClassName="px-5 py-4"
              >
                <RoadmapStrip model={model} href={href} />
              </Section>

              <div className="grid gap-8 xl:grid-cols-2">
                <Section
                  title="Investment"
                  description={
                    model.hasCosts
                      ? `${model.title} · baseline and incremental, ${model.currency}`
                      : "Five-year funding outlook"
                  }
                  actions={
                    <Link
                      href={href("/roadmap/plan")}
                      className="text-link hover:underline"
                    >
                      Funding plan
                    </Link>
                  }
                  surface
                  bodyClassName="px-5 py-4"
                >
                  <InvestmentOutlook model={model} />
                </Section>
                <Section
                  title="Staffing"
                  description="Authorized positions and proposed additions by start year"
                  actions={
                    <Link
                      href={href("/workforce")}
                      className="text-link hover:underline"
                    >
                      Workforce
                    </Link>
                  }
                  surface
                  bodyClassName="px-5 py-4"
                >
                  <StaffingOutlook
                    workforce={data.workforce}
                    scopeKey={scope?.id ?? null}
                    startYear={model.startYear}
                  />
                </Section>
              </div>

              <div className="grid gap-8 min-[1440px]:grid-cols-5">
                <Section
                  title="Maturity trajectory"
                  description="Are we progressing toward target?"
                  className="min-[1440px]:col-span-3"
                  surface
                  bodyClassName="px-5 py-4"
                >
                  <TrajectoryOutlook model={model} />
                </Section>
                <Section
                  title="Upcoming milestones"
                  description="Next 180 days"
                  className="min-[1440px]:col-span-2"
                  surface
                  bodyClassName="px-5 py-2"
                >
                  <MilestoneList items={milestones} />
                </Section>
              </div>
            </>
          ) : (
            <Section
              title="Planning workflow"
              surface
              bodyClassName="px-5 py-4"
            >
              <p className="text-dense text-muted-foreground">
                This cycle did not capture the connected planning modules. Live
                data was not substituted.
              </p>
            </Section>
          )}

          {scope ? null : (
            <Section
              title="Maturity by pillar"
              description="Shared capabilities count once in each pillar they involve."
              surface
              bodyClassName="px-5 py-4"
            >
              <GroupMaturity
                groups={byPillar(
                  items,
                  pillars.map((p) => ({ key: p.id, name: p.name })),
                )}
                href={(g) =>
                  withCycle(
                    withScope(
                      "/capabilities",
                      pillars.find((p) => p.id === g.key) ?? null,
                    ),
                    cycle?.id ?? null,
                  )
                }
                pillarLabels
              />
            </Section>
          )}

          {alignment.length ? (
            <Section
              title="Regulatory alignment"
              description="Indicative coverage from capability mappings. This is not verified compliance."
              surface
              bodyClassName="px-5 py-2"
            >
              <AlignmentTable rows={alignment} />
            </Section>
          ) : null}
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
