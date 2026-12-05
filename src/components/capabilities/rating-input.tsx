"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";
import { useMethods } from "@/components/planning/method-provider";
import { levelFill, levelInk } from "@/lib/domain/maturity";

/**
 * Keyboard-driven 0–6 maturity scale. Left/Right or 0–6 set the level,
 * Shift+0–6 sets the target (when `onTarget` is supplied), Backspace/Delete
 * or the "—" cell clear it, Up/Down move to the same column in the adjacent
 * row and Enter opens the detail panel. Clicking the selected level keeps it
 * (clearing is always explicit).
 */
export function RatingInput({
  value,
  onChange,
  onTarget,
  label,
  column,
  row,
  onOpen,
  disabled = false,
  size = "sm",
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  onTarget?: (value: number) => void;
  label: string;
  column?: string;
  row?: number;
  onOpen?: () => void;
  disabled?: boolean;
  size?: "sm" | "md";
}) {
  const { levelName, levels: maturityLevels } = useMethods();
  const group = useRef<HTMLDivElement>(null);

  function focusLevel(level: number) {
    group.current
      ?.querySelector<HTMLButtonElement>(`[data-level="${level}"]`)
      ?.focus();
  }

  function moveRow(delta: number) {
    if (column == null || row == null) return;
    const next = document.querySelector<HTMLElement>(
      `[data-rating-column="${column}"][data-rating-row="${row + delta}"]`,
    );
    next?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  }

  const maximum = maturityLevels.at(-1)!.level;
  const shiftDigits: Record<string, number> = {
    ")": 0,
    "!": 1,
    "@": 2,
    "#": 3,
    $: 4,
    "%": 5,
    "^": 6,
  };

  function onKeyDown(event: React.KeyboardEvent) {
    if (disabled) return;
    const key = event.key;
    const digit = /^Digit[0-6]$/.test(event.code)
      ? Number(event.code.slice(5))
      : null;
    if (
      event.shiftKey &&
      onTarget &&
      (digit != null || key in shiftDigits) &&
      (digit ?? shiftDigits[key]) <= maximum
    ) {
      event.preventDefault();
      onTarget(digit ?? shiftDigits[key]);
    } else if (/^[0-6]$/.test(key) && Number(key) <= maximum) {
      event.preventDefault();
      onChange(Number(key));
      focusLevel(Number(key));
    } else if (key === "Backspace" || key === "Delete") {
      event.preventDefault();
      onChange(null);
    } else if (key === "ArrowRight" || key === "ArrowLeft") {
      event.preventDefault();
      const base = value ?? (key === "ArrowRight" ? -1 : maximum + 1);
      const next = Math.min(
        maximum,
        Math.max(0, base + (key === "ArrowRight" ? 1 : -1)),
      );
      onChange(next);
      focusLevel(next);
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      moveRow(key === "ArrowDown" ? 1 : -1);
    } else if (key === "Enter" && onOpen) {
      event.preventDefault();
      onOpen();
    }
  }

  const cell = size === "sm" ? "h-6 w-[18px] text-meta" : "h-8 w-8 text-dense";

  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-rating-column={column}
      data-rating-row={row}
      onKeyDown={onKeyDown}
      className="group/rating inline-flex items-center gap-px rounded-md p-px"
    >
      {maturityLevels.map((entry) => {
        const selected = value === entry.level;
        return (
          <button
            key={entry.level}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`${entry.level} ${entry.name}`}
            title={`${entry.level} ${entry.name}: ${entry.definition}`}
            data-level={entry.level}
            tabIndex={selected ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(entry.level)}
            className={cn(
              "flex items-center justify-center rounded-[4px] font-semibold tabular transition-colors duration-100 focus-visible:relative focus-visible:z-10 disabled:cursor-not-allowed disabled:opacity-40",
              cell,
              selected
                ? cn(levelFill[entry.level], levelInk[entry.level])
                : "text-subtle-foreground group-hover/rating:bg-muted/60 hover:!bg-hover hover:text-foreground",
            )}
          >
            {entry.level}
          </button>
        );
      })}
      <button
        type="button"
        role="radio"
        aria-label="Not Assessed"
        aria-checked={value == null}
        title="Not Assessed: separate, unscored state"
        disabled={disabled}
        tabIndex={value == null ? 0 : -1}
        className={cn(
          "flex items-center justify-center rounded-[4px] text-subtle-foreground transition-colors hover:bg-hover",
          cell,
          value == null &&
            "outline-1 -outline-offset-1 outline-dashed outline-neutral text-muted-foreground",
        )}
        onClick={() => onChange(null)}
      >
        —
      </button>
      <span className="sr-only">
        {value == null
          ? "Not Assessed"
          : `Selected ${value} ${levelName(value)}`}
      </span>
    </div>
  );
}
