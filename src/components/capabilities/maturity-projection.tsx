"use client";
import { useEffect, useState } from "react";
import type { PlanningData } from "@/lib/domain/planning";
import type { CapabilityView } from "@/lib/domain/capabilities";
import type { FinanceData } from "@/lib/domain/finance";
import type { WorkforceData } from "@/lib/domain/workforce";
import { plannedMaturity } from "@/lib/domain/maturity-projection";
import { buildImprovementPlan } from "@/lib/domain/improvement-plan";
import { fiscalYearPeriod } from "@/lib/domain/improvements";
import { useMethods } from "@/components/planning/method-provider";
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
  const methods = useMethods();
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
  const selected = scenarios.find((r) => r.id === scenarioId);
  let projection = null;
  let projectionError = "";
  try {
    if (!scenarioId && planning) {
      if (historical) projection = historical.dataset?.plannedMaturity ?? null;
      else {
        const plan = buildImprovementPlan(
          planning,
          workforce ?? null,
          methods,
          new Date().toISOString().slice(0, 10),
        );
        projection = plannedMaturity(
          [item],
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
        );
      }
    }
    if (selected && finance && workforce && planning)
      projection = historical
        ? (historical.dataset?.scenarioSchedules?.[selected.id]?.maturity ??
          null)
        : scenarioSchedule(
            finance,
            planning,
            workforce,
            [item],
            selected,
            undefined,
            new Date().toISOString().slice(0, 10),
          ).maturity;
  } catch (e) {
    projectionError =
      e instanceof Error ? e.message : "Projection inputs unavailable";
  }
  return (
    <div className="space-y-3">
      {(error || projectionError) && (
        <InlineNotice tone="caution">{error || projectionError}</InlineNotice>
      )}
      {planning ? (
        <>
          <label className="block text-meta">
            Maturity planning scenario
            <select
              aria-label="Maturity planning scenario"
              className="form-input mt-1"
              value={scenarioId}
              onChange={(e) => setScenarioId(e.target.value)}
            >
              <option value="">Intended portfolio outcomes</option>
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {String(s.values.title)}
                </option>
              ))}
            </select>
          </label>
          <MaturityResults
            projection={projection}
            capabilityId={item.id}
            title={
              scenarioId ? "Scenario Maturity" : "Intended portfolio maturity"
            }
          />
        </>
      ) : (
        <InlineNotice>
          {finance
            ? "Maturity planning inputs unavailable."
            : "Loading maturity planning inputs…"}
        </InlineNotice>
      )}
    </div>
  );
}
