import { PageHeader } from "@/components/page-header";
import { ScopedLink } from "@/components/scoped-link";
import { guideTopics } from "@/lib/guide-topics";
import { planningSteps } from "@/lib/planning-guide";

export const metadata = { title: "How to use Program Compass" };

export default function GuidePage() {
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="How to use Program Compass"
        description="Build an explainable security plan: what the business needs, what is missing, who will do the work, and what to fund."
      />
      <section className="rounded-lg border bg-card p-5">
        <h2 className="text-section">Your first pass</h2>
        <p className="mt-2 max-w-4xl text-dense">
          Start by assessing one capability: record current maturity and set a
          target. Use business objectives and capability deficiencies to
          prioritize the gap, then propose an initiative. Add workforce,
          technology, and costs as you learn what the work needs. You can return
          to any step; this is an iterative planning process.
        </p>
        <ScopedLink
          href="/capabilities"
          className="mt-4 inline-flex h-8 items-center rounded-md bg-primary px-3 text-dense font-medium text-primary-foreground hover:bg-primary/90"
        >
          Assess capabilities →
        </ScopedLink>
        <div className="mt-5 grid grid-cols-3 gap-6 border-t border-hairline pt-4 text-dense text-muted-foreground">
          <p>
            <strong>Scope:</strong> Enterprise shows the whole program. A pillar
            filters shared records. If something seems missing, check the scope
            and page filters.
          </p>
          <p>
            <strong>Current or captured:</strong> Current is where you edit. A
            cycle is a frozen review checkpoint; changing live records will not
            change that capture.
          </p>
          <p>
            <strong>Saving:</strong> Inline capability ratings save
            automatically; editor forms have a Save action. Wait for
            confirmation. If a record changed elsewhere, keep a copy of your
            edits before reloading and reconciling the conflict.
          </p>
        </div>
      </section>
      <nav aria-label="Planning guide steps" className="flex flex-wrap gap-2">
        {planningSteps.map((step, i) => (
          <a
            key={step.id}
            href={`#${step.id}`}
            className="rounded-md border bg-card px-3 py-1.5 text-dense text-foreground hover:bg-muted"
          >
            {i + 1}. {step.area}
          </a>
        ))}
        {guideTopics.map((topic) => (
          <a
            key={topic.id}
            href={`#${topic.id}`}
            className="rounded-md border bg-card px-3 py-1.5 text-dense text-foreground hover:bg-muted"
          >
            {topic.title}
          </a>
        ))}
        <a
          href="#example"
          className="rounded-md border bg-card px-3 py-1.5 text-dense text-foreground hover:bg-muted"
        >
          Worked example
        </a>
        <a
          href="#terms"
          className="rounded-md border bg-card px-3 py-1.5 text-dense text-foreground hover:bg-muted"
        >
          What the numbers mean
        </a>
      </nav>
      <div className="space-y-4">
        {planningSteps.map((step, index) => (
          <section
            id={step.id}
            key={step.id}
            className="scroll-mt-20 rounded-lg border bg-card p-5"
          >
            <div className="flex items-start justify-between gap-5">
              <div>
                <p className="text-meta font-medium text-muted-foreground">
                  Step {index + 1} · {step.area}
                </p>
                <h2 className="mt-0.5 text-section">{step.title}</h2>
              </div>
              <ScopedLink
                href={step.href}
                className="shrink-0 text-dense font-medium text-primary hover:underline"
              >
                Open {step.area} →
              </ScopedLink>
            </div>
            <p className="mt-3 text-dense font-medium">{step.first}</p>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-dense">
              {step.steps.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ol>
            <p className="mt-3 border-t border-hairline pt-3 text-dense">
              <strong>What you get:</strong> {step.result}
            </p>
          </section>
        ))}
      </div>
      <div className="space-y-4">
        {guideTopics.map((topic) => (
          <section
            id={topic.id}
            key={topic.id}
            aria-labelledby={`${topic.id}-title`}
            className="scroll-mt-20 rounded-lg border bg-card p-5"
          >
            <div className="flex items-start justify-between gap-5">
              <div>
                <p className="text-meta font-medium text-muted-foreground">
                  Reference · {topic.area}
                </p>
                <h2 id={`${topic.id}-title`} className="mt-0.5 text-section">
                  {topic.title}
                </h2>
              </div>
              <ScopedLink
                href={topic.href}
                className="shrink-0 text-dense font-medium text-primary hover:underline"
              >
                Open {topic.area} →
              </ScopedLink>
            </div>
            <p className="mt-3 max-w-4xl text-dense">{topic.intro}</p>
            {topic.groups.map((group) => (
              <div
                key={group.heading}
                className="mt-4 border-t border-hairline pt-4"
              >
                <h3 className="text-dense font-semibold">{group.heading}</h3>
                <dl className="mt-3 grid grid-cols-[13rem_minmax(0,1fr)] gap-x-6 gap-y-2.5 text-dense">
                  {group.items.map(([term, meaning]) => (
                    <div key={term} className="contents">
                      <dt className="font-medium">{term}</dt>
                      <dd className="max-w-4xl text-muted-foreground">
                        {meaning}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </section>
        ))}
      </div>
      <section
        id="example"
        className="scroll-mt-20 rounded-lg border bg-card p-5"
      >
        <h2 className="text-section">
          Worked example: improve incident response
        </h2>
        <p className="mt-2 text-dense text-muted-foreground">
          Illustrative only. These are not assessments, benchmarks, or
          recommendations for your organization. Nothing is inserted into your
          records.
        </p>
        <ol className="mt-4 list-decimal space-y-3 pl-5 text-dense">
          <li>
            <strong>Capabilities:</strong> after assessing your actual
            practices, you might record current level 2 and target level 3, with
            a rationale. The gap is one maturity level.
          </li>
          <li>
            <strong>Objectives:</strong> record an objective such as “Restore
            critical services promptly after an incident” and link the relevant
            capability.
          </li>
          <li>
            <strong>Deficiencies and responsibilities:</strong> describe
            “Response procedures are not rehearsed,” explain the operational
            consequence, and choose the responsible position or team.
          </li>
          <li>
            <strong>Resources:</strong> record the rehearsal and procedure work
            as activities, using your own sourced hours. Compare that demand
            with productive capacity. Review existing tools before proposing a
            purchase.
          </li>
          <li>
            <strong>Roadmap:</strong> add an initiative to update and rehearse
            the procedures. Link the objective, capability, issue,
            responsibilities, and resource needs; set dates and the expected
            uplift rationale.
          </li>
          <li>
            <strong>Five-year plan:</strong> include the initiative and resource
            costs in one scenario. Compare it with an alternative that defers
            the work. Review the costs, remaining gap, and consequence of delay.
          </li>
          <li>
            <strong>Reports and review:</strong> explain the investment to
            leadership. When work finishes, reassess the capability using
            observed results, then capture a cycle to preserve the review.
          </li>
        </ol>
      </section>
      <section
        id="terms"
        className="scroll-mt-20 rounded-lg border bg-card p-5"
      >
        <h2 className="text-section">What the numbers and records mean</h2>
        <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-5 text-dense">
          {[
            [
              "Capability",
              "A capability is something your security program needs to do. Assess its maturity and coverage, describe its deficiencies, and plan improvements.",
            ],
            [
              "Current / target / projected maturity",
              "Current is the recorded assessment. Target is the intended level. Projected is the modelled effect of eligible approved work; it is not a new assessment.",
            ],
            [
              "Deficiency / responsibility / improvement",
              "A deficiency describes a specific gap in a capability and its consequence; objectives and improvements address it. A responsibility identifies ongoing accountable work. An improvement is a dated effort to change something.",
            ],
            [
              "Workload / capacity / FTE",
              "Workload is hours needed. Capacity is productive hours available through allocations. FTE means full-time equivalent; workload-derived staffing and minimum coverage needs are shown separately.",
            ],
            [
              "Scenario / baseline / incremental cost",
              "A scenario selects shared work and resources with its own timing. Baseline costs describe existing commitments; incremental costs describe added investment or savings. Compare alternatives before deciding what to fund.",
            ],
            [
              "Unknown / incomplete / zero",
              "Unknown inputs have not been assessed or supplied. Incomplete totals identify missing inputs. Zero is an entered or calculated value, not a substitute for missing data.",
            ],
            [
              "Provisional assumptions",
              "Planning rules and estimates are explicitly provisional until reviewed. Settings holds versioned definitions, thresholds, dates, and forecasting rules. Enter sourced organizational hours and prices in their resource records.",
            ],
            [
              "Coverage",
              "Capability coverage describes how broadly an assessed capability is implemented across its intended organizational scope. Leave it Not Assessed when unknown.",
            ],
          ].map(([term, meaning]) => (
            <div key={term}>
              <dt className="font-semibold">{term}</dt>
              <dd className="mt-1 text-muted-foreground">{meaning}</dd>
            </div>
          ))}
        </dl>
        <ScopedLink
          href="/settings"
          className="mt-5 inline-block text-dense text-primary hover:underline"
        >
          Review planning assumptions in Settings →
        </ScopedLink>
      </section>
    </div>
  );
}
