import { ScopedLink } from "@/components/scoped-link";
import { PlanningModule } from "@/components/planning/planning-module";
export const metadata = { title: "Capacity plan" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  return (
    <PlanningModule
      searchParams={searchParams}
      title="Capacity plan"
      description="When improvements can finish by priority and team capacity, and what added headcount changes."
      kinds={["initiative"]}
      schedulingMode="capacity"
      actions={
        <ScopedLink
          href="/roadmap"
          className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-dense font-medium text-foreground transition-colors hover:bg-hover"
        >
          Roadmap
        </ScopedLink>
      }
    />
  );
}
