import { initiativeLaborInScope, resourceInScope } from "@/lib/domain/context";
import { DataTable, Th, Td } from "@/components/ui/table";
import { Section } from "@/components/ui/section";
import type { ImprovementPlan } from "@/lib/domain/improvements";
import type { PlanningData, PlanningRow } from "@/lib/domain/planning";
import {
  forecastLabels,
  improvementFromRow,
  parsePeriod,
  quarterLabel,
  readinessLabels,
  statusLabels,
  selectedTeamDemand,
} from "@/lib/domain/improvements";

const n = (v: number | null) =>
  v == null ? "Unknown" : Math.round(v).toLocaleString("en-US");
const tone: Record<string, string> = {
  scheduled: "text-positive",
  late: "text-caution",
};

/**
 * Program-wide outputs generated from improvement records: forecast timing,
 * team demand against improvement capacity and the staffing it implies.
 * Nothing here is entered directly.
 */
export function ImprovementForecast({
  plan,
  planning,
  selectedRows,
  planningStartYear,
  scope = null,
}: {
  plan: ImprovementPlan;
  planning: PlanningData;
  selectedRows: PlanningRow[];
  planningStartYear: number;
  scope?: string | null;
}) {
  const teamName = new Map(
    [
      ...(planning.options.teams ?? []),
      ...(planning.options.pillars ?? []).map((p) => ({
        id: `pillar:${p.id}`,
        label: `${p.label} (pillar positions)`,
      })),
    ].map((t) => [t.id, t.label.split(" · ").pop() ?? t.label]),
  );
  const capability = new Map(
    planning.options.capabilities.map((c) => [c.id, c.label]),
  );
  const improvements = selectedRows
    .filter((r) => r.kind === "initiative")
    .map((r) => ({ row: r, imp: improvementFromRow(r) }))
    .filter(({ imp }) => !["cancelled"].includes(imp.status))
    .sort(
      (a, b) =>
        (plan.forecasts[a.row.id]?.endQ ?? Infinity) -
          (plan.forecasts[b.row.id]?.endQ ?? Infinity) ||
        (b.imp.priority ?? 0) - (a.imp.priority ?? 0),
    );
  const years = plan.teams[0]?.years.map((y) => y.fy) ?? [];
  const teams = selectedTeamDemand(
    plan,
    selectedRows.filter((r) => r.kind === "initiative").map(improvementFromRow),
  ).filter((t) => resourceInScope(t.id, planning, scope));
  const counts = improvements
    .flatMap(({ row }) =>
      plan.forecasts[row.id] ? [plan.forecasts[row.id]] : [],
    )
    .reduce<Record<string, number>>(
      (acc, f) => ({ ...acc, [f.state]: (acc[f.state] ?? 0) + 1 }),
      {},
    );
  return (
    <div className="mt-8 space-y-8">
      <Section
        title="Team demand and capacity"
        description={`Demand follows your filters. Capacity and total team shortfall include all roadmap work. Initiative hours follow the fiscal year of desired completion. Base capacity is filled positions × productive hours − BAU. Annual shortfall also accounts for recurring operational workload once. Additional FTE uses configured productive hours per additional filled position (${n(plan.defaultHoursPerFte)} h/year). Unknown assumptions remain unknown.`}
      >
        {years.length > 0 && (
          <p className="mb-3 text-meta text-muted-foreground">
            Capacity uses a rolling current-fiscal-year window: FY{years[0]}–FY
            {years[years.length - 1]}. The timeline uses the configured planning
            horizon: {planningStartYear}–{planningStartYear + 4}.
          </p>
        )}
        {teams.length ? (
          <DataTable caption="Team demand and capacity by fiscal year">
            <thead>
              <tr>
                <Th className="min-w-44">Team</Th>
                <Th align="right">Base capacity / yr</Th>
                {years.map((fy) => (
                  <Th key={fy} align="right">
                    <span className="block">FY{fy}</span>
                    <span className="block">Selected demand</span>
                    <span className="block">Total team shortfall</span>
                  </Th>
                ))}
                <Th align="right">Selected undated</Th>
                <Th>Selected role detail</Th>
              </tr>
            </thead>
            <tbody>
              {teams.map((t) => (
                <tr key={t.id}>
                  <Td className="font-medium">{t.name}</Td>
                  <Td align="right">
                    {t.availableHours == null ? (
                      <span className="text-caution">Unknown</span>
                    ) : (
                      `${n(t.availableHours)} h`
                    )}
                  </Td>
                  {t.years.map((y) => (
                    <Td key={y.fy} align="right">
                      {n(y.demand)} h
                      {y.available == null ? (
                        y.demand > 0 ? (
                          <span className="block text-meta text-caution">
                            capacity unknown
                          </span>
                        ) : null
                      ) : y.shortfall > 0 ? (
                        <span className="block text-meta text-critical">
                          −{n(y.shortfall)} h ·{" "}
                          {y.fteNeeded == null
                            ? "FTE unknown"
                            : `${y.fteNeeded.toFixed(1)} FTE`}
                        </span>
                      ) : y.demand > 0 ? (
                        <span className="block text-meta text-positive">
                          No total shortfall
                        </span>
                      ) : null}
                      {y.recurring ? (
                        <span className="block text-meta text-muted-foreground">
                          {y.recurring > 0 ? "+" : "−"}
                          {n(Math.abs(y.recurring))} h total recurring
                        </span>
                      ) : null}
                    </Td>
                  ))}
                  <Td align="right">
                    {t.unscheduledDemand ? `${n(t.unscheduledDemand)} h` : "—"}
                  </Td>
                  <Td className="text-meta">
                    {t.roles.length
                      ? t.roles
                          .map((r) => `${r.role} ${n(r.hours)} h`)
                          .join(", ")
                      : null}
                    {t.undeterminedRoleHours ? (
                      <span className="block text-muted-foreground">
                        {n(t.undeterminedRoleHours)} h role undetermined
                      </span>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <p className="text-dense text-muted-foreground">
            No selected initiative has team labor estimates.
          </p>
        )}
        {(plan.unassignedHours > 0 || plan.missingEstimates > 0) && (
          <p className="mt-2 text-meta text-muted-foreground">
            Across all roadmap work:{" "}
            {plan.unassignedHours > 0 &&
              `${n(plan.unassignedHours)} h have no responsible team. `}
            {plan.missingEstimates > 0 &&
              `${plan.missingEstimates} open initiative${plan.missingEstimates === 1 ? " has" : "s have"} no labor estimate and are not in these totals.`}
          </p>
        )}
      </Section>

      <Section
        title="Initiative forecast"
        description={`Quarterly forecast from priority, prerequisites, labor estimates and team capacity, starting ${quarterLabel(plan.currentQ)}. Desired periods are never changed. ${Object.entries(
          counts,
        )
          .map(
            ([state, count]) =>
              `${count} ${forecastLabels[state as keyof typeof forecastLabels].toLowerCase()}`,
          )
          .join(" · ")}`}
      >
        <DataTable caption="Initiative forecast">
          <thead>
            <tr>
              <Th>Initiative</Th>
              <Th>Domains</Th>
              <Th>Team</Th>
              <Th align="right">Hours</Th>
              <Th>Status</Th>
              <Th>Readiness</Th>
              <Th>Desired</Th>
              <Th>Forecast</Th>
            </tr>
          </thead>
          <tbody>
            {improvements.map(({ row, imp }) => {
              const f = plan.forecasts[row.id];
              const labor = initiativeLaborInScope(row, planning, scope);
              const desired = parsePeriod(
                imp.targetPeriod ?? imp.endDate,
                plan.fiscalStartMonth,
              );
              const ready = plan.readiness[row.id];
              return (
                <tr key={row.id}>
                  <Td className="max-w-80 font-medium">{imp.title}</Td>
                  <Td className="max-w-56 text-meta">
                    {imp.capabilityIds
                      .map((c) => capability.get(c))
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </Td>
                  <Td className="text-meta">
                    {[
                      ...new Set(
                        labor.lines.map((l) =>
                          l.teamId
                            ? (teamName.get(l.teamId) ?? "Team")
                            : "Unassigned",
                        ),
                      ),
                    ].join(", ") ||
                      (imp.teamId ? teamName.get(imp.teamId) : "—")}
                  </Td>
                  <Td align="right">
                    {labor.totalHours == null ? "—" : n(labor.totalHours)}
                  </Td>
                  <Td>{statusLabels[imp.status] ?? imp.status}</Td>
                  <Td
                    className="text-meta"
                    title={
                      ready?.missing.length
                        ? `Missing: ${ready.missing.join(", ")}`
                        : undefined
                    }
                  >
                    {ready ? readinessLabels[ready.level] : "—"}
                  </Td>
                  <Td>{desired?.label ?? "—"}</Td>
                  <Td
                    className={tone[f?.state ?? ""]}
                    title={f?.reasons.join("; ")}
                  >
                    {f?.endQ != null
                      ? quarterLabel(f.endQ)
                      : f
                        ? forecastLabels[f.state]
                        : "—"}
                    {f?.reasons.length ? (
                      <span className="block max-w-64 text-meta text-muted-foreground">
                        {f.reasons[0]}
                      </span>
                    ) : null}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      </Section>
    </div>
  );
}
