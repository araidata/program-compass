import { ScopedLink } from "@/components/scoped-link";
import { PlanningModule } from "@/components/planning/planning-module";
import { ImprovementForecast } from "@/components/planning/improvement-forecast";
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
      description="Every improvement across capabilities: desired and forecast timing, resource requirements and expected capability improvement, without changing observed maturity."
      kinds={["initiative"]}
      footer={<ImprovementForecast />}
      actions={
        <ScopedLink
          href="/roadmap/plan"
          className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-dense font-medium text-foreground transition-colors hover:bg-hover"
        >
          Five-year plan, scenarios and finances
        </ScopedLink>
      }
    />
  );
}
