import { PlanningModule } from "@/components/planning/planning-module";
export const metadata = { title: "Responsibilities and deficiencies" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string }>;
}) {
  return (
    <PlanningModule
      searchParams={searchParams}
      title="Responsibilities and deficiencies"
      description="Connect capability deficiencies to accountable functions, people, positions and investment decisions."
      kinds={["responsibility", "issue"]}
    />
  );
}
