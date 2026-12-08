import { MethodProvider } from "@/components/planning/method-provider";
import { loadMethods } from "@/lib/server/methods";
import { AppShell } from "@/components/app-shell";
import { requirePage } from "@/lib/server/access";
import { permits } from "@/lib/permissions";
import { db } from "@/lib/server/db";
import { configuredPillars } from "@/lib/pillars";

export const dynamic = "force-dynamic";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePage();
  const pillars = await db().pillar.findMany({
    select: { id: true, key: true, name: true, departmentId: true },
    orderBy: { sortOrder: "asc" },
  });
  return (
    <MethodProvider methods={await loadMethods()}>
      <AppShell
        scopeOptions={configuredPillars(pillars)}
        canWrite={permits(user.role, "write")}
      >
        {children}
      </AppShell>
    </MethodProvider>
  );
}
