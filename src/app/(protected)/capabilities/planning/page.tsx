import { PlanningModule } from "@/components/planning/planning-module";
export const metadata = { title: "Responsibilities & Deficiencies" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  return (
    <PlanningModule
      searchParams={searchParams}
      title="Responsibilities & Deficiencies"
      description="Connect capability deficiencies to accountable functions, positions and investment decisions."
      kinds={["responsibility", "issue"]}
    />
  );
}
