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
      description="The staffing needed to deliver the roadmap, and what added hires change."
      kinds={["initiative"]}
      schedulingMode="capacity"
    />
  );
}
