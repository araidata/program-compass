import { redirect } from "next/navigation";

/** Business Context was renamed Objectives; keep old links working. */
export default async function ContextRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams))
    for (const v of Array.isArray(value) ? value : value ? [value] : [])
      query.append(key, v);
  const qs = query.toString();
  redirect(`/objectives${qs ? `?${qs}` : ""}`);
}
