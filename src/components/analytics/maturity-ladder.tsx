import { cn } from "@/lib/utils";
import { maturityLevels } from "@/lib/domain/maturity";

const STEPS = maturityLevels.filter((l) => l.level > 0);

/**
 * Six-step maturity ladder (levels 1–6; level 0 fills nothing). Current is
 * solid, planned improvement is hatched, the remaining distance to target is
 * outlined, and a tick marks the target. Unknown values draw nothing.
 */
export function MaturityLadder({
  current,
  planned = null,
  target,
  labels = false,
  className,
}: {
  current: number | null;
  planned?: number | null;
  target: number | null;
  labels?: boolean;
  className?: string;
}) {
  const reach = Math.max(current ?? 0, planned ?? 0);
  const describe = [
    current == null ? "Not assessed" : `Current ${current}`,
    planned != null && current != null && planned > current
      ? `planned ${planned}`
      : null,
    target == null ? "no target" : `target ${target}`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div className={cn("min-w-0", className)}>
      <div
        role="img"
        aria-label={describe}
        className="flex items-center gap-[3px]"
      >
        {STEPS.map(({ level }) => {
          const kind =
            current != null && level <= current
              ? "current"
              : planned != null && level <= planned
                ? "planned"
                : target != null && level <= target && level > reach
                  ? "remaining"
                  : "empty";
          return (
            <span
              key={level}
              className={cn(
                "relative h-2 min-w-0 flex-1 rounded-[2px]",
                kind === "current" && "bg-primary",
                kind === "planned" && "ladder-planned",
                kind === "remaining" &&
                  "border border-caution/70 bg-caution-subtle",
                kind === "empty" && "bg-track",
              )}
            >
              {target === level ? (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -right-[3px] h-4 w-[2px] rounded-full bg-target"
                />
              ) : null}
            </span>
          );
        })}
      </div>
      {labels ? (
        <div aria-hidden="true" className="mt-1.5 flex gap-[3px]">
          {STEPS.map((l) => (
            <span
              key={l.level}
              className="min-w-0 flex-1 truncate text-center text-[11px] text-subtle-foreground"
            >
              {l.level} {l.name}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
