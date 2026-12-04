import { PageHeader } from "@/components/page-header";
import { MethodSettings } from "@/components/planning/method-settings";
import { loadMethods } from "@/lib/server/methods";
import { requirePage } from "@/lib/server/access";
import { db } from "@/lib/server/db";
import { SettingsForms } from "@/components/settings-forms";
import { UserAdministration } from "@/components/user-administration";

export const metadata = { title: "Settings" };
export default async function SettingsPage() {
  await requirePage("administer");
  const organization = await db().organization.findUnique({
    where: { id: "organization" },
    include: {
      pillars: {
        orderBy: { sortOrder: "asc" },
        include: { functions: { orderBy: { name: "asc" } } },
      },
    },
  });
  const settings = await db().applicationSettings.findUnique({
    where: { id: "application" },
  });
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="Settings"
        description="Organization configuration, planning methods and user access."
      />
      <SettingsForms
        name={organization?.name ?? ""}
        dateFormat={settings?.dateFormat ?? "YYYY-MM-DD"}
        assessmentName={settings?.currentAssessmentName ?? undefined}
        pillars={organization?.pillars ?? []}
      />
      <MethodSettings initial={await loadMethods()} />
      <UserAdministration />
    </div>
  );
}
