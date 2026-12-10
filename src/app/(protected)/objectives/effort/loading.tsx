import { Skeleton } from "@/components/ui/skeleton";

/** Shown at once on navigation, in the shape of the page that follows. */
export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading effort estimates"
      className="strategy-ui strategy-page"
    >
      <Skeleton className="h-7 w-44" />
      <Skeleton className="mt-1 mb-3 h-4 w-[36rem]" />
      <div className="tstrip">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-[54px] rounded-md" />
        ))}
      </div>
      <Skeleton className="mb-3 h-8 w-[36rem]" />
      <div className="work">
        <Skeleton className="rounded-lg" />
        <Skeleton className="rounded-lg" />
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
