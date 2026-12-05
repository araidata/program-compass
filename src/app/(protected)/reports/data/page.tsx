import { requirePage } from "@/lib/server/access";
import { permits } from "@/lib/permissions";
import { PageHeader } from "@/components/page-header";
import { DataExchangeWorkspace } from "@/components/planning/data-exchange-workspace";
export const metadata = { title: "Data export & restore" };
export default async function Page() {
  const user = await requirePage();
  return (
    <div className="space-y-4">
      <PageHeader
        title="Data export & restore"
        description="Import planning spreadsheets, export business data and review changes before applying them."
      />
      <DataExchangeWorkspace canAdmin={permits(user.role, "administer")} />
    </div>
  );
}
