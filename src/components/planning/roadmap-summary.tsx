"use client";
import { compactNumber } from "@/lib/domain/roadmap-layout";
import { Metric, MetricStrip } from "@/components/ui/metric";
import type { RoadmapItem } from "./roadmap-model";

/** Historical gap-view contract; no automated projection is shown on Roadmap. */
export type CoverageTotals = {
  basis?: "scenario" | "intended";
  openLevels: number;
  approvedLevels: number;
  potentialLevels: number;
  capabilities: number;
  horizonYear: number;
};

/** Strategy summary: selected work and its estimated implementation effort. */
export function RoadmapSummary({ items }: { items: RoadmapItem[] }) {
  const estimated = items.filter((item) => item.hours != null);
  const hours = estimated.reduce((sum, item) => sum + item.hours!, 0);
  const missing = items.length - estimated.length;
  return (
    <MetricStrip columns={2} className="print-hidden">
      <Metric label="Improvements" value={items.length} />
      <Metric
        label="Implementation effort"
        value={
          estimated.length ? `${compactNumber(hours)} hours` : "Not estimated"
        }
        detail={
          missing
            ? `Known subtotal - ${missing} estimates to refine`
            : "Estimated implementation work"
        }
      />
    </MetricStrip>
  );
}
