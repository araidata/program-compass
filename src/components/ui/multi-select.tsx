"use client";
import { useId, useMemo, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type MultiOption = {
  id: string;
  label: string;
  hint?: string;
  /** Listed but not selectable; say why in the hint. */
  disabled?: boolean;
};

/**
 * Searchable multi-select: chosen items as removable chips, the rest found
 * by typing. Replaces long scrolling checkbox lists.
 */
export function MultiSelect({
  label,
  options,
  value,
  onChange,
  disabled = false,
  placeholder = "Search to add…",
  describedBy,
  selectionMode = "multiple",
  hideSelected = false,
}: {
  label: string;
  options: MultiOption[];
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
  placeholder?: string;
  describedBy?: string;
  selectionMode?: "multiple" | "single";
  /** Selected items are shown elsewhere, so list only what can be added. */
  hideSelected?: boolean;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const byId = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);
  const selected = value.map(
    (v) => byId.get(v) ?? { id: v, label: "Unknown record" },
  );
  const q = query.trim().toLowerCase();
  const matches = options.filter(
    (o) =>
      !(hideSelected && value.includes(o.id)) &&
      (!q ||
        o.label.toLowerCase().includes(q) ||
        o.hint?.toLowerCase().includes(q)),
  );

  function toggle(optionId: string) {
    if (byId.get(optionId)?.disabled && !value.includes(optionId)) return;
    if (selectionMode === "single") {
      if (value[0] !== optionId) onChange([optionId]);
      setOpen(false);
      setQuery("");
      setActive(0);
      return;
    }
    onChange(
      value.includes(optionId)
        ? value.filter((v) => v !== optionId)
        : [...value, optionId],
    );
  }

  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setOpen(false);
          setQuery("");
        }
      }}
    >
      <div
        className={cn(
          "rounded-lg border border-input bg-card transition-[border-color,box-shadow]",
          open &&
            "border-ring shadow-[0_0_0_3px_color-mix(in_oklch,var(--ring)_18%,transparent)]",
          disabled && "opacity-60",
        )}
      >
        {selectionMode === "multiple" &&
          !hideSelected &&
          selected.length > 0 && (
            <ul
              aria-label={`Selected ${label.toLowerCase()}`}
              className="flex flex-wrap gap-1.5 border-b border-hairline p-2"
            >
              {selected.map((o) => (
                <li
                  key={o.id}
                  className="inline-flex max-w-full items-center gap-1 rounded-md bg-primary/10 py-0.5 pr-1 pl-2 text-dense text-foreground"
                >
                  <span className="truncate">{o.label}</span>
                  {!disabled && (
                    <button
                      type="button"
                      aria-label={`Remove ${o.label}`}
                      onClick={() => toggle(o.id)}
                      className="rounded p-0.5 text-muted-foreground hover:bg-primary/15 hover:text-foreground"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        <div className="flex items-center gap-2 px-2.5">
          <Search
            aria-hidden="true"
            className="size-3.5 shrink-0 text-subtle-foreground"
          />
          <input
            ref={input}
            role="combobox"
            aria-label={label}
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-describedby={describedBy}
            aria-activedescendant={
              open && matches[active] ? `${id}-${active}` : undefined
            }
            disabled={disabled}
            value={
              selectionMode === "single" && !open
                ? (selected[0]?.label ?? "")
                : query
            }
            placeholder={
              selectionMode === "multiple" && !hideSelected && selected.length
                ? "Add more…"
                : options.length
                  ? placeholder
                  : "Nothing to choose from yet"
            }
            onFocus={() => {
              setOpen(true);
              if (selectionMode === "single") {
                setQuery("");
                setActive(0);
              }
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
              setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setOpen(true);
                setActive((a) => Math.min(a + 1, matches.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter" && open && matches[active]) {
                e.preventDefault();
                toggle(matches[active].id);
              } else if (e.key === "Escape" && open) {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
                setQuery("");
              } else if (
                e.key === "Backspace" &&
                !query &&
                value.length &&
                !hideSelected &&
                !disabled
              ) {
                onChange(value.slice(0, -1));
              }
            }}
            className="h-9 min-w-0 flex-1 bg-transparent text-body text-foreground outline-none placeholder:text-subtle-foreground"
          />
          {selectionMode === "single" && selected.length > 0 && !disabled && (
            <button
              type="button"
              aria-label={`Clear ${label.toLowerCase()}`}
              className="rounded p-1 text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => {
                onChange([]);
                setQuery("");
                setOpen(false);
              }}
            >
              <X className="size-3.5" />
            </button>
          )}
          {selectionMode === "multiple" &&
            !hideSelected &&
            selected.length > 0 && (
              <span className="shrink-0 text-meta text-muted-foreground tabular">
                {selected.length} selected
              </span>
            )}
        </div>
      </div>
      {open && !disabled && (
        <ul
          id={listId}
          role="listbox"
          // Keep focus in the input, so using the scrollbar does not close the list.
          onMouseDown={(e) => e.preventDefault()}
          aria-multiselectable={selectionMode === "multiple"}
          aria-label={label}
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-float"
        >
          {matches.length === 0 ? (
            <li className="px-2.5 py-2 text-dense text-muted-foreground">
              No matches
            </li>
          ) : (
            matches.map((o, i) => {
              const checked = value.includes(o.id);
              return (
                <li
                  key={o.id}
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={checked}
                  aria-disabled={o.disabled || undefined}
                  tabIndex={-1}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => {
                    toggle(o.id);
                    input.current?.focus();
                  }}
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-dense",
                    i === active && "bg-hover",
                    o.disabled && "cursor-default opacity-60",
                  )}
                >
                  {!hideSelected && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded border",
                        checked
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input bg-card",
                      )}
                    >
                      {checked && <Check className="size-3" />}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-foreground">
                    {o.label}
                  </span>
                  {o.hint && (
                    <span className="shrink-0 text-meta text-muted-foreground">
                      {o.hint}
                    </span>
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
