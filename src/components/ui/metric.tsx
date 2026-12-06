import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * One figure in a metric strip. Typography carries the value; no boxes or
 * decorative colour. With `href` or `onSelect` it applies the matching filter.
 */
export function Metric({
  label,
  value,
  unit,
  detail,
  href,
  onSelect,
  active = false,
  size = "default",
  children,
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  unit?: React.ReactNode;
  detail?: React.ReactNode;
  href?: string;
  onSelect?: () => void;
  active?: boolean;
  size?: "default" | "large";
  children?: React.ReactNode;
  className?: string;
}) {
  const body = (
    <>
      <span className="block text-meta font-medium text-muted-foreground">
        {label}
      </span>
      <span className="mt-1.5 flex flex-wrap items-baseline gap-1">
        <span
          className={cn(
            "font-semibold text-foreground tabular",
            size === "large" ? "text-display" : "text-metric",
          )}
        >
          {value}
        </span>
        {unit ? (
          <span className="text-dense text-muted-foreground tabular">
            {unit}
          </span>
        ) : null}
      </span>
      {detail ? (
        <span className="mt-1 block text-dense text-muted-foreground">
          {detail}
        </span>
      ) : null}
      {children ? <span className="mt-2.5 block">{children}</span> : null}
    </>
  );
  const base = cn(
    "relative block min-w-0 px-5 py-3.5 text-left",
    (href || onSelect) && "transition-colors hover:bg-hover",
    active &&
      "bg-selected hover:bg-selected after:absolute after:inset-x-5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary",
    className,
  );
  if (href)
    return (
      <Link href={href} className={base}>
        {body}
      </Link>
    );
  if (onSelect)
    return (
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={active}
        className={base}
      >
        {body}
      </button>
    );
  return <div className={base}>{body}</div>;
}

/** Framed, hairline-divided row of metrics that reads as one instrument. */
export function MetricStrip({
  children,
  className,
  columns,
}: {
  children: React.ReactNode;
  className?: string;
  columns?: number;
}) {
  return (
    <div
      className={cn(
        "grid divide-x divide-hairline overflow-hidden rounded-lg border bg-card",
        className,
      )}
      style={
        columns
          ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }
          : undefined
      }
    >
      {children}
    </div>
  );
}

/** Simple proportional bar for progress and coverage. */
export function ProgressBar({
  value,
  max,
  label,
  tone = "accent",
  className,
}: {
  value: number;
  max: number;
  label: string;
  tone?: "accent" | "positive" | "caution" | "critical";
  className?: string;
}) {
  const percent =
    max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <span
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn(
        "block h-1.5 overflow-hidden rounded-full bg-track",
        className,
      )}
    >
      <span
        className={cn(
          "block h-full rounded-full",
          tone === "accent" && "bg-primary",
          tone === "positive" && "bg-positive",
          tone === "caution" && "bg-caution",
          tone === "critical" && "bg-critical",
        )}
        style={{ width: `${percent}%` }}
      />
    </span>
  );
}
