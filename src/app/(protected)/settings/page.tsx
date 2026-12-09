import { financialDepartmentConfiguration } from "@/lib/domain/financial-department";
import { OrganizationProfile } from "@/components/settings/organization-profile";
import { loadContext } from "@/lib/server/context";
import { JobGradeSettings } from "@/components/settings/job-grade-settings";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { MethodSettings } from "@/components/planning/method-settings";
import { loadMethods } from "@/lib/server/methods";
import { requirePage } from "@/lib/server/access";
import { db } from "@/lib/server/db";
import { loadWorkforce } from "@/lib/server/workforce";
import { SettingsForms } from "@/components/settings-forms";
import { UserAdministration } from "@/components/user-administration";
import { TeamSettings } from "@/components/settings/team-settings";
import { WorkforceAssumptionSettings } from "@/components/settings/workforce-assumption-settings";
import { SchemaPending } from "@/components/schema-pending";
import { CycleSettings } from "@/components/settings/cycle-settings";
import { cn } from "@/lib/utils";

export const metadata = { title: "Settings" };

const tabs = [
  { id: "general", label: "General" },
  { id: "teams", label: "Pillars & teams" },
  { id: "workforce", label: "Workforce assumptions" },
  { id: "methods", label: "Planning methods" },
  { id: "cycles", label: "Planning cycles" },
  { id: "users", label: "Users" },
] as const;
type Tab = (typeof tabs)[number]["id"];

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requirePage("administer");
  const requested = (await searchParams).tab;
  const tab: Tab = tabs.some((t) => t.id === requested)
    ? (requested as Tab)
    : "general";
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader
        title="Settings"
        description="Every editable name, assumption and method used across Program Compass."
      >
        <nav aria-label="Settings sections" className="flex gap-1 border-b">
          {tabs.map((t) => (
            <Link
              key={t.id}
              href={`/settings?tab=${t.id}`}
              aria-current={t.id === tab ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-dense font-medium transition-colors",
                t.id === tab
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </PageHeader>
      {tab === "general" && <General />}
      {(tab === "teams" || tab === "workforce") && <Workforce tab={tab} />}
      {tab === "methods" && <MethodSettings initial={await loadMethods()} />}
      {tab === "cycles" && <Cycles />}
      {tab === "users" && <UserAdministration />}
    </div>
  );
}

async function Cycles() {
  const cycles = await db().planningCycle.findMany({
    select: { id: true, name: true, asOf: true, notes: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return (
    <CycleSettings
      initial={cycles.map((c) => ({
        ...c,
        asOf: c.asOf.toISOString().slice(0, 10),
      }))}
    />
  );
}

async function General() {
  const [organization, settings] = await Promise.all([
    db().organization.findUnique({ where: { id: "organization" } }),
    db().applicationSettings.findUnique({ where: { id: "application" } }),
  ]);
  return (
    <>
      <SettingsForms
        financialDepartment={financialDepartmentConfiguration(
          settings?.financialDepartment,
        )}
        name={organization?.name ?? ""}
        dateFormat={settings?.dateFormat ?? "YYYY-MM-DD"}
        assessmentName={settings?.currentAssessmentName ?? undefined}
      />
      <OrganizationProfile profile={(await loadContext())?.profile ?? null} />
    </>
  );
}

async function Workforce({ tab }: { tab: "teams" | "workforce" }) {
  const data = await loadWorkforce();
  if (!data) return <SchemaPending />;
  if (tab === "workforce")
    return (
      <>
        <JobGradeSettings initial={data.jobGrades ?? []} />
        <WorkforceAssumptionSettings
          workforce={data}
          initial={data.configuration}
          revision={(
            await db().applicationSettings.findUniqueOrThrow({
              where: { id: "application" },
            })
          ).updatedAt.toISOString()}
        />
      </>
    );
  const positions = new Map<string, number>();
  for (const p of data.positions)
    if (p.teamId) positions.set(p.teamId, (positions.get(p.teamId) ?? 0) + 1);
  return (
    <TeamSettings
      pillars={data.pillars}
      positions={data.positions}
      teams={(data.teams ?? [])
        .map((t) => ({
          id: t.id,
          name: t.name,
          pillarId: t.pillarId,
          leadPositionId: t.leadPositionId,
          description: t.description,
          active: t.active,
          revision: t.revision,
          positionCount: positions.get(t.id) ?? 0,
        }))
        .sort((a, b) => a.name.localeCompare(b.name))}
    />
  );
}
