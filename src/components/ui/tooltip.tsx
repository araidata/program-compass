"use client";
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { cn } from "@/lib/utils";

export const TooltipProvider = TooltipPrimitive.Provider;

/**
 * Accessible tooltip for supplementary information. The trigger element keeps
 * its own accessible name; tooltip text never carries the only copy of data.
 */
export function Tooltip({
  content,
  children,
  side = "top",
  align = "center",
  className,
}: {
  content: React.ReactNode;
  children: React.ReactElement;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  className?: string;
}) {
  if (content == null || content === "") return children;
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger render={children} />
      <TooltipPrimitive.Portal>
        {/* The positioned wrapper carries the stacking level; on the
            unpositioned popup it had no effect, so positioned page content
            such as timeline bars painted over the tooltip. */}
        <TooltipPrimitive.Positioner
          side={side}
          align={align}
          sideOffset={6}
          className="z-[70]"
        >
          <TooltipPrimitive.Popup
            className={cn(
              "max-w-72 origin-[var(--transform-origin)] rounded-md bg-foreground px-2 py-1 text-meta text-background shadow-float transition-[transform,opacity] duration-100 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-instant:transition-none data-starting-style:scale-[0.98] data-starting-style:opacity-0",
              className,
            )}
          >
            {content}
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
