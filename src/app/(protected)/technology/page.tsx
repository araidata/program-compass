import { PlanningModule } from "@/components/planning/planning-module";
export const metadata = { title: "Technology" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  return (
    <PlanningModule
      searchParams={searchParams}
      title="Technology"
      description="The tools you run, the options you are evaluating, and which capabilities each one supports."
      kinds={["technology"]}
    />
  );
}
