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
      description="What we deliver and when, by strategic objective."
      kinds={["initiative"]}
    />
  );
}
