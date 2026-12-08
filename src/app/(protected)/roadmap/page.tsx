import { ScopedLink } from "@/components/scoped-link";
import { PlanningModule } from "@/components/planning/planning-module";
export const metadata = { title: "Roadmap" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  return (
    <PlanningModule
      searchParams={searchParams}
      title="Roadmap"
      description="Planned capability improvements across the five-year horizon."
      kinds={["initiative"]}
      actions={
        <div className="flex items-center gap-2">
          <ScopedLink
            href="/roadmap/capacity"
            className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-dense font-medium text-foreground transition-colors hover:bg-hover"
          >
            Capacity plan
          </ScopedLink>
          <ScopedLink
            href="/roadmap/plan"
            className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-dense font-medium text-foreground transition-colors hover:bg-hover"
          >
            Planning & Funding
          </ScopedLink>
        </div>
      }
    />
  );
}
