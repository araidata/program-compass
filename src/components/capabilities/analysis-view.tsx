"use client";

import { Panel } from "@/components/analytics/stat";
import {
  DistributionChart,
  GroupProfile,
  TopicList,
} from "@/components/analytics/capability-charts";
import { useScopeOptions } from "@/components/use-scope";
import {
  byGroup,
  byPillar,
  deficiencies,
  distribution,
  strengths,
  weaknesses,
  type CapabilityView,
} from "@/lib/domain/capabilities";

export function AnalysisView({
  items,
  enterprise,
  onOpen,
}: {
  items: CapabilityView[];
  enterprise: boolean;
  onOpen: (id: string) => void;
}) {
  const pillars = useScopeOptions();
  const link = { onOpen };
  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-5">
        <Panel
          title="Maturity by group"
          description="Average current and target per reference display group. Unassessed topics are excluded from averages."
          className="xl:col-span-3"
        >
          <GroupProfile groups={byGroup(items)} link={link} />
        </Panel>
        <Panel
          title="Distribution"
          description="Topics per level, current against target."
          className="xl:col-span-2"
        >
          <DistributionChart distribution={distribution(items)} />
        </Panel>
      </div>
      {enterprise ? (
        <Panel
          title="Maturity by pillar"
          description="A topic shared by several pillars counts once in each pillar and once in enterprise totals."
        >
          <GroupProfile
            groups={byPillar(
              items,
              pillars.map((pillar) => ({ key: pillar.id, name: pillar.name })),
            )}
            link={link}
            pillarLabels
          />
        </Panel>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title="Strengths"
          description="At or above target, strongest first."
        >
          <TopicList
            items={strengths(items)}
            link={link}
            metric="level"
            empty="No topic meets its target yet."
          />
        </Panel>
        <Panel title="Largest gaps" description="Furthest below target.">
          <TopicList
            items={weaknesses(items)}
            link={link}
            metric="gap"
            empty="No topic is below target."
          />
        </Panel>
        <Panel
          title="Deficiencies"
          description="Assessed from 0 Nonexistent through 2 Developing."
        >
          <TopicList
            items={deficiencies(items)}
            link={link}
            metric="level"
            empty="No topic is assessed below level 3."
          />
        </Panel>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Averages are unweighted means of assessed, applicable topics. The
        maturity scale is owner-approved; review cadence remains configurable
        (see CALCULATION_METHODOLOGY.md). Maturity is not a compliance
        determination.
      </p>
    </div>
  );
}
