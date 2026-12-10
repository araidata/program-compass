import { Skeleton } from "@/components/ui/skeleton";

/** Shown at once on navigation, in the shape of the page that follows. */
export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading objectives"
      className="strategy-ui strategy-page"
    >
      <Skeleton className="h-7 w-44" />
      <Skeleton className="mt-1 mb-3 h-4 w-[36rem]" />
      <div className="years">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-16 rounded-lg" />
        ))}
      </div>
      <Skeleton className="mb-4 h-8 w-[30rem]" />
      {Array.from({ length: 7 }, (_, i) => (
        <Skeleton key={i} className="mb-2 h-[84px] rounded-lg" />
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  );
}
