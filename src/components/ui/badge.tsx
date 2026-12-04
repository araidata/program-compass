import { cn } from "@/lib/utils";

export type Tone =
  "neutral" | "positive" | "caution" | "critical" | "accent" | "muted";

const toneClass: Record<Tone, string> = {
  neutral: "bg-muted text-foreground",
  muted: "bg-muted text-muted-foreground",
  positive: "bg-positive-subtle text-positive",
  caution: "bg-caution-subtle text-caution",
  critical: "bg-critical-subtle text-critical",
  accent: "bg-accent text-accent-foreground",
};

const dotClass: Record<Tone, string> = {
  neutral: "bg-subtle-foreground",
  muted: "bg-neutral",
  positive: "bg-positive",
  caution: "bg-caution",
  critical: "bg-critical",
  accent: "bg-primary",
};

/** Compact status label. Colour always accompanies text. */
export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-sm px-1.5 text-meta font-medium whitespace-nowrap",
        toneClass[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Dot plus text: the quietest status indicator, for dense tables. */
export function StatusDot({
  tone = "muted",
  children,
  className,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", dotClass[tone])}
      />
      {children}
    </span>
  );
}
