"use client";
import { useSearchParams } from "next/navigation";
import { ScopedLink } from "@/components/scoped-link";

export function PlanningStart() {
  const historical = useSearchParams().has("cycle");
  return (
    <section
      aria-labelledby="planning-start"
      className="flex flex-wrap items-center justify-between gap-4 print:hidden"
    >
      <div>
        <h2 id="planning-start" className="text-base">
          Start by assessing your capabilities.
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Assess the gaps. Choose investments. Build a defensible plan.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <ScopedLink
          href="/capabilities"
          className="rounded-lg border bg-card px-4 py-2 font-medium"
        >
          Assess capabilities
        </ScopedLink>
        {!historical && (
          <ScopedLink
            href="/roadmap/plan?view=builder&step=1&scenario=new"
            className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground"
          >
            Create three-year plan
          </ScopedLink>
        )}
        <ScopedLink href="/guide" className="text-sm text-link">
          How to use this site
        </ScopedLink>
      </div>
    </section>
  );
}
