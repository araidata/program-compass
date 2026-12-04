"use client";
import { cn } from "@/lib/utils";

/**
 * Segmented control for mutually exclusive views. Renders a radiogroup of
 * buttons (or links when `href` is supplied by the caller via renderItem).
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
  size = "default",
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: React.ReactNode; title?: string }>;
  onChange: (value: T) => void;
  className?: string;
  size?: "default" | "sm";
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md bg-muted p-0.5",
        size === "sm" ? "h-7" : "h-8",
        className,
      )}
      onKeyDown={(event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        const index = options.findIndex((o) => o.value === value);
        const next =
          options[
            (index + (event.key === "ArrowRight" ? 1 : -1) + options.length) %
              options.length
          ];
        onChange(next.value);
        const buttons = (event.currentTarget as HTMLElement).querySelectorAll(
          "button",
        );
        (
          buttons[options.indexOf(next)] as HTMLButtonElement | undefined
        )?.focus();
      }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex h-full items-center rounded-[5px] px-2.5 text-dense font-medium text-muted-foreground transition-colors hover:text-foreground",
              active &&
                "bg-card text-foreground shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(0_0_0/0.04)]",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
