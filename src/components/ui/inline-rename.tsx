"use client";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Text with a pencil that turns it into a field. Enter or leaving the field
 * saves; Escape cancels. Empty or unchanged values are not saved.
 */
export function InlineRename({
  value,
  label,
  disabled,
  maxLength = 200,
  onSave,
  className,
}: {
  value: string;
  /** What is being renamed, for accessible labels ("capability name"). */
  label: string;
  disabled?: boolean;
  maxLength?: number;
  onSave: (next: string) => void;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  function commit() {
    const next = draft.trim();
    setEditing(false);
    if (next && next !== value) onSave(next);
  }
  if (editing)
    return (
      <input
        autoFocus
        aria-label={label}
        maxLength={maxLength}
        className="form-input w-full"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setEditing(false);
          }
        }}
      />
    );
  return (
    <span className="inline-flex items-start gap-1.5">
      <span className={className}>{value}</span>
      {!disabled && (
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          className="mt-0.5"
          aria-label={`Rename ${label}`}
          title="Rename"
          onClick={() => {
            setDraft(value);
            setEditing(true);
          }}
        >
          <Pencil aria-hidden="true" />
        </Button>
      )}
    </span>
  );
}
