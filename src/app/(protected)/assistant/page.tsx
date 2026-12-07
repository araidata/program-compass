import { Suspense } from "react";
import { AssistantWorkspace } from "@/components/assistant/assistant-workspace";
import { permits } from "@/lib/permissions";
import { requirePage } from "@/lib/server/access";

export const metadata = { title: "Assistant" };

export default async function Page() {
  const user = await requirePage();
  return (
    <Suspense fallback={<h1 className="text-title">Assistant</h1>}>
      <AssistantWorkspace canWrite={permits(user.role, "write")} />
    </Suspense>
  );
}
