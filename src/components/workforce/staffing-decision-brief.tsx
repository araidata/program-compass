import { ScopedLink } from "@/components/scoped-link";
import type { WorkforceData } from "@/lib/domain/workforce";
export function StaffingDecisionBrief({ data }: { data: WorkforceData }) {
  const plan = data.connectedPlan;
  if (!plan) return null;
  const positions = data.positions.filter((p) =>
    plan.positionIds.includes(p.id),
  );
  const baseline = positions.filter((p) => p.state === "reconstructed");
  const proposed = positions.filter((p) => p.state === "proposed");
  const conditional = positions.filter((p) => p.state === "conditional");
  const sum = (rows: typeof positions) => rows.reduce((s, p) => s + p.fte, 0);
  const firstYear = Math.min(
    ...proposed.flatMap((p) => (p.startYear ? [p.startYear] : [])),
  );
  return (
    <section
      aria-label="Connected workforce decision"
      className="space-y-4 rounded-lg border bg-card p-5"
    >
      <div>
        <h2 className="text-lg font-semibold">
          {plan.name} — workforce investment case
        </h2>
        <p className="mt-2 text-sm">
          The working baseline is {sum(baseline)} reconstructed FTE; HR
          authorization and incumbency are unverified. The first proposed phase
          adds {sum(proposed.filter((p) => p.startYear === firstYear))} FTE; the
          preferred proposal adds {sum(proposed)} across the plan. Neither total
          is a validated workload requirement. {sum(conditional)} conditional
          FTE remain outside the preferred plan.
        </p>
      </div>
      <p className="text-sm text-muted-foreground">
        The decision is which service capabilities and leadership
        responsibilities to fund, rather than a headcount ratio. Current
        workload, provider contributions, shared allocations and service impact
        still need evidence. Reconstructed and proposed positions supply no
        actual incumbent capacity.
      </p>
      <div className="flex flex-wrap gap-4 text-sm">
        <ScopedLink className="text-link underline" href="/context">
          Organization, objectives and operational consequences
        </ScopedLink>
        <ScopedLink
          className="text-link underline"
          href={`/roadmap/plan?scenario=${plan.preferredScenarioId}`}
        >
          Compare phased funding and assumptions
        </ScopedLink>
        <ScopedLink className="text-link underline" href="/technology">
          Technology coverage and options
        </ScopedLink>
        <ScopedLink
          className="text-link underline"
          href="/capabilities/planning?view=responsibility"
        >
          Shared responsibilities
        </ScopedLink>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {proposed.map((p) => (
          <article key={p.id} className="space-y-2 rounded border p-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-semibold">{p.title}</h3>
              <span className="shrink-0 text-xs text-muted-foreground">
                Proposed {p.startYear ?? "unscheduled"}
              </span>
            </div>
            <p className="whitespace-pre-line text-sm">
              {p.justification?.split("\n\n")[0] ??
                "Justification needs completion."}
            </p>
            <p className="text-xs text-muted-foreground">
              Annualized loaded estimate:{" "}
              {p.annualCost === null
                ? "unknown"
                : `${p.currency} ${p.annualCost.toLocaleString("en-US")}`}{" "}
              · {p.fte} FTE · not approved
            </p>
            <ScopedLink
              className="block text-sm text-link underline"
              href={`/workforce/planning?view=justifications#position-${p.id}`}
            >
              Read current coverage, alternatives, evidence and linked work
            </ScopedLink>
          </article>
        ))}
      </div>
    </section>
  );
}
