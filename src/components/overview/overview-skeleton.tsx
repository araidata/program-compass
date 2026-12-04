import { Skeleton } from "@/components/ui/skeleton";

/** Overview skeleton: header, metric strip and two content regions. */
export function OverviewSkeleton() {
  return (
    <div
      className="mx-auto max-w-[1600px]"
      role="status"
      aria-label="Loading page"
    >
      <Skeleton className="h-7 w-48" />
      <Skeleton className="mt-2 h-4 w-80" />
      <div className="mt-6 grid grid-cols-4 gap-px overflow-hidden rounded-lg border bg-card">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2 px-5 py-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-6 w-16" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="mt-10 grid gap-8 xl:grid-cols-5">
        <Skeleton className="h-80 xl:col-span-3" />
        <Skeleton className="h-80 xl:col-span-2" />
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
