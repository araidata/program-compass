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
  const [pillars, methods] = await Promise.all([
    db().pillar.findMany({
      select: { id: true, key: true, name: true, departmentId: true },
      orderBy: { sortOrder: "asc" },
    }),
    loadMethods(),
  ]);
  return (
    <MethodProvider methods={methods}>
      <AppShell
        scopeOptions={configuredPillars(pillars)}
        canWrite={permits(user.role, "write")}
        applications={user.applications}
      >
        {children}
      </AppShell>
    </MethodProvider>
  );
}
