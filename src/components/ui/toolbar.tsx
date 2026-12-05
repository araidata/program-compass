"use client";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

/** One row of view switches, filters, counts and actions above a table. */
export function Toolbar({
  children,
  actions,
  className,
}: {
  children?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "print-hidden flex flex-wrap items-center gap-x-3 gap-y-2",
        className,
      )}
    >
      {children}
      {actions ? (
        <div className="ml-auto flex items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

/**
 * Segmented view switch. Default renders a tablist (one active view);
 * `mode="toggle"` renders a group of pressed/unpressed buttons for switches
 * whose established contract is buttons.
 */
export function ViewTabs<T extends string>({
  label,
  value,
  options,
  onChange,
  mode = "tabs",
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  mode?: "tabs" | "toggle";
}) {
  const tabs = mode === "tabs";
  return (
    <div
      role={tabs ? "tablist" : "group"}
      aria-label={label}
      className="inline-flex h-8 items-center gap-0.5 rounded-md bg-muted p-0.5"
      onKeyDown={(event) => {
        if (!tabs) return;
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        const index = options.findIndex((o) => o.value === value);
        const next =
          options[
            (index + (event.key === "ArrowRight" ? 1 : -1) + options.length) %
              options.length
          ];
        onChange(next.value);
        (
          event.currentTarget.querySelectorAll("button")[
            options.indexOf(next)
          ] as HTMLButtonElement | undefined
        )?.focus();
      }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role={tabs ? "tab" : undefined}
            aria-selected={tabs ? active : undefined}
            aria-pressed={tabs ? undefined : active}
            tabIndex={tabs && !active ? -1 : 0}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex h-full items-center rounded-[5px] px-3 text-dense font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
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

export function SearchField({
  label,
  value,
  onChange,
  placeholder,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className={cn("relative w-60", className)}>
      <span className="sr-only">{label}</span>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-subtle-foreground"
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder ?? label}
        className="h-8 w-full rounded-md border border-input bg-card pr-2 pl-8 text-dense outline-none placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
      />
    </label>
  );
}

export function FilterSelect({
  label,
  value,
  onChange,
  children,
  className,
  selectClassName,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
  className?: string;
  selectClassName?: string;
}) {
  return (
    <label className={cn("flex items-center", className)}>
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-8 max-w-56 rounded-md border bg-card px-2 text-dense text-foreground",
          value ? "border-primary/40 bg-selected" : "border-input",
          selectClassName,
        )}
      >
        {children}
      </select>
    </label>
  );
}

/** Quiet record count next to filters. */
export function Count({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-dense whitespace-nowrap text-muted-foreground tabular">
      {children}
    </span>
  );
}
