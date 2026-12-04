"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Two-step delete for an editor footer: the first press asks for confirmation
 * inline (keyboard reachable, no modal), the second sends the DELETE.
 */
export function DeleteRecordButton({
  url,
  body,
  label,
  warning,
  disabled,
  onBusy,
  onDeleted,
  onError,
}: {
  url: string;
  body: Record<string, unknown>;
  label: string;
  /** Extra sentence shown with the confirmation, e.g. what else is removed. */
  warning?: string;
  disabled?: boolean;
  onBusy?: (busy: boolean) => void;
  onDeleted: () => void;
  onError: (message: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    onBusy?.(true);
    onError("");
    try {
      const response = await fetch(url, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error?.message ?? "Delete failed");
      onDeleted();
    } catch (e) {
      setConfirming(false);
      onError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }
  if (!confirming)
    return (
      <Button
        type="button"
        variant="destructive"
        className="ml-auto"
        disabled={disabled || busy}
        onClick={() => setConfirming(true)}
      >
        Delete
      </Button>
    );
  return (
    <span
      className="ml-auto flex items-center gap-2"
      role="group"
      aria-label="Confirm delete"
    >
      <span className="text-dense text-muted-foreground">
        Delete this {label}?{warning ? ` ${warning}` : ""}
      </span>
      <Button
        type="button"
        variant="destructive"
        disabled={busy}
        autoFocus
        onClick={() => void remove()}
      >
        {busy ? "Deleting…" : "Confirm delete"}
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={() => setConfirming(false)}
      >
        Keep
      </Button>
    </span>
  );
}
