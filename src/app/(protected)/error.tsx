"use client";

import { ErrorState } from "@/components/ui/states";

/** Route-level failure: keeps the shell and offers a retry. Saved data is unaffected. */
export default function ProtectedError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorState onRetry={reset} />;
}
