"use client";
import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";

/**
 * Edit and delete controls for one table row. Delete asks for confirmation in
 * a small floating box (keyboard reachable, Escape keeps the record), then
 * sends a JSON DELETE to `url`. Server refusals (for example "move its
 * positions first") are shown beside the buttons.
 */
export function RowActions({
  name,
  onEdit,
  url,
  body,
  warning,
  onDeleted,
}: {
  /** Record name, used in accessible labels and the confirmation. */
  name: string;
  onEdit?: () => void;
  /** DELETE endpoint; omit to hide the delete control. */
  url?: string;
  body?: Record<string, unknown>;
  /** Extra sentence shown with the confirmation. */
  warning?: string;
  onDeleted?: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    if (!url) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(url, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.error?.message ?? "Delete failed");
      setConfirming(false);
      onDeleted?.();
    } catch (e) {
      setConfirming(false);
      setError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="flex flex-col items-end gap-1">
      <span className="flex items-center justify-end gap-0.5">
        {onEdit && (
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label={`Edit ${name}`}
            title="Edit"
            onClick={onEdit}
          >
            <Pencil aria-hidden="true" />
          </Button>
        )}
        {url && (
          <Popover
            open={confirming}
            onOpenChange={(open) => {
              if (busy) return;
              setConfirming(open);
              if (open) setError("");
            }}
          >
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  className="hover:text-destructive"
                  aria-label={`Delete ${name}`}
                  title="Delete"
                />
              }
            >
              <Trash2 aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 space-y-2">
              <PopoverTitle className="text-dense font-medium">
                Delete “{name}”?
              </PopoverTitle>
              {warning && (
                <PopoverDescription className="text-meta text-muted-foreground">
                  {warning}
                </PopoverDescription>
              )}
              <div className="flex justify-end gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setConfirming(false)}
                >
                  Keep
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  autoFocus
                  onClick={() => void remove()}
                >
                  {busy ? "Deleting…" : "Delete"}
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        )}
      </span>
      {error && (
        <span
          role="alert"
          className="max-w-56 text-right text-meta whitespace-normal text-critical"
        >
          {error}
        </span>
      )}
    </span>
  );
}
