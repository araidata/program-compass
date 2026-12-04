import { ScopedLink } from "@/components/scoped-link";
import { Metric, MetricStrip } from "@/components/ui/metric";
import { Badge } from "@/components/ui/badge";
import type { WorkforceData } from "@/lib/domain/workforce";
import { isAuthorized, today } from "@/lib/domain/position-status";
export function StaffingDecisionBrief({ data }: { data: WorkforceData }) {
  const plan = data.connectedPlan;
  if (!plan) return null;
  const positions = data.positions.filter((p) =>
    plan.positionIds.includes(p.id),
  );
  const asOf = today();
  const baseline = positions.filter((p) => isAuthorized(p, asOf));
  const filled = baseline.filter((p) => p.status === "filled");
  const unconfirmed = baseline.filter((p) => p.statusReview);
  const proposed = positions.filter((p) => p.status === "proposed");
  const conditional = positions.filter((p) => p.status === "conditional");
  const sum = (rows: typeof positions) =>
    Math.round(rows.reduce((s, p) => s + p.fte, 0) * 100) / 100;
  const years = proposed.flatMap((p) => (p.startYear ? [p.startYear] : []));
  const firstYear = years.length ? Math.min(...years) : null;
  const firstPhase =
    firstYear === null
      ? null
      : sum(proposed.filter((p) => p.startYear === firstYear));
  return (
    <section aria-label="Connected workforce decision" className="space-y-5">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-start gap-8">
        <div>
          <h2 className="text-section">
            {plan.name} — workforce investment case
          </h2>
          <p className="mt-1.5 text-dense text-muted-foreground">
            The working baseline is {sum(baseline)} authorized FTE, of which{" "}
            {sum(filled)} are filled.{" "}
            {unconfirmed.length
              ? `${unconfirmed.length} baseline position${unconfirmed.length === 1 ? "'s" : "s'"} status still needs review.`
              : ""}{" "}
            {firstPhase === null
              ? "No proposed phase is scheduled yet;"
              : `The first proposed phase (${firstYear}) adds ${firstPhase} FTE;`}{" "}
            the preferred proposal adds {sum(proposed)} across the plan. Neither
            total is a validated workload requirement. {sum(conditional)}{" "}
            conditional FTE remain outside the preferred plan.
          </p>
          <p className="mt-2 text-meta text-muted-foreground">
            The decision is which service capabilities and leadership
            responsibilities to fund, rather than a headcount ratio. Current
            workload, provider contributions, shared allocations and service
            impact still need evidence. Only filled positions supply resource
            hours; vacant and proposed positions supply none.
          </p>
          <nav
            aria-label="Related planning"
            className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-dense"
          >
            <ScopedLink
              className="text-primary hover:underline"
              href="/objectives"
            >
              Organization, objectives and operational consequences
            </ScopedLink>
            <ScopedLink
              className="text-primary hover:underline"
              href={`/roadmap/plan?scenario=${plan.preferredScenarioId}`}
            >
              Compare phased funding and assumptions
            </ScopedLink>
            <ScopedLink
              className="text-primary hover:underline"
              href="/technology"
            >
              Technology coverage and options
            </ScopedLink>
            <ScopedLink
              className="text-primary hover:underline"
              href="/capabilities/planning?view=responsibility"
            >
              Shared responsibilities
            </ScopedLink>
          </nav>
        </div>
        <MetricStrip columns={4} className="rounded-lg border bg-card py-1">
          <Metric
            label="Baseline"
            value={sum(baseline)}
            unit="FTE"
            detail={`${sum(filled)} filled`}
            className="first:pl-5"
          />
          <Metric
            label="First phase"
            value={firstPhase === null ? "—" : `+${firstPhase}`}
            unit={firstPhase === null ? undefined : "FTE"}
            detail={firstYear === null ? "Unscheduled" : String(firstYear)}
          />
          <Metric
            label="Preferred plan"
            value={`+${sum(proposed)}`}
            unit="FTE"
            detail={`${proposed.length} proposed positions`}
          />
          <Metric
            label="Conditional"
            value={sum(conditional)}
            unit="FTE"
            detail="Outside preferred plan"
          />
        </MetricStrip>
      </div>
      {proposed.length ? (
        <div className="grid grid-cols-2 gap-3 min-[1600px]:grid-cols-3">
          {proposed.map((p) => (
            <article
              key={p.id}
              className="flex flex-col gap-2 rounded-lg border bg-card p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-dense font-semibold">{p.title}</h3>
                <Badge tone="neutral">
                  Proposed {p.startYear ?? "· unscheduled"}
                </Badge>
              </div>
              <p className="line-clamp-4 text-dense whitespace-pre-line text-muted-foreground">
                {p.justification?.split("\n\n")[0] ??
                  "Justification needs completion."}
              </p>
              <p className="mt-auto text-meta text-muted-foreground tabular">
                Annualized loaded estimate:{" "}
                <span className="text-foreground">
                  {p.annualCost === null
                    ? "unknown"
                    : `${p.currency} ${p.annualCost.toLocaleString("en-US")}`}
                </span>{" "}
                · {p.fte} FTE · not approved
              </p>
              <ScopedLink
                className="text-dense text-primary hover:underline"
                href={`/workforce/planning?view=justifications#position-${p.id}`}
              >
                Read current coverage, alternatives, evidence and linked work
              </ScopedLink>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
