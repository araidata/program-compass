"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { useScope } from "@/components/use-scope";
import { buttonVariants } from "@/components/ui/button";
import { withScope } from "@/lib/pillars";
import type { ProposalKind } from "@/lib/domain/assistant";

export function AssistantLink({
  kind,
  recordId,
  title,
}: {
  kind: ProposalKind;
  recordId: string;
  title: string;
}) {
  const params = useSearchParams();
  const pillar = useScope();
  if (params.get("cycle")) return null;
  const search = new URLSearchParams({ kind, recordId, recordTitle: title });
  return (
    <Link
      href={withScope(`/assistant?${search}`, pillar)}
      className={buttonVariants({ variant: "outline", size: "sm" })}
    >
      <MessageSquare aria-hidden="true" /> Ask Assistant
    </Link>
  );
}
