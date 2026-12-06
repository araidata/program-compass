"use client";
import { useEffect, useState } from "react";
import type { PlanningData } from "@/lib/domain/planning";
import type { CapabilityView } from "@/lib/domain/capabilities";
import type { FinanceData } from "@/lib/domain/finance";
import type { WorkforceData } from "@/lib/domain/workforce";
import { scenarioSchedule } from "@/lib/domain/scenario-schedule";
import { useHistorical } from "@/components/planning/historical-provider";
import { MaturityResults } from "@/components/planning/maturity-results";
import { InlineNotice } from "@/components/ui/states";
export function CapabilityMaturityProjection({
  item,
  planning,
}: {
  item: CapabilityView;
  planning: PlanningData | null;
}) {
  const historical = useHistorical();
  const [source, setSource] = useState<{
      finance: FinanceData;
      workforce: WorkforceData;
    } | null>(null),
    [scenarioId, setScenarioId] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    if (historical) return;
    let active = true;
    Promise.all([
      fetch("/api/finance", { cache: "no-store" }),
      fetch("/api/workforce", { cache: "no-store" }),
    ])
      .then(async (responses) => {
        if (responses.some((r) => !r.ok))
          throw new Error("Scenario projection inputs unavailable");
        const [f, w] = await Promise.all(responses.map((r) => r.json()));
        if (active) setSource({ finance: f.data, workforce: w.data });
      })
      .catch((e) => {
        if (active) setError(String(e.message));
      });
    return () => {
      active = false;
    };
  }, [historical]);
  const finance = historical ? historical.dataset?.finance : source?.finance,
    workforce = historical ? historical.dataset?.workforce : source?.workforce;
  const scenarios = finance?.rows.filter((r) => r.kind === "scenario") ?? [];
  const selected =
    scenarios.find((r) => r.id === scenarioId) ??
    scenarios.find((r) => r.values.isDefault) ??
    scenarios[0];
  let projection = null;
  let projectionError = "";
  try {
    if (selected && finance && workforce && planning)
      projection = historical
        ? (historical.dataset?.scenarioSchedules?.[selected.id]?.maturity ??
          null)
        : scenarioSchedule(finance, planning, workforce, [item], selected)
            .maturity;
  } catch (e) {
    projectionError =
      e instanceof Error ? e.message : "Projection inputs unavailable";
  }
  return (
    <div className="space-y-3">
      {(error || projectionError) && (
        <InlineNotice tone="caution">{error || projectionError}</InlineNotice>
      )}
      {selected ? (
        <>
          <label className="block text-meta">
            Maturity planning scenario
            <select
              aria-label="Maturity planning scenario"
              className="form-input mt-1"
              value={selected.id}
              onChange={(e) => setScenarioId(e.target.value)}
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {String(s.values.title)}
                </option>
              ))}
            </select>
          </label>
          <MaturityResults projection={projection} capabilityId={item.id} />
        </>
      ) : (
        <InlineNotice>
          {finance
            ? "Create a Planning & Funding scenario to evaluate maturity advancement against feasible schedules."
            : "Loading maturity planning inputs…"}
        </InlineNotice>
      )}
    </div>
  );
}
