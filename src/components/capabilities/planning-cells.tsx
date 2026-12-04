"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";

/** Compact spreadsheet-style cell controls; commit on blur or Enter, Escape cancels. */
export const cellClass =
  "h-7 w-full min-w-0 rounded border border-transparent bg-transparent px-1.5 text-dense text-foreground hover:border-hairline focus:border-ring focus:bg-card focus:outline-none disabled:hover:border-transparent";

export function CellInput({
  value,
  onCommit,
  label,
  disabled,
  placeholder,
  type = "text",
  className,
  align,
  autoFocus,
  onPaste,
}: {
  value: string;
  onCommit: (value: string) => void;
  label: string;
  disabled?: boolean;
  placeholder?: string;
  type?: "text" | "number";
  className?: string;
  align?: "right";
  autoFocus?: boolean;
  onPaste?: React.ClipboardEventHandler<HTMLInputElement>;
}) {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setDraft(value);
  }
  return (
    <input
      aria-label={label}
      title={draft || placeholder}
      type={type}
      inputMode={type === "number" ? "decimal" : undefined}
      value={draft}
      disabled={disabled}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onPaste={onPaste}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft.trim() !== value.trim()) onCommit(draft.trim());
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") {
          // Cancel the edit without also closing the slide-out.
          e.preventDefault();
          e.stopPropagation();
          setDraft(value);
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
        }
      }}
      className={cn(
        cellClass,
        align === "right" && "text-right tabular",
        className,
      )}
    />
  );
}

export function CellSelect({
  value,
  onChange,
  options,
  label,
  disabled,
  className,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  label: string;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={cn(cellClass, "cursor-pointer pr-0", className)}
    >
      {placeholder != null && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function TextBlock({
  value,
  onCommit,
  label,
  disabled,
  placeholder,
  rows = 2,
}: {
  value: string;
  onCommit: (value: string) => void;
  label: string;
  disabled?: boolean;
  placeholder?: string;
  rows?: number;
}) {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setDraft(value);
  }
  return (
    <label className="block">
      <span className="mb-1 block text-meta font-medium text-muted-foreground">
        {label}
      </span>
      <textarea
        value={draft}
        rows={rows}
        maxLength={4000}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft.trim() !== value.trim()) onCommit(draft.trim());
        }}
        onKeyDown={(e) => {
          // Escape leaves the field (saving it) instead of closing the slide-out.
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.blur();
          }
        }}
        className="form-input resize-y text-dense leading-relaxed disabled:bg-muted/40"
      />
    </label>
  );
}

export const money = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
export const hours = (n: number) =>
  `${Math.round(n).toLocaleString("en-US")} h`;
export const numOrNull = (text: string) => {
  if (!text.trim()) return null;
  const n = Number(text.replace(/[,$\s]/g, ""));
  return Number.isFinite(n) ? n : NaN;
};
