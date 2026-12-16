"use client";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export type LinkChoice = {
  id: string;
  label: string;
  hint?: string;
  /** Heading shown above the first choice of each group. */
  group?: string;
};

/** Search box that lists records to link; Enter or click picks one. */
export function LinkSearch({
  label,
  options,
  onPick,
  className,
  autoFocus,
  empty = "Nothing left to add",
  placeholder,
}: {
  label: string;
  options: LinkChoice[];
  onPick: (id: string) => void;
  className?: string;
  autoFocus?: boolean;
  empty?: string;
  placeholder?: string;
}) {
  const id = useId();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const query = q.trim().toLowerCase();
  const shown = options
    .filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(query))
    .slice(0, 50);
  const pick = (o?: LinkChoice) => {
    if (!o) return;
    setQ("");
    setOpen(false);
    onPick(o.id);
  };
  return (
    <div className={cn("border-t border-hairline px-3 py-2", className)}>
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 font-semibold text-primary"
        >
          +
        </span>
        <input
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={
            open && shown[active] ? `${id}-${active}` : undefined
          }
          placeholder={placeholder ?? `${label}…`}
          autoFocus={autoFocus}
          value={q}
          className="h-8 w-full rounded-md border border-input bg-background pr-2.5 pl-7 text-dense"
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              const step = e.key === "ArrowDown" ? 1 : -1;
              setActive((a) =>
                shown.length ? (a + step + shown.length) % shown.length : 0,
              );
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (open) pick(shown[active]);
            } else if (e.key === "Escape" && open) {
              e.stopPropagation();
              setOpen(false);
            }
          }}
        />
        {open && (
          <ul
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded-md border bg-popover p-1 shadow-md"
          >
            {shown.map((o, i) => [
              o.group && o.group !== shown[i - 1]?.group ? (
                <li
                  key={`${o.group}-heading`}
                  role="presentation"
                  className="px-2 pt-1.5 pb-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase"
                >
                  {o.group}
                </li>
              ) : null,
              <li
                key={o.id}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                className={cn(
                  "flex cursor-pointer items-baseline justify-between gap-3 rounded px-2 py-1.5 text-dense",
                  i === active && "bg-accent",
                )}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(o);
                }}
              >
                <span>{o.label}</span>
                {o.hint && (
                  <span className="shrink-0 text-meta text-muted-foreground">
                    {o.hint}
                  </span>
                )}
              </li>,
            ])}
            {!shown.length && (
              <li className="px-2 py-1.5 text-meta text-muted-foreground">
                {empty}
                {query ? " that matches" : ""}
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}

/** After picking a record: which initiative or deficiency carries the link. */
export function ViaPicker({
  question,
  choices,
  multiple,
  confirm,
  empty,
  busy = false,
  onConfirm,
  onCancel,
}: {
  question: React.ReactNode;
  choices: LinkChoice[];
  multiple: boolean;
  confirm: string;
  empty: string;
  busy?: boolean;
  onConfirm: (ids: string[]) => void;
  onCancel: () => void;
}) {
  const name = useId();
  const [chosen, setChosen] = useState<string[]>(
    choices.length === 1 ? [choices[0].id] : [],
  );
  return (
    <div
      role="group"
      aria-label="Choose how to link"
      className="border-t border-hairline bg-primary/5 px-3 py-2.5"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <p className="mb-1.5 text-dense">{question}</p>
      {choices.length ? (
        choices.map((c) => (
          <label key={c.id} className="flex items-baseline gap-2 py-0.5">
            <input
              type={multiple ? "checkbox" : "radio"}
              name={name}
              checked={chosen.includes(c.id)}
              onChange={() =>
                setChosen((list) =>
                  !multiple
                    ? [c.id]
                    : list.includes(c.id)
                      ? list.filter((x) => x !== c.id)
                      : [...list, c.id],
                )
              }
            />
            <span className="text-dense">
              {c.label}
              {c.hint && (
                <span className="text-meta text-muted-foreground">
                  {" "}
                  · {c.hint}
                </span>
              )}
            </span>
          </label>
        ))
      ) : (
        <p className="text-meta text-muted-foreground">{empty}</p>
      )}
      <div className="mt-2 flex gap-2">
        <Button
          type="button"
          size="sm"
          disabled={!chosen.length || busy}
          onClick={() => onConfirm(chosen)}
        >
          {confirm}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/** One linked record, with how it is linked and a remove control. */
export function LinkRow({
  name,
  via,
  aside,
  state,
  warning,
  removeLabel,
  onRemove,
  onUndo,
}: {
  name: React.ReactNode;
  via: React.ReactNode;
  aside?: React.ReactNode;
  state?: "new" | "removing";
  warning?: string;
  removeLabel?: string;
  onRemove?: () => void;
  onUndo?: () => void;
}) {
  return (
    <li
      className={cn(
        "grid grid-cols-[1fr_auto_auto] items-center gap-3 border-t border-hairline px-3 py-2 first:border-t-0",
        state === "new" && "bg-primary/5",
        state === "removing" && "bg-critical-subtle/40",
      )}
    >
      <span className="min-w-0">
        <span
          className={cn(
            "font-semibold",
            state === "removing" && "text-muted-foreground line-through",
          )}
        >
          {name}
        </span>
        {state && (
          <span
            className={cn(
              "ml-2 rounded px-1.5 py-px text-meta font-semibold",
              state === "new"
                ? "bg-selected text-primary"
                : "bg-critical-subtle text-critical",
            )}
          >
            {state === "new" ? "New" : "Removing"}
          </span>
        )}
        <span className="block text-meta text-muted-foreground">{via}</span>
        {warning && (
          <span className="mt-1 block text-meta text-caution">{warning}</span>
        )}
      </span>
      <span className="text-meta text-muted-foreground tabular">{aside}</span>
      {state === "removing" && onUndo ? (
        <button
          type="button"
          className="text-meta font-semibold text-primary"
          onClick={onUndo}
        >
          Undo
        </button>
      ) : onRemove ? (
        <button
          type="button"
          aria-label={removeLabel}
          title="Remove"
          className="size-7 rounded text-muted-foreground hover:bg-critical-subtle hover:text-critical"
          onClick={onRemove}
        >
          ×
        </button>
      ) : (
        <span />
      )}
    </li>
  );
}

/** Heading inside a link list. */
export function LinkGroup({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="flex items-baseline gap-2 border-t border-hairline bg-muted px-3 pt-2 pb-1.5 text-dense font-semibold first:border-t-0">
        {title}
        <span className="font-normal text-muted-foreground">· {note}</span>
      </div>
      {children}
    </>
  );
}
