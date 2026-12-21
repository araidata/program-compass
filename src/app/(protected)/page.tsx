import { redirect } from "next/navigation";

/** Domains is the landing page: where the program stands and why we plan. */
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams))
    for (const v of [value].flat()) if (v != null) params.append(key, v);
  params.delete("from"); // switcher hand-off hint, see next.config.ts
  const search = params.toString();
  redirect(search ? `/capabilities?${search}` : "/capabilities");
}
