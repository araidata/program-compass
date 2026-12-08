"use client";
import type { MaturityProjection } from "@/lib/domain/maturity-projection";
import { levelName } from "@/lib/domain/maturity";
import { DataTable, Th, Td, Tr, RowHeader } from "@/components/ui/table";
import { Section } from "@/components/ui/section";
import { InlineNotice } from "@/components/ui/states";
const value = (n: number | null) =>
  n === null ? "Not assessed" : `${n} · ${levelName(n)}`;
export function MaturityResults({
  projection,
  capabilityId,
  summaryOnly = false,
  title = "Scenario Maturity",
}: {
  projection?: MaturityProjection | null;
  capabilityId?: string;
  summaryOnly?: boolean;
  title?: string;
}) {
  if (!projection)
    return (
      <InlineNotice>
        Maturity mapping information is unavailable in this older capture. Its
        saved projections remain historical; current assumptions are not
        substituted.
      </InlineNotice>
    );
  const capabilities = projection.capabilities.filter(
    (c) => !capabilityId || c.id === capabilityId,
  );
  return (
    <Section
      title={title}
      description={
        !projection.basis
          ? "Historical projection: this capture did not record whether its dates established resource feasibility. Original results remain frozen; current assumptions are not substituted."
          : projection.basis === "planned"
            ? "Intended portfolio outcomes use entered dates and explicit maturity prerequisites. They do not establish resource or funding feasibility. Select a scenario for calculated feasibility; assessments remain unchanged."
            : "Absolute capability outcomes become eligible after feasible implementation and all maturity prerequisites. Missing mappings remain unknown; assessed and target maturity remain unchanged."
      }
    >
      {!capabilityId && (
        <>
          <p className="text-dense">
            Assessed program maturity:{" "}
            {projection.assessedCurrent?.toFixed(2) ?? "Unknown"}. Projected
            program maturity (existing unweighted assessed-capability mean):{" "}
            {projection.program
              .filter((_, n) => [0, 2, 4].includes(n))
              .map((p) => `${p.year}: ${p.projected?.toFixed(2) ?? "Unknown"}`)
              .join(" · ")}
          </p>
          <p className="mb-3 text-meta text-muted-foreground">
            Target-gap levels closed:{" "}
            {projection.program.at(-1)?.targetGapClosed ??
              "Unavailable in this capture"}
            . Remaining target gap:{" "}
            {projection.program.at(-1)?.remainingTargetGap ??
              "Unavailable in this capture"}
            . Above-target gains are excluded from gap closure. Unknown
            baselines are excluded from the mean. Assessed baselines without
            eligible mappings remain included, not confident forecasts of no
            advancement. {projection.program.at(-1)?.baselineOnly} capabilities
            use baseline only at year 5; {projection.program.at(-1)?.unassessed}{" "}
            are unassessed; {projection.program.at(-1)?.insufficient} have
            unavailable or outstanding projection information. A mapping is not
            required for every improvement.
          </p>
        </>
      )}
      {!summaryOnly && (
        <>
          <DataTable caption={`${title} by planning year`}>
            <thead>
              <tr>
                <Th>Capability</Th>
                <Th>Assessed / target</Th>
                {projection.program.map((p) => (
                  <Th key={p.year}>{p.year}</Th>
                ))}
                <Th>Target achievement / remaining gap</Th>
              </tr>
            </thead>
            <tbody>
              {capabilities.map((c) => (
                <Tr key={c.id}>
                  <RowHeader>
                    {c.code} · {c.name}
                    {!c.outcomes.length && (
                      <p className="text-meta font-normal text-muted-foreground">
                        No explicit maturity mappings
                      </p>
                    )}
                  </RowHeader>
                  <Td>
                    {value(c.actual)}
                    <br />
                    Target {c.target === null ? "Not set" : value(c.target)}
                  </Td>
                  {c.years.map((y) => (
                    <Td key={y.year}>
                      {y.projected === null ? "Unknown" : y.projected}
                      {y.exceedsTarget && (
                        <span className="block text-meta">Target exceeded</span>
                      )}
                    </Td>
                  ))}
                  <Td>
                    {c.actual !== null &&
                    c.target !== null &&
                    c.actual >= c.target
                      ? "Already assessed at/above target"
                      : (c.targetDate ?? "Not established")}
                    <br />
                    Final-period gap: {c.years.at(-1)?.gap ?? "Unknown"}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </DataTable>
          {capabilities
            .filter((c) => c.outcomes.length > 0 || c.unmapped > 0)
            .map((c) => (
              <details key={c.id} className="pc-disclosure mt-3">
                <summary>
                  {c.code}: maturity advancement evidence and constraints
                </summary>
                <div className="space-y-2 p-3 text-dense">
                  {c.information.map((text, n) => (
                    <p key={n}>{text}</p>
                  ))}
                  {c.outcomes.map((o) => (
                    <p key={o.improvementId}>
                      <strong>{o.title}</strong> → {value(o.level)} ·{" "}
                      {o.date ?? "No eligible recognition date"}
                      {o.unverified
                        ? " · Completed expected outcome remains unverified by assessment"
                        : ""}
                      {o.constraints.length
                        ? ` · ${o.constraints.join(", ")}`
                        : ""}
                      {o.issues.length ? ` · ${o.issues.join("; ")}` : ""}
                      {o.rationale ? ` · Rationale: ${o.rationale}` : ""}
                    </p>
                  ))}
                </div>
              </details>
            ))}
        </>
      )}{" "}
    </Section>
  );
}
