import { Skeleton } from "@/components/ui/skeleton";

/** Capabilities skeleton: header, metric strip, toolbar and table rows. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading capabilities">
      <Skeleton className="h-7 w-40" />
      <Skeleton className="mt-2 h-4 w-72" />
      <Skeleton className="mt-6 h-[92px] w-full rounded-lg" />
      <div className="mt-5 flex gap-3">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-8 w-32" />
      </div>
      <div className="mt-5 overflow-hidden rounded-lg border bg-card">
        <Skeleton className="h-9 w-full rounded-none" />
        {Array.from({ length: 12 }, (_, i) => (
          <div
            key={i}
            className="flex items-center gap-4 border-t border-hairline px-4 py-2.5"
          >
            <Skeleton className="h-4 w-10" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
