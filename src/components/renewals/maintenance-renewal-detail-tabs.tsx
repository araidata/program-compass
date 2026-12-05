"use client";
// Comments/history layout adapted from FinSec Ops 969497d to native attribution.
import { useState } from "react";
import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  titleCaseEnum,
  type RenewalComment,
  type RenewalCycle,
  type RenewalHistory,
} from "@/lib/domain/renewals";
export function MaintenanceRenewalComments({
  renewalId,
  comments,
  canEdit,
  onSave,
}: {
  renewalId: string;
  comments: RenewalComment[];
  canEdit: boolean;
  onSave: () => Promise<void>;
}) {
  const [error, setError] = useState(""),
    [pending, setPending] = useState(false),
    [body, setBody] = useState("");
  async function add() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/renewals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cycleId: renewalId, body }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error?.message ?? "Comment failed");
      setBody("");
      await onSave();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="grid grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)] gap-6">
      {canEdit ? (
        <form action={add} className="space-y-3">
          <label
            className="block text-sm font-medium"
            htmlFor="renewal-comment"
          >
            Add Comment
          </label>
          <textarea
            id="renewal-comment"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
            maxLength={4000}
            rows={5}
            placeholder="Add a concise update for this renewal…"
            className="w-full resize-y rounded-lg border bg-secondary/35 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          {error ? (
            <p role="alert" className="text-critical">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={pending}>
            <MessageSquare />
            {pending ? "Adding…" : "Add Comment"}
          </Button>
        </form>
      ) : (
        <p className="text-muted-foreground">Read-only renewal comments.</p>
      )}
      <div>
        <h3 className="text-sm font-semibold">Comment history</h3>
        {comments.length ? (
          <ol className="mt-3 space-y-3">
            {comments.map((note) => (
              <li
                key={note.id}
                className="rounded-lg border bg-secondary/20 p-4"
              >
                <p className="whitespace-pre-wrap text-sm leading-6">
                  {note.body}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                  {note.author} ·{" "}
                  {new Date(note.createdAt).toLocaleString("en-US")}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <div className="mt-3 rounded-lg border border-dashed p-8 text-center">
            <MessageSquare className="mx-auto mb-2 size-5 text-muted-foreground" />
            <p className="text-sm font-medium">No comments yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Add the first update for this renewal.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
export function MaintenanceRenewalHistory({
  activities,
  cycles,
}: {
  activities: RenewalHistory[];
  cycles: RenewalCycle[];
}) {
  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-semibold">Renewal cycles</h3>
        <ul className="mt-3 space-y-2">
          {cycles.map((c) => (
            <li key={c.id} className="text-sm">
              {c.periodLabel} ({c.periodStart}–{c.periodEnd}) ·{" "}
              {titleCaseEnum(c.renewalStatus)} · current{" "}
              {c.currentAnnualCost ?? "unknown"}, estimate{" "}
              {c.estimatedCost ?? "unknown"}, quote {c.quotedCost ?? "unknown"},
              confirmed {c.confirmedCost ?? "unknown"}
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="text-sm font-semibold">Change history</h3>
        {activities.length ? (
          <ol className="mt-3 space-y-3">
            {activities.map((a) => (
              <li key={a.id} className="rounded-lg border p-4">
                <p className="text-sm">
                  {a.action} · {a.author} ·{" "}
                  {new Date(a.createdAt).toLocaleString("en-US")}
                </p>
                <details className="mt-2 text-xs">
                  <summary>Recorded changes</summary>
                  <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words">
                    {JSON.stringify(a.details, null, 2)}
                  </pre>
                </details>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            No recorded changes.
          </p>
        )}
      </div>
    </div>
  );
}
