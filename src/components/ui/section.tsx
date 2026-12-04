import { cn } from "@/lib/utils";

/**
 * Page section: heading row plus content, separated by spacing rather than a
 * box. Use `surface` only when the content (a chart or table) needs a boundary.
 */
export function Section({
  title,
  description,
  actions,
  children,
  surface = false,
  className,
  bodyClassName,
  id,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  surface?: boolean;
  className?: string;
  bodyClassName?: string;
  id?: string;
}) {
  const headingId =
    id ?? `section-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section aria-labelledby={headingId} className={cn("min-w-0", className)}>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 id={headingId}>{title}</h2>
          {description ? (
            <p className="mt-0.5 text-dense text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center gap-3 text-dense">
            {actions}
          </div>
        ) : null}
      </div>
      <div
        className={cn(surface && "rounded-lg border bg-card", bodyClassName)}
      >
        {children}
      </div>
    </section>
  );
}
