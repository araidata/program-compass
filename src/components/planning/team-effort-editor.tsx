"use client";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { teamEffortsInput, type TeamEffort } from "@/lib/domain/planning";

/** Shared by autosave and explicit-save workspaces; incomplete lines stay local. */
export function TeamEffortEditor({
  value,
  onChange,
  teams,
  positions,
  disabled = false,
  initialTeamId,
  initialHours,
  onDraftChange,
}: {
  value: TeamEffort[];
  onChange: (v: TeamEffort[]) => void;
  teams: { id: string; label: string; active: boolean }[];
  positions: { id: string; label: string; teamId?: string | null }[];
  disabled?: boolean;
  initialTeamId?: string | null;
  initialHours?: number | null;
  onDraftChange?: (editing: boolean) => void;
}) {
  const heading = useId();
  const [draft, setDraft] = useState<{
    identity: string | null;
    line: TeamEffort;
  } | null>(null);
  const [error, setError] = useState("");
  const patch = (p: Partial<TeamEffort>) => {
    setDraft((d) => (d ? { ...d, line: { ...d.line, ...p } } : d));
    setError("");
  };
  const save = () => {
    if (!draft) return;
    if (disabled) return;
    if (!draft.line.teamId) {
      setError("Choose a labor team.");
      return;
    }
    if (!Number.isFinite(draft.line.hours) || draft.line.hours <= 0) {
      setError("Enter labor hours greater than zero.");
      return;
    }
    if (
      draft.identity !== null &&
      !value.some(
        (e) => JSON.stringify([e.teamId, e.positionId]) === draft.identity,
      )
    ) {
      setError(
        "This labor line changed elsewhere. Cancel and reopen it before editing.",
      );
      return;
    }
    const next =
      draft.identity === null
        ? [...value, draft.line]
        : value.map((e) =>
            JSON.stringify([e.teamId, e.positionId]) === draft.identity
              ? draft.line
              : e,
          );
    const parsed = teamEffortsInput.safeParse(next);
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => i.message).join(". "));
      return;
    }
    onChange(parsed.data);
    setDraft(null);
    onDraftChange?.(false);
    setError("");
  };
  return (
    <section aria-labelledby={heading} className="min-w-0 space-y-3">
      <h3 id={heading} className="text-dense font-semibold">
        Team and role effort
      </h3>
      <p className="text-meta text-muted-foreground">
        A breakdown replaces the summary estimate. Choose an authorized position
        or a whole-team estimate. A position can appear once; positions with the
        same title remain separate.
      </p>
      {value.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-dense">
            <thead>
              <tr className="text-left text-meta text-muted-foreground">
                <th className="p-2">Team</th>
                <th className="p-2">Role</th>
                <th className="p-2 text-right">Hours</th>
                <th className="p-2">Dates / notes</th>
                <th className="p-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {value.map((e, i) => (
                <tr
                  key={`${e.teamId}:${e.positionId}`}
                  className="border-t border-hairline"
                >
                  <td className="max-w-56 p-2 break-words">
                    {teams.find((t) => t.id === e.teamId)?.label ??
                      "Unknown team"}
                  </td>
                  <td className="max-w-48 p-2 break-words">
                    {e.role || "Whole team"}
                  </td>
                  <td className="p-2 text-right tabular">
                    {e.hours.toLocaleString()} h
                  </td>
                  <td className="max-w-64 p-2 text-meta break-words">
                    {e.startDate || e.endDate
                      ? `${e.startDate ?? "Inherited start"} → ${e.endDate ?? "Inherited finish"}`
                      : "Improvement schedule"}
                    {e.notes && <span className="block">{e.notes}</span>}
                  </td>
                  <td className="p-2">
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={disabled || !!draft}
                        aria-label={`Edit labor line ${i + 1}`}
                        onClick={() => {
                          onDraftChange?.(true);
                          setDraft({
                            identity: JSON.stringify([e.teamId, e.positionId]),
                            line: { ...e },
                          });
                          setError("");
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={disabled || !!draft}
                        aria-label={`Remove labor line ${i + 1}`}
                        onClick={() =>
                          onChange(value.filter((_, j) => j !== i))
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {draft && (
        <div
          className="space-y-3 rounded-md border border-hairline bg-card p-3"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setDraft(null);
              onDraftChange?.(false);
              setError("");
            }
          }}
        >
          <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(6rem,1fr)] gap-3">
            <label className="min-w-0 text-dense">
              Labor team
              <select
                autoFocus
                className="form-input mt-1 w-full"
                value={draft.line.teamId}
                onChange={(e) =>
                  patch({ teamId: e.target.value, positionId: null, role: "" })
                }
              >
                <option value="">Choose a team</option>
                {teams
                  .filter((t) => t.active || t.id === draft.line.teamId)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
              </select>
            </label>
            <label className="min-w-0 text-dense">
              Position (optional)
              <select
                className="form-input mt-1 w-full"
                value={draft.line.positionId ?? ""}
                onChange={(e) =>
                  patch({
                    positionId: e.target.value || null,
                    role:
                      positions.find((p) => p.id === e.target.value)?.label ??
                      "",
                  })
                }
              >
                <option value="">Whole team</option>
                {positions
                  .filter((p) => p.teamId === draft.line.teamId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
              </select>
            </label>
            <label className="text-dense">
              Labor hours
              <input
                type="number"
                min="0.01"
                max="100000000"
                step="any"
                className="form-input mt-1 w-full"
                value={draft.line.hours || ""}
                onChange={(e) => patch({ hours: Number(e.target.value) })}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-dense">
              Start (optional)
              <input
                className="form-input mt-1"
                type="date"
                value={draft.line.startDate ?? ""}
                onChange={(e) => patch({ startDate: e.target.value || null })}
              />
            </label>
            <label className="text-dense">
              End (optional)
              <input
                className="form-input mt-1"
                type="date"
                value={draft.line.endDate ?? ""}
                onChange={(e) => patch({ endDate: e.target.value || null })}
              />
            </label>
          </div>
          <label className="block text-dense">
            Labor notes
            <input
              className="form-input mt-1"
              maxLength={4000}
              value={draft.line.notes}
              onChange={(e) => patch({ notes: e.target.value })}
            />
          </label>
          {error && (
            <p role="alert" className="text-dense text-critical">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={save}>
              {draft.identity === null ? "Add labor line" : "Save labor line"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setDraft(null);
                onDraftChange?.(false);
                setError("");
              }}
            >
              Cancel labor edit
            </Button>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={
            disabled ||
            !!draft ||
            value.length >= 100 ||
            !teams.some((t) => t.active)
          }
          onClick={() => {
            setError("");
            onDraftChange?.(true);
            setDraft({
              identity: null,
              line: {
                teamId: initialTeamId ?? "",
                positionId: null,
                role: "",
                hours: value.length ? 0 : (initialHours ?? 0),
                startDate: null,
                endDate: null,
                notes: "",
              },
            });
          }}
        >
          {value.length ? "Add team or role" : "Add labor breakdown"}
        </Button>
        <span className="text-dense tabular">
          Total effort {value.reduce((s, e) => s + e.hours, 0).toLocaleString()}{" "}
          h
        </span>
      </div>
      {!teams.some((t) => t.active) && (
        <p className="text-meta text-caution">
          Add an active team on the Workforce page first.
        </p>
      )}
      {value.length >= 100 && (
        <p className="text-meta text-muted-foreground">
          Maximum 100 labor lines per improvement.
        </p>
      )}
    </section>
  );
}
