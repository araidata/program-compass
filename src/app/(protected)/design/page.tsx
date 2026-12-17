import { requirePage } from "@/lib/server/access";
import { permits } from "@/lib/permissions";
import { assistantConfiguration } from "@/lib/server/assistant-config";
import { loadDesignTree, loadTechRefs } from "@/lib/server/solution-design";
import { DesignWorkspace } from "@/components/design/design-workspace";

export const metadata = { title: "Solution Design" };
/** Sandbox: designs never feed budget, roadmap, capacity or scenarios. */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const user = await requirePage();
  const [tree, techs, params] = await Promise.all([
    loadDesignTree(),
    loadTechRefs(),
    searchParams,
  ]);
  const ai = assistantConfiguration();
  return (
    <DesignWorkspace
      initialTree={tree}
      techs={techs}
      canEdit={permits(user.role, "write")}
      aiError={ai.configured ? null : ai.configurationError}
      initialPage={params.page ?? null}
    />
  );
}
