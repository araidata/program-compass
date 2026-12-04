"use client";
import { AlertTriangle, Check, Info, Loader2, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/** Empty state: what this area will show, and the one action that fills it. */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 py-10 text-center",
        className,
      )}
    >
      <h3 className="text-body font-medium text-foreground">{title}</h3>
      {description ? (
        <p className="mt-1 max-w-md text-dense text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "This view could not be loaded",
  description = "The service did not respond. Your saved data is unaffected.",
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-lg border bg-card px-6 py-14 text-center"
    >
      <AlertTriangle aria-hidden="true" className="size-5 text-caution" />
      <p className="mt-3 text-body font-medium">{title}</p>
      <p className="mt-1 max-w-md text-dense text-muted-foreground">
        {description}
      </p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RotateCcw aria-hidden="true" /> Try again
        </Button>
      ) : null}
    </div>
  );
}

/** Compact one-line notice. Never stacked above content as a band of prose. */
export function InlineNotice({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "caution";
  children: React.ReactNode;
  className?: string;
}) {
  const Icon = tone === "caution" ? AlertTriangle : Info;
  return (
    <div
      role="note"
      className={cn(
        "flex items-start gap-2 rounded-md px-3 py-2 text-dense",
        tone === "caution"
          ? "bg-caution-subtle text-foreground"
          : "bg-muted text-muted-foreground",
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "mt-px size-3.5 shrink-0",
          tone === "caution" ? "text-caution" : "text-subtle-foreground",
        )}
      />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** One save indicator for every autosaving surface. */
export function SaveIndicator({
  state,
  message,
  className,
}: {
  state: "idle" | "saving" | "saved" | "error";
  message?: string;
  className?: string;
}) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={cn("flex h-6 items-center gap-1.5 text-dense", className)}
    >
      {state === "saving" ? (
        <>
          <Loader2
            aria-hidden="true"
            className="size-3.5 animate-spin text-muted-foreground"
          />
          <span className="text-muted-foreground">Saving…</span>
        </>
      ) : state === "saved" ? (
        <>
          <Check aria-hidden="true" className="size-3.5 text-positive" />
          <span className="text-muted-foreground">
            {message ?? "All changes saved"}
          </span>
        </>
      ) : state === "error" ? (
        <>
          <AlertTriangle
            aria-hidden="true"
            className="size-3.5 text-critical"
          />
          <span className="text-critical">{message}</span>
        </>
      ) : null}
    </p>
  );
}
