"use client";
import type { SnapshotDataset } from "@/lib/server/snapshots";
import { buildPresentation } from "@/lib/domain/report-presentation";
import {
  InvestmentChart,
  InitiativeTimeline,
  TrajectoryChart,
  ChartEmpty,
} from "@/components/analytics/decision-charts";
import { ScopedLink } from "@/components/scoped-link";

export function DecisionOverview({
  data,
  scope,
}: {
  data: SnapshotDataset;
  scope: string | null;
}) {
  const scenario = data.finance?.rows.find(
    (r) => r.kind === "scenario" && r.values.active,
  );
  const model = buildPresentation(data, {
    scope,
    pack: "executive",
    year: data.methods.values.planStartYear,
    scenarioId: scenario?.id ?? null,
  });
  return (
    <section aria-label="Investment and delivery outlook" className="space-y-6">
      <div className="decision-grid">
        <section className="decision-panel">
          <header>
            <div>
              <p className="executive-kicker">Investment outlook</p>
              <h2 className="mt-2">What the plan needs</h2>
            </div>
            <ScopedLink
              href={scenario ? `/reports?scenario=${scenario.id}` : "/reports"}
              className="text-sm text-link"
            >
              View board report
            </ScopedLink>
          </header>
          {model.hasCosts ? (
            <InvestmentChart years={model.annual} currency={model.currency} />
          ) : (
            <ChartEmpty>
              No sourced funding scenario yet. Create a three-year plan to
              compare investment with funding limits.
            </ChartEmpty>
          )}
        </section>
        <section className="decision-panel">
          <header>
            <div>
              <p className="executive-kicker">Expected improvement</p>
              <h2 className="mt-2">Where investment takes the program</h2>
            </div>
          </header>
          <TrajectoryChart model={model} />
        </section>
      </div>
      {model.priorities.length > 0 && (
        <section className="decision-panel">
          <header>
            <div>
              <p className="executive-kicker">Delivery commitments</p>
              <h2 className="mt-2">The next three years</h2>
            </div>
            <ScopedLink href="/roadmap" className="text-sm text-link">
              Explore roadmap
            </ScopedLink>
          </header>
          <InitiativeTimeline model={model} />
        </section>
      )}
    </section>
  );
}
