import { redirect } from "next/navigation";
import { withCycle } from "@/lib/pillars";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ pillar?: string; cycle?: string }>;
}) {
  const p = await searchParams;
  redirect(
    withCycle(
      `/capabilities/planning?${new URLSearchParams({ view: "issue", ...(p.pillar ? { pillar: p.pillar } : {}) })}`,
      p.cycle ?? null,
    ),
  );
}
